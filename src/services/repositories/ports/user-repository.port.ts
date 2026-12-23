import type { Unsubscribe } from 'firebase/firestore';

import type { AppUser } from '@/src/types/user';

export type { Unsubscribe };

export interface UsersPage {
  users: AppUser[];
  cursor: string | null;
  hasMore: boolean;
  total: number | null;
}

export interface UserRepository {
  getById(
    uid: string,
    options?: { forceServer?: boolean; maxAgeMs?: number }
  ): Promise<AppUser | null>;
  getAllByCongregation(
    congregationId: string,
    options?: { forceServer?: boolean }
  ): Promise<AppUser[]>;
  getActiveByCongregation(congregationId: string, options?: { forceServer?: boolean }): Promise<AppUser[]>;
  getPageByCongregation(
    congregationId: string,
    options?: { cursor?: string | null; pageSize?: number; activeOnly?: boolean; includeTotal?: boolean }
  ): Promise<UsersPage>;
  /** Cambia el teléfono de contacto de la propia persona; `null` lo quita. */
  updateOwnPhone(uid: string, phone: string | null): Promise<void>;
  subscribeToUser(
    uid: string,
    callback: (user: AppUser | null) => void,
    onError?: (error: unknown) => void
  ): Unsubscribe;
}
