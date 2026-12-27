import { httpsCallable } from 'firebase/functions';

import { functions } from '@/src/lib/firebase/app';

export type PreachingReportReminderResult = { missing: number; reminded: number };

/** El servidor decide a quién avisar; solo lo acepta del encargado de predicación. */
export const remindMissingPreachingReports = async (monthId: string): Promise<PreachingReportReminderResult> =>
  (await httpsCallable<{ monthId: string }, PreachingReportReminderResult>(
    functions, 'remindMissingPreachingReports'
  )({ monthId })).data;
