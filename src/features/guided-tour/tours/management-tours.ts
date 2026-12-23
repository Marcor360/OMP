import type { Tour, TourAccess } from '@/src/features/guided-tour/model/tour.types';
import { isPreachingManager } from '@/src/types/user';
import {
  canAssignMonthlyTerritories,
  canEditHospitalityAssignments,
  canManageAssignments,
  canManageCleaning,
  canManageEvents,
  canManageHospitalityMicrophones,
  canManageMeetings,
  canManageOrgChart,
  canManageOutgoingTalks,
  canManagePreachingGroups,
  canManageTerritoryCatalog,
  canViewUsers,
  hasPermission,
  isAdmin,
} from '@/src/utils/permissions/permissions';
import { getWorkspaceAreas } from '@/src/utils/permissions/workspace-areas';
import { canViewBilling } from '@/src/utils/users/billing-permissions';

// Cada condición es la misma que protege la pantalla o el botón del paso.
const canCreateUsers = ({ user }: TourAccess): boolean =>
  hasPermission(user, 'usuarios', 'create') || hasPermission(user, 'usuarios', 'manage');

/** Herramientas de administración: dependen de los permisos efectivos. */
export const MANAGEMENT_TOURS: readonly Tour[] = [
  {
    id: 'admin-panel',
    version: 1,
    text: 'adminPanel',
    icon: 'grid-outline',
    audience: 'management',
    isAvailable: ({ user }) => getWorkspaceAreas(user).length > 0,
    steps: [
      { id: 'workspace', text: 'workspace', route: '/', target: 'home.workspace' },
      {
        id: 'planning',
        text: 'planningHealth',
        route: '/',
        target: 'home.planning',
        isAvailable: ({ user }) => canManageMeetings(user) || canManageAssignments(user),
      },
    ],
  },
  {
    id: 'users-admin',
    version: 1,
    text: 'usersAdmin',
    icon: 'people-outline',
    audience: 'management',
    isAvailable: ({ user }) => canViewUsers(user),
    steps: [
      { id: 'list', text: 'usersList', route: '/users', target: 'users.count' },
      { id: 'create', text: 'createUser', route: '/users', target: 'users.create', isAvailable: canCreateUsers },
      {
        id: 'role',
        text: 'userRole',
        route: '/users/create',
        target: 'userForm.role',
        isAvailable: ({ user }) => isAdmin(user),
      },
      {
        id: 'permissions',
        text: 'userPermissions',
        route: '/users/create',
        target: 'userForm.permissions',
        isAvailable: ({ user }) => isAdmin(user),
      },
    ],
  },
  {
    id: 'meetings-admin',
    version: 1,
    text: 'meetingsAdmin',
    icon: 'calendar-outline',
    audience: 'management',
    isAvailable: ({ user }) => canManageMeetings(user),
    steps: [
      { id: 'open', text: 'openMeetingsAdmin', route: '/meetings', target: 'meetings.manage' },
      { id: 'create', text: 'createMeeting', route: '/meetings/manage', target: 'meetingsManage.create' },
      { id: 'publish', text: 'meetingFilters', route: '/meetings/manage', target: 'meetingsManage.filters' },
    ],
  },
  {
    id: 'assignments-admin',
    version: 1,
    text: 'assignmentsAdmin',
    icon: 'checkmark-done-outline',
    audience: 'management',
    isAvailable: ({ user }) => canManageAssignments(user),
    steps: [
      { id: 'create', text: 'createAssignment', route: '/assignments', target: 'assignments.create' },
      { id: 'review', text: 'reviewAssignments', route: '/assignments', target: 'assignments.review' },
    ],
  },
  {
    id: 'planner',
    version: 1,
    text: 'planner',
    icon: 'mic-outline',
    audience: 'management',
    isAvailable: ({ user }) => canEditHospitalityAssignments(user),
    steps: [
      { id: 'setup', text: 'plannerSetup', route: '/assignments/hospitality-microphones', target: 'planner.setup' },
      {
        id: 'publish',
        text: 'plannerPublish',
        route: '/assignments/hospitality-microphones',
        target: 'planner.publish',
        isAvailable: ({ user }) => canManageHospitalityMicrophones(user),
      },
      {
        id: 'draft',
        text: 'plannerDraft',
        route: '/assignments/hospitality-microphones',
        target: 'planner.publish',
        isAvailable: ({ user }) => !canManageHospitalityMicrophones(user),
      },
    ],
  },
  {
    id: 'outgoing-talks',
    version: 1,
    text: 'outgoingTalks',
    icon: 'exit-outline',
    audience: 'management',
    isAvailable: ({ user }) => canManageOutgoingTalks(user),
    steps: [
      { id: 'form', text: 'outgoingTalkForm', route: '/assignments/outgoing-talks', target: 'outgoingTalks.form' },
    ],
  },
  {
    id: 'cleaning-admin',
    version: 1,
    text: 'cleaningAdmin',
    icon: 'brush-outline',
    audience: 'management',
    isAvailable: ({ user }) => canManageCleaning(user),
    steps: [
      { id: 'create', text: 'createCleaningGroup', route: '/cleaning', target: 'cleaning.create' },
      { id: 'schedule', text: 'cleaningSchedule', route: '/cleaning', target: 'cleaning.schedule' },
    ],
  },
  {
    id: 'preaching-manager',
    version: 1,
    text: 'preachingManager',
    icon: 'stats-chart-outline',
    audience: 'management',
    isAvailable: ({ user }) => isPreachingManager(user),
    steps: [
      { id: 'month', text: 'managerMonth', route: '/preaching/manager', target: 'preachingManager.month' },
    ],
  },
  {
    id: 'territories',
    version: 1,
    text: 'territories',
    icon: 'map-outline',
    audience: 'management',
    isAvailable: ({ user }) =>
      canManageTerritoryCatalog(user) || canManagePreachingGroups(user) || canAssignMonthlyTerritories(user),
    steps: [
      { id: 'tabs', text: 'territoryTabs', route: '/preaching/territories/manage', target: 'territories.tabs' },
    ],
  },
  {
    id: 'organization-admin',
    version: 1,
    text: 'organizationAdmin',
    icon: 'business-outline',
    audience: 'management',
    isAvailable: ({ user }) => canManageOrgChart(user),
    steps: [{ id: 'actions', text: 'organizationActions', route: '/org-chart', target: 'organization.actions' }],
  },
  {
    id: 'events',
    version: 1,
    text: 'events',
    icon: 'megaphone-outline',
    audience: 'management',
    isAvailable: ({ user }) => canManageEvents(user),
    steps: [
      { id: 'manage', text: 'events', route: '/', target: 'home.events' },
      {
        id: 'groups',
        text: 'serviceGroups',
        route: '/events/service-groups',
        target: 'serviceGroups.create',
        isAvailable: ({ user }) => isAdmin(user),
      },
    ],
  },
  {
    id: 'billing',
    version: 1,
    text: 'billing',
    icon: 'card-outline',
    audience: 'management',
    isAvailable: ({ user }) => canViewBilling(user),
    steps: [{ id: 'summary', text: 'billingSummary', route: '/billing', target: 'billing.summary' }],
  },
];
