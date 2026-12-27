import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

import { db, functions } from '@/src/lib/firebase/app';
import type {
  ArchiveHospitalityScheduleResult,
  EnsurePlanningMeetingsParams,
  EnsurePlanningMeetingsResult,
  HospitalityScheduleRepository,
  SaveHospitalityScheduleDraftParams,
  SaveHospitalityScheduleDraftResult,
} from '@/src/services/repositories/ports/hospitality-schedule-repository.port';
import type {
  HospitalityOptionalRoles,
  HospitalitySchedule,
  HospitalityScheduleItem,
} from '@/src/types/hospitality-microphones';

const schedulesRef = (congregationId: string) =>
  collection(db, 'congregations', congregationId, 'hospitalitySchedules');

const scheduleItemsRef = (congregationId: string, scheduleId: string) =>
  collection(db, 'congregations', congregationId, 'hospitalitySchedules', scheduleId, 'items');

const normalizeOptionalRoles = (value: unknown): HospitalityOptionalRoles | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const record = value as Record<string, unknown>;
  return {
    microphoneThree: record.microphoneThree === true,
    attendantExtra: record.attendantExtra === true,
  };
};

const normalizeSchedule = (id: string, data: Record<string, unknown>): HospitalitySchedule => ({
  id,
  congregationId: typeof data.congregationId === 'string' ? data.congregationId : '',
  title: typeof data.title === 'string' ? data.title : '',
  startDate: typeof data.startDate === 'string' ? data.startDate : '',
  endDate: typeof data.endDate === 'string' ? data.endDate : '',
  monthIds: Array.isArray(data.monthIds)
    ? data.monthIds.filter((item): item is string => typeof item === 'string')
    : [],
  totalMeetings: typeof data.totalMeetings === 'number' ? data.totalMeetings : 0,
  status:
    data.status === 'published' || data.status === 'archived' ? data.status : 'draft',
  createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
  updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
  createdAt: data.createdAt as HospitalitySchedule['createdAt'],
  updatedAt: data.updatedAt as HospitalitySchedule['updatedAt'],
  publishedAt: data.publishedAt as HospitalitySchedule['publishedAt'],
  optionalRoles: normalizeOptionalRoles(data.optionalRoles),
  draftRevision: typeof data.draftRevision === 'number' ? data.draftRevision : 0,
});

const normalizeItem = (id: string, data: Record<string, unknown>): HospitalityScheduleItem => ({
  id,
  congregationId: typeof data.congregationId === 'string' ? data.congregationId : '',
  scheduleId: typeof data.scheduleId === 'string' ? data.scheduleId : '',
  meetingId: typeof data.meetingId === 'string' ? data.meetingId : undefined,
  meetingDate: typeof data.meetingDate === 'string' ? data.meetingDate : '',
  meetingType: data.meetingType === 'midweek' ? 'midweek' : 'weekend',
  roleKey:
    data.roleKey === 'chairman' ||
    data.roleKey === 'microphoneOne' ||
    data.roleKey === 'microphoneTwo' ||
    data.roleKey === 'microphoneThree' ||
    data.roleKey === 'attendantDoor' ||
    data.roleKey === 'attendantAuditorium' ||
    data.roleKey === 'attendantExtra' ||
    data.roleKey === 'watchtowerReader' ||
    data.roleKey === 'midweekBibleStudyReader' ||
    data.roleKey === 'audioVideo'
      ? data.roleKey
      : 'microphoneOne',
  roleLabel: typeof data.roleLabel === 'string' ? data.roleLabel : '',
  userId: typeof data.userId === 'string' ? data.userId : '',
  userNameSnapshot: typeof data.userNameSnapshot === 'string' ? data.userNameSnapshot : '',
  ...(data.automatic === true ? { automatic: true as const } : {}),
  status:
    data.status === 'cancelled' || data.status === 'completed' ? data.status : 'scheduled',
  createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
  updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
  createdAt: data.createdAt as HospitalityScheduleItem['createdAt'],
  updatedAt: data.updatedAt as HospitalityScheduleItem['updatedAt'],
});

export const firestoreHospitalityScheduleRepository: HospitalityScheduleRepository = {
  ensurePlanningMeetings: async (
    params: EnsurePlanningMeetingsParams
  ): Promise<EnsurePlanningMeetingsResult> => {
    const callable = httpsCallable<
      EnsurePlanningMeetingsParams,
      { ok: true } & EnsurePlanningMeetingsResult
    >(functions, 'ensurePlanningMeetingsByManager');
    const result = await callable(params);

    return {
      createdMidweek: result.data.createdMidweek,
      createdWeekend: result.data.createdWeekend,
      existing: result.data.existing,
    };
  },

  listSchedules: async (congregationId: string): Promise<HospitalitySchedule[]> => {
    const snap = await getDocs(
      query(schedulesRef(congregationId), where('status', 'in', ['draft', 'published']))
    );
    return snap.docs
      .map((docSnap) => normalizeSchedule(docSnap.id, docSnap.data()))
      .sort((l, r) => l.startDate.localeCompare(r.startDate));
  },

  listPublishedSchedules: async (congregationId: string): Promise<HospitalitySchedule[]> => {
    const snap = await getDocs(
      query(schedulesRef(congregationId), where('status', '==', 'published'))
    );
    return snap.docs.map((docSnap) => normalizeSchedule(docSnap.id, docSnap.data()));
  },

  listScheduleItems: async (
    congregationId: string,
    scheduleId: string
  ): Promise<HospitalityScheduleItem[]> => {
    const snap = await getDocs(scheduleItemsRef(congregationId, scheduleId));
    return snap.docs
      .map((docSnap) => normalizeItem(docSnap.id, docSnap.data()))
      .sort(
        (l, r) =>
          l.meetingDate.localeCompare(r.meetingDate) || l.roleLabel.localeCompare(r.roleLabel)
      );
  },

  listScheduledItemsForDateAndType: async (params: {
    congregationId: string;
    scheduleId: string;
    meetingDate: string;
    meetingType: 'midweek' | 'weekend';
  }): Promise<HospitalityScheduleItem[]> => {
    const snap = await getDocs(
      query(
        scheduleItemsRef(params.congregationId, params.scheduleId),
        where('meetingDate', '==', params.meetingDate),
        where('meetingType', '==', params.meetingType),
        where('status', '==', 'scheduled')
      )
    );
    return snap.docs.map((docSnap) => normalizeItem(docSnap.id, docSnap.data()));
  },

  listScheduledItemsForUser: async ({ congregationId, scheduleId, userId }): Promise<HospitalityScheduleItem[]> => {
    const snap = await getDocs(
      query(
        scheduleItemsRef(congregationId, scheduleId),
        where('userId', '==', userId),
        where('status', '==', 'scheduled')
      )
    );
    return snap.docs.map((docSnap) => normalizeItem(docSnap.id, docSnap.data()));
  },

  getScheduleItem: async ({ congregationId, scheduleId, itemId }): Promise<HospitalityScheduleItem | null> => {
    const snap = await getDoc(doc(scheduleItemsRef(congregationId, scheduleId), itemId));
    return snap.exists() ? normalizeItem(snap.id, snap.data()) : null;
  },

  saveDraft: async (
    params: SaveHospitalityScheduleDraftParams
  ): Promise<SaveHospitalityScheduleDraftResult> => {
    const callable = httpsCallable<
      SaveHospitalityScheduleDraftParams,
      { ok: true } & SaveHospitalityScheduleDraftResult
    >(functions, 'saveHospitalityScheduleDraftByManager');
    const result = await callable(params);

    return {
      scheduleId: result.data.scheduleId,
      created: result.data.created,
      savedItems: result.data.savedItems,
      droppedItems: result.data.droppedItems,
      draftRevision: result.data.draftRevision,
    };
  },

  archiveSchedule: async (params: {
    congregationId: string;
    scheduleId: string;
  }): Promise<ArchiveHospitalityScheduleResult> => {
    const callable = httpsCallable<
      { congregationId: string; scheduleId: string },
      { ok: true } & ArchiveHospitalityScheduleResult
    >(functions, 'archiveHospitalityScheduleByManager');
    const result = await callable(params);

    return { cancelledItems: result.data.cancelledItems };
  },

  publishSchedule: async (params: {
    congregationId: string;
    scheduleId: string;
    syncMeetings?: boolean;
  }): Promise<{ syncedMeetings: number; missingMeetings: number }> => {
    const callable = httpsCallable<
      { congregationId: string; scheduleId: string; syncMeetings?: boolean },
      { ok: true; syncedMeetings: number; missingMeetings: number }
    >(functions, 'publishHospitalityScheduleByManager');

    const result = await callable({
      congregationId: params.congregationId,
      scheduleId: params.scheduleId,
      syncMeetings: params.syncMeetings,
    });

    return {
      syncedMeetings: result.data.syncedMeetings,
      missingMeetings: result.data.missingMeetings,
    };
  },

  substituteAssignment: async (params: {
    congregationId: string;
    scheduleId: string;
    itemId: string;
    newUserId: string;
  }): Promise<{ meetingSynced: boolean }> => {
    const callable = httpsCallable<
      { congregationId: string; scheduleId: string; itemId: string; newUserId: string },
      { ok: true; meetingSynced: boolean }
    >(functions, 'substituteHospitalityAssignmentByManager');

    const result = await callable(params);

    return { meetingSynced: result.data.meetingSynced };
  },
  assignPublishedAssignment: async (params) => {
    const callable = httpsCallable<typeof params, { ok: true; itemId: string; meetingSynced: boolean }>(
      functions, 'assignHospitalityAssignmentByManager'
    );
    const result = await callable(params);
    return { itemId: result.data.itemId, meetingSynced: result.data.meetingSynced };
  },
};
