import type { Href } from 'expo-router';
import type { ComponentProps } from 'react';
import type Ionicons from '@expo/vector-icons/Ionicons';

import type { AppTranslationKey } from '@/src/i18n';
import { isPreachingManager } from '@/src/types/user';
import type { AppUser } from '@/src/types/user';

import {
  canEditHospitalityAssignments,
  canManageAssignments,
  canManageCleaning,
  canManageHospitalityMicrophones,
  canManageMeetings,
  canManageOutgoingTalks,
  canManageTerritories,
  canManageUsers,
  canViewUsers,
} from './permissions';

export type WorkspaceAreaKey =
  | 'meetings'
  | 'assignments'
  | 'hospitalityPlanner'
  | 'outgoingTalks'
  | 'cleaning'
  | 'preaching'
  | 'territories'
  | 'users';

/** publish: puede publicar o modificar lo publicado; draft: solo prepara borradores. */
export type WorkspaceAccess = 'manage' | 'publish' | 'draft' | 'view';

export type WorkspaceArea = {
  key: WorkspaceAreaKey;
  route: Href;
  icon: ComponentProps<typeof Ionicons>['name'];
  labelKey: AppTranslationKey;
  access: WorkspaceAccess;
};

type WorkspaceUser = Parameters<typeof canManageMeetings>[0]
  & Parameters<typeof canEditHospitalityAssignments>[0]
  & Parameters<typeof canManageTerritories>[0]
  & Parameters<typeof canViewUsers>[0]
  & Parameters<typeof canManageUsers>[0]
  & Parameters<typeof isPreachingManager>[0]
  & Pick<AppUser, 'isActive'>;

/**
 * Areas administrativas visibles en el panel, derivadas SOLO de los helpers de
 * permisos existentes. Cada area usa la misma condicion que protege su pantalla
 * de destino, para no ofrecer accesos que terminen en "sin permisos". El backend
 * y las reglas siguen validando cada accion; esto es solo navegacion.
 */
export function getWorkspaceAreas(user: WorkspaceUser | null | undefined): WorkspaceArea[] {
  if (!user || user.isActive === false) return [];
  const areas: WorkspaceArea[] = [];
  const add = (enabled: boolean, area: WorkspaceArea) => {
    if (enabled) areas.push(area);
  };

  add(canManageMeetings(user), {
    key: 'meetings', route: '/(protected)/meetings/manage', icon: 'calendar-outline',
    labelKey: 'tabs.meetings', access: 'manage',
  });
  add(canManageAssignments(user), {
    key: 'assignments', route: '/(protected)/(tabs)/assignments', icon: 'checkmark-done-outline',
    labelKey: 'tabs.assignments', access: 'manage',
  });
  add(canEditHospitalityAssignments(user), {
    key: 'hospitalityPlanner', route: '/(protected)/assignments/hospitality-microphones', icon: 'sparkles-outline',
    labelKey: 'hospitality.scheduleTitle', access: canManageHospitalityMicrophones(user) ? 'publish' : 'draft',
  });
  add(canManageOutgoingTalks(user), {
    key: 'outgoingTalks', route: '/(protected)/assignments/outgoing-talks', icon: 'mic-outline',
    labelKey: 'assignments.outgoingTalksTitle', access: 'manage',
  });
  add(canManageCleaning(user), {
    key: 'cleaning', route: '/(protected)/(tabs)/cleaning', icon: 'brush-outline',
    labelKey: 'tabs.cleaning', access: 'manage',
  });
  add(isPreachingManager(user), {
    key: 'preaching', route: '/(protected)/preaching/manager', icon: 'document-text-outline',
    labelKey: 'fieldService.managerPanel.title', access: 'manage',
  });
  add(canManageTerritories(user), {
    key: 'territories', route: '/(protected)/preaching/territories', icon: 'map-outline',
    labelKey: 'territories.title', access: 'manage',
  });
  add(canViewUsers(user), {
    key: 'users', route: '/(protected)/(tabs)/users', icon: 'people-outline',
    labelKey: 'tabs.users', access: canManageUsers(user) ? 'manage' : 'view',
  });
  return areas;
}
