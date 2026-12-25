import type {
  HospitalityMeetingType,
  HospitalityOptionalRoles,
  HospitalityRoleKey,
  HospitalitySchedule,
  HospitalityScheduleItem,
} from '@/src/types/hospitality-microphones';

export type EnsurePlanningMeetingsParams = {
  congregationId: string;
  startDate: string;
  endDate: string;
  midweekDay: number;
  weekendDay: number;
  /** Zona horaria del dispositivo, para guardar cada reunión en su día local. */
  timeZone?: string;
};

export type EnsurePlanningMeetingsResult = {
  createdMidweek: number;
  createdWeekend: number;
  existing: number;
};

export type SaveHospitalityScheduleDraftItem = {
  meetingId: string;
  meetingDate: string;
  meetingType: HospitalityMeetingType;
  roleKey: HospitalityRoleKey;
  userId: string;
  automatic?: true;
};

export type SaveHospitalityScheduleDraftParams = {
  congregationId: string;
  scheduleId?: string;
  title: string;
  startDate: string;
  endDate: string;
  optionalRoles: HospitalityOptionalRoles;
  items: SaveHospitalityScheduleDraftItem[];
  /** Revisión del borrador cargado, o null si se crea uno nuevo para el rango. */
  expectedRevision: number | null;
};

export type DroppedHospitalityScheduleItem = {
  meetingDate: string;
  roleKey: string;
  userId: string;
  reason: string;
};

export type SaveHospitalityScheduleDraftResult = {
  scheduleId: string;
  created: boolean;
  savedItems: number;
  droppedItems: DroppedHospitalityScheduleItem[];
  draftRevision: number;
};

export type ArchiveHospitalityScheduleResult = {
  cancelledItems: number;
};

export interface HospitalityScheduleRepository {
  ensurePlanningMeetings(
    params: EnsurePlanningMeetingsParams
  ): Promise<EnsurePlanningMeetingsResult>;
  listSchedules(congregationId: string): Promise<HospitalitySchedule[]>;
  listPublishedSchedules(congregationId: string): Promise<HospitalitySchedule[]>;
  listScheduleItems(congregationId: string, scheduleId: string): Promise<HospitalityScheduleItem[]>;
  listScheduledItemsForDateAndType(params: {
    congregationId: string;
    scheduleId: string;
    meetingDate: string;
    meetingType: 'midweek' | 'weekend';
  }): Promise<HospitalityScheduleItem[]>;
  listScheduledItemsForUser(params: {
    congregationId: string;
    scheduleId: string;
    userId: string;
  }): Promise<HospitalityScheduleItem[]>;
  getScheduleItem(params: {
    congregationId: string;
    scheduleId: string;
    itemId: string;
  }): Promise<HospitalityScheduleItem | null>;
  saveDraft(
    params: SaveHospitalityScheduleDraftParams
  ): Promise<SaveHospitalityScheduleDraftResult>;
  archiveSchedule(params: {
    congregationId: string;
    scheduleId: string;
  }): Promise<ArchiveHospitalityScheduleResult>;
  publishSchedule(params: {
    congregationId: string;
    scheduleId: string;
    syncMeetings?: boolean;
  }): Promise<{ syncedMeetings: number; missingMeetings: number }>;
  substituteAssignment(params: {
    congregationId: string;
    scheduleId: string;
    itemId: string;
    newUserId: string;
  }): Promise<{ meetingSynced: boolean }>;
  assignPublishedAssignment(params: {
    congregationId: string; scheduleId: string; meetingId: string; meetingDate: string;
    meetingType: 'midweek' | 'weekend'; roleKey: HospitalityRoleKey; newUserId: string;
  }): Promise<{ itemId: string; meetingSynced: boolean }>;
}
