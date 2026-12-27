import {
  type DocumentData,
  Timestamp,
  collection,
  collectionGroup,
  doc,
  getDoc,
  limit,
  orderBy,
  query,
  where,
} from 'firebase/firestore';

import { db } from '@/src/lib/firebase/app';
import {
  assignmentDocRef,
  congregationMeetingsCollectionRef,
} from '@/src/lib/firebase/refs';
import { Assignment } from '@/src/modules/assignments/types/assignment.types';
import {
  mapAssignmentFromCongregationDoc,
  mapAssignmentFromMeetingDoc,
  toAssignmentDate,
} from '@/src/modules/assignments/utils/assignment-mapper';
import {
  mapHospitalityListItem,
  parseHospitalityListId,
} from '@/src/modules/assignments/utils/hospitality-list-assignments';
import {
  getHospitalityScheduleItem,
  getPublishedHospitalityItemsForUser,
} from '@/src/services/hospitality-microphones/hospitality-microphones-service';
import { getQueryCacheFirst } from '@/src/services/repositories/firestore-cache-first';
import {
  MeetingProgramSection,
  normalizeMeetingSections,
} from '@/src/types/meeting/program';
import type { HospitalityScheduleItem } from '@/src/types/hospitality-microphones';
import { formatDateKey } from '@/src/utils/dates/date-key';
import type { DateBounds } from '@/src/utils/dates/month-range';

const ASSIGNMENTS_CACHE_TTL_MS = 60 * 1000;
const MAX_MEETINGS_PER_RANGE = 60;
const MAX_OWN_ASSIGNMENTS = 100;
const MAX_STANDALONE_ASSIGNMENTS = 300;

export interface AssignmentQueryOptions {
  congregationId: string;
  uid: string;
  cleaningGroupId?: string | null;
  bounds: DateBounds;
  forceServer?: boolean;
}

interface AssignmentDetailParams {
  congregationId: string;
  assignmentId: string;
  meetingId?: string;
  source?: 'meeting' | 'congregation';
  uid?: string | null;
  cleaningGroupId?: string | null;
}

interface MeetingLite {
  id: string;
  type: unknown;
  meetingDate: unknown;
  title?: string;
  sections: MeetingProgramSection[];
}

const mapMeetingLite = (id: string, data: DocumentData): MeetingLite => ({
  id,
  type: data.type,
  meetingDate: data.meetingDate ?? data.startDate,
  title: typeof data.title === 'string' ? data.title : undefined,
  sections: normalizeMeetingSections(
    data.sections,
    data.type === 'midweek' || data.meetingCategory === 'midweek' ? 'midweek' : 'weekend'
  ),
});

const toRangeKey = ({ startDate, endDate }: DateBounds): string =>
  `${startDate.toISOString()}::${endDate.toISOString()}`;

const getPublishedMeetings = ({ congregationId, bounds, forceServer }: AssignmentQueryOptions): Promise<MeetingLite[]> =>
  getQueryCacheFirst<MeetingLite[]>({
    cacheKey: `assignments-panel/${congregationId}/published-meetings/${toRangeKey(bounds)}`,
    query: query(
      congregationMeetingsCollectionRef(congregationId),
      where('publicationStatus', '==', 'published'),
      where('meetingDate', '>=', Timestamp.fromDate(bounds.startDate)),
      where('meetingDate', '<=', Timestamp.fromDate(bounds.endDate)),
      orderBy('meetingDate', 'asc'),
      limit(MAX_MEETINGS_PER_RANGE)
    ),
    maxAgeMs: ASSIGNMENTS_CACHE_TTL_MS,
    forceServer,
    mapSnapshot: (snapshot) => snapshot.docs.map((meetingDoc) => mapMeetingLite(meetingDoc.id, meetingDoc.data())),
  });

type MeetingAssignmentRow = { id: string; meetingId: string; data: DocumentData };
type MeetingAssignmentQuery = {
  congregationId: string;
  owner: { field: 'assignedToUid' | 'cleaningGroupId'; value: string };
  forceServer?: boolean;
};

/**
 * Asignaciones más recientes de una persona o de su grupo de limpieza. Incluye las de
 * reuniones sin publicar: sus dueños ya recibieron el aviso. El rango se aplica al
 * recibirlas porque las antiguas guardan la fecha como { seconds, nanoseconds } y
 * Firestore las dejaría fuera de un filtro por fecha.
 */
const listMeetingAssignmentsOf = (
  { congregationId, owner, forceServer }: MeetingAssignmentQuery
): Promise<MeetingAssignmentRow[]> => getQueryCacheFirst<MeetingAssignmentRow[]>({
  cacheKey: `assignments-panel/${congregationId}/own/${owner.field}/${owner.value}`,
  query: query(
    collectionGroup(db, 'assignments'),
    where('congregationId', '==', congregationId),
    where(owner.field, '==', owner.value),
    orderBy('dueDate', 'desc'),
    limit(MAX_OWN_ASSIGNMENTS)
  ),
  maxAgeMs: ASSIGNMENTS_CACHE_TTL_MS,
  forceServer,
  mapSnapshot: (snapshot) => snapshot.docs.flatMap((assignmentDoc) => {
    // El grupo también trae las tareas sueltas, que se leen aparte.
    const meetingRef = assignmentDoc.ref.parent.parent;
    return meetingRef?.parent.id === 'meetings'
      ? [{ id: assignmentDoc.id, meetingId: meetingRef.id, data: assignmentDoc.data() }]
      : [];
  }),
});

const listOwnMeetingAssignments = async (
  { uid, cleaningGroupId, ...options }: Omit<AssignmentQueryOptions, 'bounds'>
): Promise<MeetingAssignmentRow[]> => (await Promise.all([
  listMeetingAssignmentsOf({ ...options, owner: { field: 'assignedToUid', value: uid } }),
  cleaningGroupId
    ? listMeetingAssignmentsOf({ ...options, owner: { field: 'cleaningGroupId', value: cleaningGroupId } })
    : [],
])).flat();

/** Las asignaciones nuevas guardan el tipo de su reunión; en las antiguas sin publicar solo queda el día. */
const meetingTypeFromDate = (value: unknown): 'midweek' | 'weekend' => {
  const day = toAssignmentDate(value)?.getDay();
  return day === 0 || day === 6 ? 'weekend' : 'midweek';
};

const mapMeetingAssignmentRow = (
  { id, meetingId, data }: MeetingAssignmentRow,
  congregationId: string,
  meetings: MeetingLite[] = []
): Assignment => {
  const date = data.dueDate ?? data.date;
  return mapAssignmentFromMeetingDoc(id, data, {
    id: meetingId,
    congregationId,
    type: data.meetingType ?? meetings.find((meeting) => meeting.id === meetingId)?.type ?? meetingTypeFromDate(date),
    startDate: date,
  });
};

const listOwnHospitalityItems = (
  { congregationId, uid, bounds }: AssignmentQueryOptions
): Promise<HospitalityScheduleItem[]> => getPublishedHospitalityItemsForUser({
  congregationId,
  userId: uid,
  startDate: formatDateKey(bounds.startDate),
  endDate: formatDateKey(bounds.endDate),
});

/** En una reunión publicada manda su programa; la lista solo completa las que faltan por publicar. */
const withoutPublishedMeetings = (
  items: HospitalityScheduleItem[],
  meetings: MeetingLite[]
): HospitalityScheduleItem[] => {
  const published = new Set(meetings.flatMap((meeting) => {
    const date = toAssignmentDate(meeting.meetingDate);
    return date ? [`${formatDateKey(date)}:${meeting.type === 'midweek' ? 'midweek' : 'weekend'}`] : [];
  }));
  return items.filter((item) => !published.has(`${item.meetingDate}:${item.meetingType}`));
};

const normalizeName = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const mapProgramAssignment = (
  meeting: MeetingLite,
  congregationId: string,
  section: MeetingProgramSection,
  assignment: MeetingProgramSection['assignments'][number],
): Assignment | null => {
  if (section.isEnabled === false || assignment.assignmentScope !== 'internal') return null;
  const assignedUsers = assignment.assignees
    .filter((assignee) => assignee.assigneeType === 'registeredUser')
    .flatMap((assignee) => {
      const userId = normalizeName(assignee.assigneeUserId);
      return userId ? [{ userId, name: normalizeName(assignee.assigneeNameSnapshot) ?? userId }] : [];
    });
  if (!assignedUsers.length) return null;

  const meetingType = meeting.type === 'midweek' ? 'midweek' : 'weekend';
  const title = assignment.roleLabel ? `${assignment.roleLabel}: ${assignment.title}` : assignment.title;
  const id = `${meeting.id}:${assignment.assignmentKey}`;
  return {
    id,
    source: 'meeting',
    sourceKey: `meeting-program:${id}`,
    congregationId,
    meetingId: meeting.id,
    category: meetingType,
    subType: null,
    meetingType,
    date: toAssignmentDate(meeting.meetingDate)?.toISOString() ?? new Date().toISOString(),
    assignedUsers,
    notes: section.title,
    status: 'pending',
    title: title || meeting.title || 'Asignacion de reunion',
  };
};

const listMeetingProgramAssignments = (meetings: MeetingLite[], congregationId: string): Assignment[] =>
  meetings.flatMap((meeting) => meeting.sections.flatMap((section) =>
    section.assignments.flatMap((assignment) => {
      const mapped = mapProgramAssignment(meeting, congregationId, section, assignment);
      return mapped ? [mapped] : [];
    })
  ));

const mapMeetingProgramAssignmentByKey = (
  meeting: MeetingLite,
  congregationId: string,
  assignmentKey: string
): Assignment | null => {
  for (const section of meeting.sections) {
    const assignment = section.assignments.find((item) => item.assignmentKey === assignmentKey);
    const mapped = assignment && mapProgramAssignment(meeting, congregationId, section, assignment);
    if (mapped) return mapped;
  }
  return null;
};

const getMeetingProgramAssignmentByKey = async (
  congregationId: string,
  meetingId: string,
  assignmentKey: string
): Promise<Assignment | null> => {
  const meetingSnap = await getDoc(doc(db, 'congregations', congregationId, 'meetings', meetingId));
  if (!meetingSnap.exists()) return null;

  return mapMeetingProgramAssignmentByKey(
    mapMeetingLite(meetingSnap.id, meetingSnap.data()),
    congregationId,
    assignmentKey
  );
};

export const listStandaloneAssignments = async (
  congregationId: string,
  forceServer: boolean | undefined
): Promise<Assignment[]> => {
  const standaloneCollection = collection(db, 'congregations', congregationId, 'assignments');

  return await getQueryCacheFirst<Assignment[]>({
    cacheKey: `assignments-panel/${congregationId}/standalone/limit/${MAX_STANDALONE_ASSIGNMENTS}`,
    query: query(standaloneCollection, limit(MAX_STANDALONE_ASSIGNMENTS)),
    maxAgeMs: ASSIGNMENTS_CACHE_TTL_MS,
    forceServer,
    allowUnverifiedEmpty: false,
    mapSnapshot: (snapshot) =>
      snapshot.docs.map((assignmentDoc) =>
        mapAssignmentFromCongregationDoc(
          assignmentDoc.id,
          assignmentDoc.data(),
          congregationId
        )
      ),
  });
};

export const mergePanelAssignments = (...sources: Assignment[][]): Assignment[] => {
  const bySource = new Map<string, Assignment>();

  sources.flat().forEach((assignment) => {
    bySource.set(assignment.sourceKey, assignment);
  });

  return Array.from(bySource.values());
};

const matchBounds = (assignment: Assignment, bounds: DateBounds): boolean => {
  const date = toAssignmentDate(assignment.date);
  return date !== null && date >= bounds.startDate && date <= bounds.endDate;
};

/** Asignaciones propias del rango: solo reuniones publicadas, listas publicadas y las ya avisadas. */
export const getMeetingPanelAssignments = async (options: AssignmentQueryOptions): Promise<Assignment[]> => {
  if (!options.congregationId || !options.uid) return [];
  const [meetings, own, listItems] = await Promise.all([
    getPublishedMeetings(options),
    listOwnMeetingAssignments(options),
    listOwnHospitalityItems(options),
  ]);
  return mergePanelAssignments(
    own.map((row) => mapMeetingAssignmentRow(row, options.congregationId, meetings))
      .filter((assignment) => matchBounds(assignment, options.bounds)),
    listMeetingProgramAssignments(meetings, options.congregationId)
      .filter((assignment) => assignment.assignedUsers.some((person) => person.userId === options.uid)),
    withoutPublishedMeetings(listItems, meetings).map(mapHospitalityListItem),
  );
};

export const getAssignments = async (options: AssignmentQueryOptions): Promise<Assignment[]> => {
  if (!options.congregationId) return [];
  const [meetings, standalone] = await Promise.all([
    getMeetingPanelAssignments(options),
    listStandaloneAssignments(options.congregationId, options.forceServer),
  ]);
  return mergePanelAssignments(
    meetings,
    standalone.filter((assignment) => matchBounds(assignment, options.bounds))
  );
};

/** Turnos de un grupo de limpieza, sin descargar las reuniones a las que pertenecen. */
export const getCleaningGroupAssignments = async (params: {
  congregationId: string;
  cleaningGroupId: string;
  bounds: DateBounds;
  forceServer?: boolean;
}): Promise<Assignment[]> => {
  const { congregationId, cleaningGroupId, bounds, forceServer } = params;
  const [meetings, standalone] = await Promise.all([
    listMeetingAssignmentsOf({
      congregationId, owner: { field: 'cleaningGroupId', value: cleaningGroupId }, forceServer,
    }),
    listStandaloneAssignments(congregationId, forceServer),
  ]);
  return mergePanelAssignments(
    meetings.map((row) => mapMeetingAssignmentRow(row, congregationId)),
    standalone
  ).filter((assignment) => matchBounds(assignment, bounds));
};

export const getAssignmentById = async (
  params: AssignmentDetailParams
): Promise<Assignment | null> => {
  const congregationId = params.congregationId.trim();
  const assignmentId = params.assignmentId.trim();

  if (!congregationId || !assignmentId) return null;

  const listItem = parseHospitalityListId(assignmentId);
  if (listItem) {
    const item = await getHospitalityScheduleItem({ congregationId, ...listItem });
    return item ? mapHospitalityListItem(item) : null;
  }

  const separator = assignmentId.indexOf(':');
  const meetingIdFromCompound = separator > 0 ? assignmentId.slice(0, separator) : '';
  const assignmentKeyFromCompound = separator > 0 ? assignmentId.slice(separator + 1) : '';
  if (params.source !== 'congregation' && meetingIdFromCompound && assignmentKeyFromCompound &&
    (!params.meetingId || params.meetingId === meetingIdFromCompound)) {
    const programAssignment = await getMeetingProgramAssignmentByKey(
      congregationId,
      meetingIdFromCompound,
      assignmentKeyFromCompound
    );

    if (programAssignment) {
      return programAssignment;
    }
  }

  if (params.source === 'congregation' || (!params.source && !params.meetingId)) {
    const standaloneRef = doc(db, 'congregations', congregationId, 'assignments', assignmentId);
    const standaloneSnap = await getDoc(standaloneRef);

    if (standaloneSnap.exists()) {
      return mapAssignmentFromCongregationDoc(
        standaloneSnap.id,
        standaloneSnap.data(),
        congregationId
      );
    }
    if (params.source === 'congregation') return null;
  }

  if (params.meetingId) {
    const meetingSnap = await getDoc(
      assignmentDocRef(congregationId, params.meetingId, assignmentId)
    );

    if (meetingSnap.exists()) {
      return mapMeetingAssignmentRow(
        { id: meetingSnap.id, meetingId: params.meetingId, data: meetingSnap.data() },
        congregationId
      );
    }

    const programAssignment = await getMeetingProgramAssignmentByKey(
      congregationId,
      params.meetingId,
      assignmentId.startsWith(`${params.meetingId}-`) ? assignmentId.slice(params.meetingId.length + 1) : assignmentId
    );

    if (programAssignment) {
      return programAssignment;
    }
    if (params.source === 'meeting') return null;
  }

  // Un aviso puede abrir la asignación solo con su id, sin la reunión a la que pertenece.
  if (!params.uid) return null;
  const own = await listOwnMeetingAssignments({
    congregationId,
    uid: params.uid,
    cleaningGroupId: params.cleaningGroupId,
    forceServer: true,
  });

  const row = own.find((item) =>
    item.id === assignmentId && (!params.meetingId || item.meetingId === params.meetingId)
  );
  return row ? mapMeetingAssignmentRow(row, congregationId) : null;
};
