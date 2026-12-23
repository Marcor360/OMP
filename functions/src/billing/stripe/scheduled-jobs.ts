import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { onSchedule } from 'firebase-functions/v2/scheduler';

import { isCongregationAccessBlocked } from '../../shared/congregation-access.js';
import { logOperationalMetric } from '../../shared/observability.js';
import { getBillingReminderTargets } from './authorization.js';
import { planBillingReminder } from './billing-reminders.js';
import {
  isBillingExempt,
  listBillingEnabledCongregationDocs,
  timestampFromMillis,
} from './billing-state.js';
import {
  BILLING_HISTORY_COLLECTION,
  BILLING_HISTORY_RETENTION_DAYS,
  REGION,
} from './stripe-client.js';
import { createBillingNotificationForSchedule } from './webhook-handlers.js';

export const sendBillingPaymentReminders = onSchedule(
  {
    region: REGION,
    schedule: 'every day 08:00',
    timeZone: 'America/Mexico_City',
  },
  async () => {
    const congregationDocs = await listBillingEnabledCongregationDocs();
    const nowMs = Date.now();
    let created = 0;
    let failed = 0;

    for (const congregationDoc of congregationDocs) {
      try {
        const data = congregationDoc.data() as Record<string, unknown>;
        if (isBillingExempt(data) || isCongregationAccessBlocked(data, nowMs)) continue;

        const reminder = planBillingReminder(congregationDoc.id, data, nowMs);
        if (!reminder) continue;

        const billing = data.billing as Record<string, unknown> | undefined;
        const sentKeys = Array.isArray(billing?.reminderKeys) ? billing.reminderKeys : [];
        if (sentKeys.includes(reminder.key)) continue;

        const userIds = await getBillingReminderTargets(congregationDoc.id);
        if (userIds.length === 0) continue;

        await createBillingNotificationForSchedule({
          congregationId: congregationDoc.id,
          key: reminder.key,
          userIds,
          title: reminder.title,
          body: reminder.body,
          metadata: { ...reminder.metadata, reminderKind: reminder.kind },
        });
        await congregationDoc.ref.update({
          'billing.reminderKeys': FieldValue.arrayUnion(reminder.key),
          'billing.updatedAt': FieldValue.serverTimestamp(),
        });
        created += 1;
      } catch (error) {
        failed += 1;
        logger.error('[billing] payment reminder failed', { congregationId: congregationDoc.id, error });
      }
    }

    logOperationalMetric('billing.payment_reminders', {
      durationMs: Date.now() - nowMs, processed: created, failed,
    });
  }
);

export const scheduledBillingHistoryCleanup = onSchedule(
  {
    region: REGION,
    schedule: 'every day 03:30',
    timeZone: 'America/Mexico_City',
    timeoutSeconds: 300,
    memory: '256MiB',
  },
  async () => {
    const cutoff = timestampFromMillis(
      Date.now() - BILLING_HISTORY_RETENTION_DAYS * 86400000
    );
    const snap = await getFirestore()
      .collectionGroup(BILLING_HISTORY_COLLECTION)
      .where('createdAt', '<', cutoff)
      .orderBy('createdAt', 'asc')
      .limit(250)
      .get();

    if (snap.empty) {
      logger.info('[billing] history cleanup skipped; no expired records');
      return;
    }

    const batch = getFirestore().batch();
    snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
    await batch.commit();

    logger.info('[billing] history cleanup completed', {
      deleted: snap.size,
    });
  }
);
