/**
 * Límites y validación de los anuncios de la congregación.
 * PURO: lo comparten la app y las Functions.
 */
export const ANNOUNCEMENT_LIMITS = { title: 100, body: 1000, perDay: 10 } as const;

export interface AnnouncementContent {
  title: string;
  body: string;
}

export type AnnouncementIssue = 'missing' | 'tooLong';

export const normalizeAnnouncement = (input: { title?: unknown; body?: unknown }): AnnouncementContent => ({
  title: typeof input.title === 'string' ? input.title.trim().replace(/\s+/g, ' ') : '',
  body: typeof input.body === 'string' ? input.body.trim().replace(/\r\n?/g, '\n') : '',
});

export const findAnnouncementIssue = ({ title, body }: AnnouncementContent): AnnouncementIssue | null => {
  if (!title || !body) return 'missing';
  return title.length > ANNOUNCEMENT_LIMITS.title || body.length > ANNOUNCEMENT_LIMITS.body ? 'tooLong' : null;
};
