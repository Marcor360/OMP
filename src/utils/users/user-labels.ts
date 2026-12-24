import type { AppTranslationKey, I18nContextType } from '@/src/i18n/index';
import type { AppUser, UserPrivileges, UserServiceAssignment } from '@/src/types/user';

type Translate = I18nContextType['t'];

export const PRIVILEGE_LABEL_KEYS = {
  isElder: 'privilege.elder',
  isMinisterialServant: 'privilege.ministerialServant',
  isRegularPioneer: 'privilege.regularPioneer',
  isAuxiliaryPioneer: 'privilege.auxiliaryPioneer',
} as const satisfies Record<keyof UserPrivileges, AppTranslationKey>;

const PRIVILEGES = Object.keys(PRIVILEGE_LABEL_KEYS) as (keyof UserPrivileges)[];

export const getPrivilegeLabels = (privileges: UserPrivileges | undefined, t: Translate): string[] =>
  PRIVILEGES.filter((privilege) => privileges?.[privilege]).map((privilege) => t(PRIVILEGE_LABEL_KEYS[privilege]));

/** El campo `label` guardado en Firestore está siempre en español; en pantalla se traduce desde las claves. */
export const getServiceAssignmentLabel = (
  { position, department }: Pick<UserServiceAssignment, 'position' | 'department'>,
  t: Translate
): string => {
  const positionLabel = t(`servicePosition.${position}`);
  return department && position !== 'coordinador' && position !== 'secretario'
    ? t('servicePosition.withDepartment', {
        position: positionLabel,
        department: t(`serviceDepartment.${department}`),
      })
    : positionLabel;
};

/** Funciones de una persona, traducidas; `department` solo se usa en perfiles antiguos sin la lista. */
export const getUserFunctionsLabel = (
  user: Pick<AppUser, 'serviceAssignments' | 'department'> | null | undefined,
  t: Translate
): string =>
  user?.serviceAssignments?.map((assignment) => getServiceAssignmentLabel(assignment, t)).join(', ')
    || user?.department
    || '--';
