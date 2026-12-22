import { useCallback, useEffect, useState } from 'react';

import { getCleaningGroupById } from '@/src/modules/cleaning/services/cleaning-service';
import { CleaningGroup } from '@/src/modules/cleaning/types/cleaning-group.types';
import { getErrorText } from '@/src/utils/errors/error-text';
import { formatFirestoreError } from '@/src/utils/errors/errors';

interface UseCleaningGroupDetailResult {
  group: CleaningGroup | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

/** Carga el detalle de un grupo de limpieza por su ID. */
export function useCleaningGroupDetail(
  groupId: string,
  congregationId?: string | null
): UseCleaningGroupDetailResult {
  const [group, setGroup] = useState<CleaningGroup | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  useEffect(() => {
    if (!groupId) {
      setGroup(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const load = async () => {
      try {
        const data = await getCleaningGroupById(groupId, congregationId);
        if (!cancelled) {
          setGroup(data);
          if (!data) setError(getErrorText('LIM-001'));
        }
      } catch (err) {
        if (!cancelled) {
          setError(formatFirestoreError(err));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [congregationId, groupId, refreshKey]);

  return { group, loading, error, refresh };
}
