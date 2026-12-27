import { firestoreUserRepository } from '@/src/services/repositories/firestore/firestore-user-repository';
import type {
  Unsubscribe,
  UserRepository,
  UsersPage,
} from '@/src/services/repositories/ports/user-repository.port';
import type { AppUser } from '@/src/types/user';

export { normalizeUser, isIncompleteProfile } from './user.mapper';

const USER_PROFILE_CACHE_TTL_MS = 5 * 60 * 1000;

let userRepository: UserRepository = firestoreUserRepository;

export const __setUserRepositoryForTests = (repo: UserRepository): void => {
  userRepository = repo;
};

export const __resetUserRepositoryForTests = (): void => {
  userRepository = firestoreUserRepository;
};

/** Obtiene un usuario por UID */
export const getUserById = async (
  uid: string,
  options?: { forceServer?: boolean; maxAgeMs?: number }
): Promise<AppUser | null> => {
  if (!uid || typeof uid !== 'string') return null;

  return userRepository.getById(uid, options);
};

/** Perfil del usuario autenticado con estrategia cache-first */
export const getCurrentUserProfile = async (
  uid: string,
  options?: { forceServer?: boolean }
): Promise<AppUser | null> => {
  return getUserById(uid, {
    forceServer: options?.forceServer,
    maxAgeMs: USER_PROFILE_CACHE_TTL_MS,
  });
};

/** Guarda el teléfono de contacto propio; vacío lo quita. El valor ya debe estar validado. */
export const updateOwnPhone = (uid: string, phone: string): Promise<void> =>
  userRepository.updateOwnPhone(uid, phone || null);

/** Obtiene todos los usuarios de una congregacion */
export const getAllUsers = async (
  congregationId: string,
  options?: { forceServer?: boolean }
): Promise<AppUser[]> => {
  if (!congregationId || typeof congregationId !== 'string') {
    return [];
  }

  return userRepository.getAllByCongregation(congregationId, options);
};

/** Obtiene usuarios activos de una congregacion */
export const getActiveUsers = async (congregationId: string, options?: { forceServer?: boolean }): Promise<AppUser[]> => {
  if (!congregationId || typeof congregationId !== 'string') {
    return [];
  }

  return options ? userRepository.getActiveByCongregation(congregationId, options) : userRepository.getActiveByCongregation(congregationId);
};

export const getUsersPage = async (
  congregationId: string,
  options?: { cursor?: string | null; pageSize?: number; activeOnly?: boolean; includeTotal?: boolean }
): Promise<UsersPage> => {
  if (!congregationId || typeof congregationId !== 'string') {
    return { users: [], cursor: null, hasMore: false, total: 0 };
  }

  return userRepository.getPageByCongregation(congregationId, options);
};

/** Suscripcion en tiempo real a un usuario especifico */
export const subscribeToUser = (
  uid: string,
  callback: (user: AppUser | null) => void,
  onError?: (error: unknown) => void
): Unsubscribe => {
  return userRepository.subscribeToUser(uid, callback, onError);
};
