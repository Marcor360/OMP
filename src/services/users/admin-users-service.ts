import type { MeetingPart } from '@/functions/src/shared/meeting-parts';
import type { MonthlyLimits } from '@/functions/src/shared/monthly-limits';
import { httpsCallable } from 'firebase/functions';

import { functions } from '@/src/lib/firebase/app';
import { isFirebaseErrorCode } from '@/src/lib/firebase/errors';
import { invalidateCacheEntry } from '@/src/services/repositories/firestore-cache-first';
import { clearSessionCacheByPrefix } from '@/src/services/repositories/session-cache';
import {
  UpdateUserDTO,
  UserPrivileges,
  UserResponsibilities,
  UserServiceDepartment,
  UserServiceAssignment,
  UserServicePosition,
  UserGender,
  UserPermissions,
} from '@/src/types/user';
import { AppError } from '@/src/utils/errors/errors';

export type CreateUserByAdminPayload = {
  firstName: string;
  middleName?: string;
  lastName: string;
  secondLastName?: string;
  password: string;
  displayName?: string;
  email?: string;
  role: 'admin' | 'supervisor' | 'user';
  congregationId: string;
  isActive?: boolean;
  phone?: string;
  gender?: UserGender;
  department?: string;
  servicePosition?: UserServicePosition;
  serviceDepartment?: UserServiceDepartment;
  serviceAssignments?: UserServiceAssignment[];
  meetingParts?: MeetingPart[];
  monthlyLimits?: MonthlyLimits;
  privileges?: UserPrivileges;
  responsibilities?: UserResponsibilities;
  permissions?: UserPermissions;
  isElder?: boolean;
  isMinisterialServant?: boolean;
};

export type CreateUserByAdminResult = {
  uid: string;
  email: string;
  requiredDomain: string;
};

type UpdateUserByAdminPayload = {
  uid: string;
  data: UpdateUserDTO;
};

type UpdateUserByAdminResult = {
  ok?: boolean;
  user?: {
    uid?: string;
    role?: string;
    servicePosition?: UserServicePosition;
    serviceDepartment?: UserServiceDepartment;
    serviceAssignments?: UserServiceAssignment[];
    privileges?: UserPrivileges;
    isElder?: boolean;
    isMinisterialServant?: boolean;
  };
};

type ToggleUserByAdminPayload = {
  uid: string;
};

type UpdateUserPasswordByAdminPayload = {
  uid: string;
  newPassword: string;
};

export type UpdateUserPasswordByAdminResult = {
  ok: boolean;
  passwordUpdated: boolean;
  metadataUpdated: boolean;
};

const callFunction = async <TRequest extends object, TResponse>(
  name: string,
  payload: TRequest
): Promise<TResponse> => {
  const callable = httpsCallable<TRequest, TResponse>(functions, name);
  const result = await callable(payload);
  return result.data;
};

const isFunctionUnavailable = (error: unknown): boolean => {
  return isFirebaseErrorCode(error, 'unimplemented') || isFirebaseErrorCode(error, 'not-found');
};

export const createUserByAdmin = async (
  payload: CreateUserByAdminPayload
): Promise<CreateUserByAdminResult> => {
  try {
    const result = await callFunction<CreateUserByAdminPayload, Partial<CreateUserByAdminResult>>(
      'createUserByAdmin',
      payload
    );

    if (!result || typeof result.uid !== 'string') {
      throw new AppError(
        'No se pudo confirmar la creacion del usuario. Verifica que Cloud Functions este desplegado.'
      );
    }

    clearSessionCacheByPrefix('query:users/');

    return {
      uid: result.uid,
      email: result.email ?? payload.email ?? '',
      requiredDomain: result.requiredDomain ?? (payload.email?.split('@').pop() ?? ''),
    };
  } catch (error) {
    if (isFunctionUnavailable(error)) {
      throw new AppError(
        'La operacion de crear usuario requiere Cloud Functions (createUserByAdmin) y no esta disponible.'
      );
    }

    throw error;
  }
};

export const updateUserByAdmin = async (
  payload: UpdateUserByAdminPayload
): Promise<UpdateUserByAdminResult | void> => {
  try {
    const result = await callFunction<UpdateUserByAdminPayload, UpdateUserByAdminResult>(
      'updateUserByAdmin',
      payload
    );
    await invalidateCacheEntry(`users/${payload.uid}`);
    clearSessionCacheByPrefix('query:users/');
    return result;
  } catch (error) {
    if (isFunctionUnavailable(error)) {
      throw new AppError(
        'La operacion de editar usuario requiere Cloud Functions (updateUserByAdmin) y no esta disponible.'
      );
    }

    throw error;
  }
};

export const disableUserByAdmin = async ({ uid }: ToggleUserByAdminPayload): Promise<void> => {
  try {
    await callFunction<ToggleUserByAdminPayload, unknown>('disableUserByAdmin', { uid });
    await invalidateCacheEntry(`users/${uid}`);
    clearSessionCacheByPrefix('query:users/');
  } catch (error) {
    if (isFunctionUnavailable(error)) {
      throw new AppError(
        'La operacion de desactivar usuario requiere Cloud Functions (disableUserByAdmin) y no esta disponible.'
      );
    }

    throw error;
  }
};

export const deleteUserByAdmin = async ({ uid }: ToggleUserByAdminPayload): Promise<void> => {
  try {
    await callFunction<ToggleUserByAdminPayload, unknown>('deleteUserByAdmin', { uid });
    await invalidateCacheEntry(`users/${uid}`);
    clearSessionCacheByPrefix('query:users/');
  } catch (error) {
    if (isFunctionUnavailable(error)) {
      throw new AppError(
        'La operacion de eliminar usuario requiere Cloud Functions (deleteUserByAdmin) y no esta disponible.'
      );
    }

    throw error;
  }
};

export const updateUserPasswordByAdmin = async (
  payload: UpdateUserPasswordByAdminPayload
): Promise<UpdateUserPasswordByAdminResult> => {
  try {
    const result = await callFunction<UpdateUserPasswordByAdminPayload, Partial<UpdateUserPasswordByAdminResult>>(
      'updateUserPasswordByAdmin', payload
    );
    // Compatibilidad temporal con Functions desplegadas antes de Fase B.
    return {
      ok: result.ok !== false,
      passwordUpdated: result.passwordUpdated !== false,
      metadataUpdated: result.metadataUpdated !== false,
    };
  } catch (error) {
    if (isFunctionUnavailable(error)) {
      throw new AppError(
        'La operacion de cambiar contrasena requiere Cloud Functions (updateUserPasswordByAdmin) y no esta disponible.'
      );
    }

    throw error;
  }
};
