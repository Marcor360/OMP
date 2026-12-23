import type { AppTranslationKey } from '@/src/i18n';
import {
  canEditHospitalityAssignments,
  canManageAssignments,
  canManageCleaning,
  canManageHospitalityMicrophones,
  canManageMeetings,
  canManageTerritories,
  getVisibleTabs,
  hasPermission,
} from '@/src/utils/permissions/permissions';

type TourUser = Parameters<typeof getVisibleTabs>[0];
type Tab = ReturnType<typeof getVisibleTabs>[number];

const steps = [
  { id: 'home', tab: 'index', title: 'tabs.home', description: 'tour.home' },
  { id: 'profile', tab: 'profile', title: 'tabs.profile', description: 'tour.profile' },
  { id: 'meetings', tab: 'meetings', title: 'tabs.meetings', description: 'tour.meetings' },
  { id: 'assignments', tab: 'assignments', title: 'tabs.assignments', description: 'tour.assignments' },
  { id: 'report', tab: 'preaching', title: 'tabs.preaching', description: 'tour.report' },
  { id: 'cleaning', tab: 'cleaning', title: 'tabs.cleaning', description: 'tour.cleaning' },
  { id: 'organization', tab: 'org-chart', title: 'tabs.orgChart', description: 'tour.organization' },
  { id: 'users', tab: 'users', title: 'tabs.users', description: 'tour.users' },
  { id: 'create-user', tab: 'users', title: 'tour.createUserTitle', description: 'tour.createUser' },
  { id: 'edit-user', tab: 'users', title: 'tour.editUserTitle', description: 'tour.editUser' },
  { id: 'manage-meetings', tab: 'meetings', title: 'tour.manageMeetingsTitle', description: 'tour.manageMeetings' },
  { id: 'manage-assignments', tab: 'assignments', title: 'tour.manageAssignmentsTitle', description: 'tour.manageAssignments' },
  { id: 'hospitality', tab: 'assignments', title: 'tour.hospitalityTitle', description: 'tour.hospitality' },
  { id: 'hospitality-draft', tab: 'assignments', title: 'tour.hospitalityTitle', description: 'tour.hospitalityDraft' },
  { id: 'manage-cleaning', tab: 'cleaning', title: 'tour.manageCleaningTitle', description: 'tour.manageCleaning' },
  { id: 'territories', tab: 'preaching', title: 'tour.territoriesTitle', description: 'tour.territories' },
  { id: 'settings', tab: 'settings', title: 'tabs.settings', description: 'tour.settings' },
] as const satisfies readonly { id: string; tab: Tab; title: AppTranslationKey; description: AppTranslationKey }[];

export type TourStep = typeof steps[number];
export type TourStepId = TourStep['id'];
export type TourProgress = { offered: boolean; seen: TourStepId[] };

export const emptyTourProgress = (): TourProgress => ({ offered: false, seen: [] });

export function getTourSteps(user: TourUser): TourStep[] {
  if (!user?.isActive) return [];
  const visible = getVisibleTabs(user);
  return steps.filter((step) => {
    if (!visible.includes(step.tab)) return false;
    switch (step.id) {
      case 'create-user':
        return hasPermission(user, 'usuarios', 'create') || hasPermission(user, 'usuarios', 'manage');
      case 'edit-user':
        return hasPermission(user, 'usuarios', 'edit') || hasPermission(user, 'usuarios', 'manage');
      case 'manage-meetings': return canManageMeetings(user);
      case 'manage-assignments': return canManageAssignments(user);
      case 'hospitality': return canManageHospitalityMicrophones(user);
      case 'hospitality-draft':
        return canEditHospitalityAssignments(user) && !canManageHospitalityMicrophones(user);
      case 'manage-cleaning': return canManageCleaning(user);
      case 'territories': return canManageTerritories(user);
      default: return true;
    }
  });
}

export const getTourPath = (step: TourStep): string =>
  step.tab === 'index' ? '/' : '/' + step.tab;

export const getTourHref = (step: TourStep): string =>
  '/(protected)/(tabs)/' + (step.tab === 'index' ? '' : step.tab);

export const tourStorageKey = (uid: string, congregationId: string): string =>
  '@omp/guided-tour/v1:' + JSON.stringify([uid, congregationId]);

export function parseTourProgress(raw: string | null): TourProgress {
  if (!raw) return emptyTourProgress();
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data.offered !== 'boolean' || !Array.isArray(data.seen)) {
      return emptyTourProgress();
    }
    const seen = steps.filter((step) => data.seen.includes(step.id)).map((step) => step.id);
    return { offered: data.offered, seen };
  } catch {
    return emptyTourProgress();
  }
}

export function nextUnseenStep(available: TourStep[], progress: TourProgress): TourStep | undefined {
  return available.find((step) => !progress.seen.includes(step.id));
}

export function markTourStepSeen(progress: TourProgress, step: TourStep): TourProgress {
  return { offered: true, seen: [...new Set([...progress.seen, step.id])] };
}
