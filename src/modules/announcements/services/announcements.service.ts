import { getDocs, limit, orderBy, query, type Timestamp } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

import type { AnnouncementContent } from '@/functions/src/shared/announcements';
import { functions } from '@/src/lib/firebase/app';
import { announcementsCollectionRef } from '@/src/lib/firebase/refs';

const PAGE_SIZE = 30;

export interface Announcement extends AnnouncementContent {
  id: string;
  createdByName: string | null;
  createdAt: Date;
}

/** Los 30 más recientes. Se consultan al abrir la pantalla, sin escucha en vivo. */
export const getAnnouncements = async (congregationId: string): Promise<Announcement[]> => {
  const snapshot = await getDocs(
    query(announcementsCollectionRef(congregationId), orderBy('createdAt', 'desc'), limit(PAGE_SIZE))
  );
  return snapshot.docs.map((doc) => {
    const data = doc.data();
    return {
      id: doc.id,
      title: String(data.title),
      body: String(data.body),
      createdByName: typeof data.createdByName === 'string' ? data.createdByName : null,
      createdAt: (data.createdAt as Timestamp).toDate(),
    };
  });
};

/** Repetir la llamada con el mismo `requestId` no vuelve a enviar el anuncio. */
export const sendAnnouncement = async (
  payload: AnnouncementContent & { requestId: string }
): Promise<{ recipientCount: number }> =>
  (await httpsCallable<typeof payload, { recipientCount: number }>(functions, 'sendAnnouncementByManager')(payload)).data;

export const deleteAnnouncement = async (announcementId: string): Promise<void> => {
  await httpsCallable<{ announcementId: string }, unknown>(functions, 'deleteAnnouncementByManager')({ announcementId });
};
