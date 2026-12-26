import type { AppNotification } from '@/src/features/notifications/types/notification.types';
import type { useI18n } from '@/src/i18n/index';

type Translator = Pick<ReturnType<typeof useI18n>, 't' | 'formatDate'>;

/** `assignmentId` que escribe functions/src/preaching-report-reminders.ts. */
const REPORT_REMINDER = /^preaching-report-(\d{4})-(0[1-9]|1[0-2])$/;

/** El recordatorio de informe se muestra en el idioma de la app; los demás avisos, como se guardaron. */
export const getNotificationText = (
  { title, body, assignmentId }: AppNotification,
  { t, formatDate }: Translator
): { title: string; body: string } => {
  const report = REPORT_REMINDER.exec(assignmentId ?? '');
  if (!report) return { title, body };
  const month = formatDate(new Date(Number(report[1]), Number(report[2]) - 1, 15), { month: 'long', year: 'numeric' });
  return { title: t('preachingReminder.noticeTitle'), body: t('preachingReminder.noticeBody', { month }) };
};
