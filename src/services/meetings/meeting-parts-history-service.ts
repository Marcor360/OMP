import { meetingPartHistory, type MeetingPartHistoryEntry } from '@/src/modules/assignments/utils/meeting-parts-proposal';
import { timestampToDate } from '@/src/services/meetings/meeting.mapper';
import { getMeetingsByWeek } from '@/src/services/meetings/meetings-service';
import { formatDateKey } from '@/src/utils/dates/date-key';

const DAYS_BEFORE = 56;
// Cubre el mes completo de la reunion: el maximo mensual cuenta tambien las fechas posteriores.
const DAYS_AFTER = 31;

const shiftDays = (date: Date, days: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** Participaciones cercanas a la reunion: una sola consulta acotada, sin escuchas en tiempo real. */
export const getMeetingPartsHistory = async (params: {
  congregationId: string;
  meetingId: string;
  meetingDate: Date;
}): Promise<MeetingPartHistoryEntry[]> => {
  const meetings = await getMeetingsByWeek(
    params.congregationId,
    shiftDays(params.meetingDate, -DAYS_BEFORE),
    shiftDays(params.meetingDate, DAYS_AFTER),
    { includeMidweek: true, publicationStatus: 'all' }
  );

  return meetings.filter((meeting) => meeting.id !== params.meetingId).flatMap((meeting) => {
    const date = timestampToDate(meeting.meetingDate ?? meeting.startDate);
    return date ? meetingPartHistory(meeting.sections ?? [], formatDateKey(date)) : [];
  });
};
