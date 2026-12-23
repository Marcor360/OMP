import type { Tour } from '@/src/features/guided-tour/model/tour.types';
import { isPioneer } from '@/src/types/user';
import { canAccessSettings, canViewOrgChart, canViewOwnCleaning } from '@/src/utils/permissions/permissions';

const everyone = () => true;

/** Herramientas que usa cualquier persona activa. */
export const GENERAL_TOURS: readonly Tour[] = [
  {
    id: 'intro',
    version: 1,
    text: 'intro',
    icon: 'home-outline',
    audience: 'general',
    isAvailable: everyone,
    steps: [
      { id: 'home', text: 'home', route: '/', target: 'home.greeting' },
      { id: 'menu', text: 'menu', route: '/', target: 'nav.menu' },
      { id: 'notifications', text: 'homeNotifications', route: '/', target: 'home.notifications' },
      { id: 'meetings', text: 'homeMeetings', route: '/', target: 'home.meetings' },
      { id: 'events', text: 'homeEvents', route: '/', target: 'home.events' },
      { id: 'learning', text: 'learningCenter', route: '/profile', target: 'profile.learning' },
    ],
  },
  {
    id: 'profile',
    version: 1,
    text: 'profile',
    icon: 'person-outline',
    audience: 'general',
    isAvailable: everyone,
    steps: [
      { id: 'personal', text: 'personalData', route: '/profile', target: 'profile.personal' },
      { id: 'phone', text: 'phone', route: '/profile', target: 'profile.phone' },
      { id: 'congregation', text: 'congregation', route: '/profile', target: 'profile.congregation' },
      { id: 'availability', text: 'profileAvailability', route: '/profile', target: 'profile.availability' },
      { id: 'logout', text: 'logout', route: '/profile', target: 'profile.logout' },
    ],
  },
  {
    id: 'meetings',
    version: 1,
    text: 'meetings',
    icon: 'calendar-outline',
    audience: 'general',
    isAvailable: everyone,
    steps: [{ id: 'list', text: 'meetingsList', route: '/meetings', target: 'meetings.count' }],
  },
  {
    id: 'assignments',
    version: 1,
    text: 'assignments',
    icon: 'checkmark-done-outline',
    audience: 'general',
    isAvailable: everyone,
    steps: [
      { id: 'categories', text: 'assignmentCategories', route: '/assignments', target: 'assignments.categories' },
      { id: 'readers', text: 'assignmentReaders', route: '/assignments', target: 'assignments.readers' },
      { id: 'lists', text: 'readersList', route: '/assignments/readers', target: 'readers.list' },
    ],
  },
  {
    id: 'availability',
    version: 1,
    text: 'availability',
    icon: 'airplane-outline',
    audience: 'general',
    isAvailable: everyone,
    steps: [
      { id: 'form', text: 'availabilityForm', route: '/assignments/unavailability', target: 'availability.form' },
    ],
  },
  {
    id: 'reports',
    version: 1,
    text: 'reports',
    icon: 'document-text-outline',
    audience: 'general',
    isAvailable: everyone,
    steps: [
      { id: 'month', text: 'reportMonth', route: '/preaching', target: 'reports.month' },
      { id: 'status', text: 'reportStatus', route: '/preaching', target: 'reports.status' },
      { id: 'send', text: 'reportSend', route: '/preaching', target: 'reports.send' },
      {
        id: 'hours',
        text: 'reportHours',
        route: '/preaching',
        target: 'preaching.access',
        isAvailable: ({ user }) => isPioneer(user),
      },
      { id: 'access', text: 'preachingAccess', route: '/preaching', target: 'preaching.access' },
    ],
  },
  {
    id: 'hours',
    version: 1,
    text: 'hours',
    icon: 'time-outline',
    audience: 'general',
    isAvailable: ({ user }) => isPioneer(user),
    steps: [
      { id: 'month', text: 'hoursMonth', route: '/field-service', target: 'fieldService.month' },
      { id: 'calendar', text: 'hoursCalendar', route: '/field-service', target: 'fieldService.calendar' },
    ],
  },
  {
    id: 'my-territories',
    version: 1,
    text: 'myTerritories',
    icon: 'map-outline',
    audience: 'general',
    isAvailable: everyone,
    steps: [
      { id: 'month', text: 'territoriesMonth', route: '/preaching/territories', target: 'territories.month' },
    ],
  },
  {
    id: 'notifications',
    version: 1,
    text: 'notifications',
    icon: 'notifications-outline',
    audience: 'general',
    isAvailable: everyone,
    steps: [
      { id: 'filters', text: 'notificationFilters', route: '/notifications', target: 'notifications.filters' },
    ],
  },
  {
    id: 'organization',
    version: 1,
    text: 'organization',
    icon: 'git-network-outline',
    audience: 'general',
    isAvailable: ({ user }) => canViewOrgChart(user),
    steps: [{ id: 'chart', text: 'organizationChart', route: '/org-chart', target: 'organization.chart' }],
  },
  {
    id: 'cleaning',
    version: 1,
    text: 'cleaning',
    icon: 'sparkles-outline',
    audience: 'general',
    isAvailable: ({ user }) => canViewOwnCleaning(user),
    steps: [{ id: 'groups', text: 'cleaningGroups', route: '/cleaning', target: 'cleaning.filters' }],
  },
  {
    id: 'preferences',
    version: 1,
    text: 'preferences',
    icon: 'settings-outline',
    audience: 'general',
    isAvailable: ({ user }) => canAccessSettings(user),
    steps: [
      { id: 'notifications', text: 'notificationPreferences', route: '/settings', target: 'settings.notifications' },
      { id: 'application', text: 'appPreferences', route: '/settings', target: 'settings.application' },
    ],
  },
];
