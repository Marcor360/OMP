import type { Unsubscribe } from 'firebase/firestore';

import type { Meeting } from '@/src/types/meeting';

export type { Unsubscribe };

export interface MeetingRepository {
  getById(congregationId: string, id: string, forceServer?: boolean): Promise<Meeting | null>;
  getAllByCongregation(congregationId: string, options?: { forceServer?: boolean }): Promise<Meeting[]>;
  getByRange(
    congregationId: string,
    startDate: Date,
    endDate: Date,
    options?: { forceServer?: boolean; maxItems?: number; publishedOnly?: boolean }
  ): Promise<Meeting[]>;
  getByDateRangeMerged(
    congregationId: string,
    rangeStart: Date,
    rangeEnd: Date
  ): Promise<Meeting[]>;
  getByUser(congregationId: string, userId: string): Promise<Meeting[]>;
  create(
    congregationId: string,
    payload: Record<string, unknown>,
    options?: { requiresManager?: boolean }
  ): Promise<string>;
  update(
    congregationId: string,
    id: string,
    payload: Record<string, unknown>,
    options?: { requiresManager?: boolean; expectedUpdatedAt?: Meeting['updatedAt'] }
  ): Promise<void>;
  delete(congregationId: string, id: string): Promise<void>;
  subscribeToMeetings(
    congregationId: string,
    callback: (meetings: Meeting[]) => void,
    onError?: (error: unknown) => void
  ): Unsubscribe;
}
