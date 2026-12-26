import type { AppNotification } from '@/src/features/notifications/types/notification.types';
import { getNotificationText } from '@/src/features/notifications/utils/notification-text';

const t = (key: string, params?: object) => params ? `${key} ${JSON.stringify(params)}` : key;
const formatDate = (value: Date | number) => new Date(value).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const textOf = (assignmentId?: string) => getNotificationText(
  { title: 'Título', body: 'Texto', assignmentId } as AppNotification, { t: t as never, formatDate }
);

describe('getNotificationText', () => {
  it('writes the report reminder in the language of the app', () => {
    expect(textOf('preaching-report-2026-11')).toEqual({
      title: 'preachingReminder.noticeTitle',
      body: 'preachingReminder.noticeBody {"month":"November 2026"}',
    });
  });

  it.each([undefined, 'a1', 'preaching-report-', 'preaching-report-2026-13'])('keeps the stored text for %s', (id) => {
    expect(textOf(id)).toEqual({ title: 'Título', body: 'Texto' });
  });
});
