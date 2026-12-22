import { useCallback, useEffect, useRef, useState } from 'react';

import type { UserUnavailablePeriod } from '@/functions/src/shared/unavailability';
import { useUser } from '@/src/context/user-context';
import {
  getCongregationUnavailablePeriods,
  getMyUnavailablePeriods,
} from '@/src/modules/assignments/services/unavailability.service';
import {
  type ActiveCongregationUser,
  getActiveCongregationUsers,
} from '@/src/services/users/active-users-service';
import { formatDateKey } from '@/src/utils/dates/date-key';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { canManageUnavailability } from '@/src/utils/permissions/permissions';

/** Ausencias propias o, si la persona asigna a otras, las de toda la congregación. */
export function useUnavailability() {
  const { appUser, congregationId, uid, loadingProfile } = useUser();
  const canManage = canManageUnavailability(appUser);
  const [periods, setPeriods] = useState<UserUnavailablePeriod[]>([]);
  const [users, setUsers] = useState<ActiveCongregationUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const latestRequest = useRef(0);

  const reload = useCallback(async () => {
    if (!congregationId || !uid) {
      setLoading(false);
      return;
    }
    const request = ++latestRequest.current;
    const todayKey = formatDateKey(new Date());
    try {
      const [nextPeriods, nextUsers] = await Promise.all([
        canManage
          ? getCongregationUnavailablePeriods(congregationId, todayKey)
          : getMyUnavailablePeriods(congregationId, uid, todayKey),
        canManage ? getActiveCongregationUsers(congregationId) : [],
      ]);
      if (request !== latestRequest.current) return;
      setPeriods(nextPeriods);
      setUsers(nextUsers);
      setError(null);
    } catch (requestError) {
      if (request === latestRequest.current) setError(formatFirestoreError(requestError));
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [canManage, congregationId, uid]);

  useEffect(() => {
    if (!loadingProfile) void reload();
    return () => { latestRequest.current += 1; };
  }, [loadingProfile, reload]);

  return { appUser, canManage, congregationId, error, loading: loading || loadingProfile, periods, reload, uid, users };
}
