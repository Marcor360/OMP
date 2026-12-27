import type Ionicons from '@expo/vector-icons/Ionicons';

import type { AppTranslationKey, I18nContextType } from '@/src/i18n/index';
import type { OrganizationArea } from '@/src/modules/organization/types/organization.types';
import { USER_SERVICE_DEPARTMENT_LABELS, type UserServiceDepartment } from '@/src/types/user';
import { normalizePersonSearch } from '@/src/utils/search/person-search';

type Translate = I18nContextType['t'];
type IconName = keyof typeof Ionicons.glyphMap;

const AREA_ICONS: Partial<Record<string, IconName>> = {
  predicacion: 'megaphone-outline',
  territorios: 'map-outline',
  reuniones: 'calendar-outline',
  asignaciones: 'checkmark-done-outline',
  limpieza: 'sparkles-outline',
  hospitalidad: 'restaurant-outline',
  discursos: 'mic-outline',
  tesoreria: 'wallet-outline',
  acomodadores_microfonos: 'people-outline',
  audio_video: 'videocam-outline',
  literatura: 'book-outline',
  mantenimiento: 'construct-outline',
  usuarios: 'person-add-outline',
  configuracion: 'settings-outline',
};

export const getAreaIcon = (areaId: string): IconName => AREA_ICONS[areaId] ?? 'business-outline';

/** Los nombres base se guardan en español y sin acentos; un nombre cambiado a mano se respeta. */
export const getAreaName = ({ id, name }: Pick<OrganizationArea, 'id' | 'name'>, t: Translate): string => {
  const baseName = USER_SERVICE_DEPARTMENT_LABELS[id as UserServiceDepartment] as string | undefined;
  return baseName && normalizePersonSearch(baseName) === normalizePersonSearch(name)
    ? t(`serviceDepartment.${id}` as AppTranslationKey)
    : name;
};
