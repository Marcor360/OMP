import type { Assignment } from '@/src/modules/assignments/types/assignment.types';
import type { HospitalityScheduleItem } from '@/src/types/hospitality-microphones';
import { parseDateKey } from '@/src/utils/dates/date-key';

const ID_PREFIX = 'hospitality-list';

/** Un puesto de una lista publicada, visible aunque su reunión siga sin publicarse. */
export const mapHospitalityListItem = (item: HospitalityScheduleItem): Assignment => {
  const id = [ID_PREFIX, item.scheduleId, item.id].join(':');
  return {
    id,
    source: 'meeting',
    sourceKey: `meeting-program:${id}`,
    congregationId: item.congregationId,
    category: item.meetingType,
    subType: null,
    meetingType: item.meetingType,
    date: (parseDateKey(item.meetingDate) ?? new Date()).toISOString(),
    assignedUsers: [{ userId: item.userId, name: item.userNameSnapshot || item.userId }],
    status: 'pending',
    title: item.roleLabel,
  };
};

export const parseHospitalityListId = (id: string): { scheduleId: string; itemId: string } | null => {
  const [prefix, scheduleId, ...rest] = id.split(':');
  const itemId = rest.join(':');
  return prefix === ID_PREFIX && scheduleId && itemId ? { scheduleId, itemId } : null;
};
