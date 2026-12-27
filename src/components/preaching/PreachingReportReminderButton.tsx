import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity } from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { remindMissingPreachingReports } from '@/src/services/preaching-report-reminder.service';
import { getCurrentMonthId, shiftMonthId } from '@/src/services/preaching-report.service';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';

interface PreachingReportReminderButtonProps {
  monthId: string;
  monthName: string;
  missing: number;
}

/** Solo aparece en los meses que todavía se pueden enviar desde la app. */
export function PreachingReportReminderButton({ monthId, monthName, missing }: PreachingReportReminderButtonProps) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const { t } = useI18n();
  const [sending, setSending] = useState(false);
  const inProgress = useRef(false);
  const currentMonthId = getCurrentMonthId();
  const canStillSend = monthId === currentMonthId || monthId === shiftMonthId(currentMonthId, -1);

  if (!canStillSend || missing === 0) return null;

  const remind = async () => {
    if (inProgress.current) return;
    inProgress.current = true;
    try {
      const confirmed = await confirmAlert({
        title: t('preachingReminder.confirmTitle'),
        message: t('preachingReminder.confirmMessage', { month: monthName }),
        confirmLabel: t('preachingReminder.confirm'),
        cancelLabel: t('common.cancel'),
      });
      if (!confirmed) return;
      setSending(true);
      const { missing: pending, reminded } = await remindMissingPreachingReports(monthId);
      const skipped = pending - reminded;
      showAlert(t('preachingReminder.doneTitle'), skipped > 0
        ? t('preachingReminder.partial', { reminded, skipped })
        : t('preachingReminder.done', { reminded }));
    } catch (error) {
      showAlert(t('common.error'), formatFirestoreError(error));
    } finally {
      inProgress.current = false;
      setSending(false);
    }
  };

  return (
    <TouchableOpacity
      style={styles.button}
      onPress={() => void remind()}
      disabled={sending}
      accessibilityRole="button"
      activeOpacity={0.85}
    >
      {sending
        ? <ActivityIndicator color={colors.onPrimary} />
        : <Ionicons name="notifications-outline" size={18} color={colors.onPrimary} />}
      <ThemedText style={styles.label}>{t('preachingReminder.action', { count: missing })}</ThemedText>
    </TouchableOpacity>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    button: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 12,
      borderRadius: 12,
      backgroundColor: colors.primary,
    },
    label: {
      flexShrink: 1,
      color: colors.onPrimary,
      fontSize: 15,
      fontWeight: '800',
    },
  });
