import { useCallback, useEffect, useRef, useState } from 'react';

import { getMeetingsByWeek } from '@/src/services/meetings/meetings-service';
import { isWeekendMeeting } from '@/src/services/meetings/weekend-assignment-conflict-service';
import { type ActiveCongregationUser, getActiveCongregationUsers } from '@/src/services/users/active-users-service';
import type { Meeting } from '@/src/types/meeting';
import { getOperationalWindow } from '@/src/utils/dates/operational-window';
import { formatFirestoreError } from '@/src/utils/errors/errors';

/** Próximas reuniones de fin de semana que ya aceptan asignaciones, y las personas activas. */
export function useMeetingTalks(congregationId: string | null | undefined, enabled: boolean) {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [users, setUsers] = useState<ActiveCongregationUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const latestRequest = useRef(0);

  const reload = useCallback(async () => {
    if (!congregationId || !enabled) return;
    const request = ++latestRequest.current;
    const { start, end } = getOperationalWindow();
    try {
      const [nextMeetings, nextUsers] = await Promise.all([
        getMeetingsByWeek(congregationId, start, end, { forceServer: true, publicationStatus: 'all' }),
        getActiveCongregationUsers(congregationId),
      ]);
      if (request !== latestRequest.current) return;
      setMeetings(nextMeetings.filter((meeting) =>
        isWeekendMeeting(meeting) && (meeting.publicationStatus ?? 'draft') !== 'draft'));
      setUsers(nextUsers);
      setError(null);
    } catch (requestError) {
      if (request === latestRequest.current) setError(formatFirestoreError(requestError));
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [congregationId, enabled]);

  useEffect(() => {
    void reload();
    return () => { latestRequest.current += 1; };
  }, [reload]);

  return { error, loading, meetings, reload, users };
}
