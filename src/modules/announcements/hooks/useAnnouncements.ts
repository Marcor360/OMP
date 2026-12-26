import { useCallback, useEffect, useRef, useState } from 'react';

import { useUser } from '@/src/context/user-context';
import { useRefreshOnFocus } from '@/src/hooks/use-refresh-on-focus';
import { type Announcement, getAnnouncements } from '@/src/modules/announcements/services/announcements.service';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { canSendAnnouncements } from '@/src/utils/permissions/permissions';

export function useAnnouncements() {
  const { appUser, congregationId, loadingProfile } = useUser();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const latestRequest = useRef(0);

  const reload = useCallback(async () => {
    if (!congregationId) {
      setLoading(false);
      return;
    }
    const request = ++latestRequest.current;
    try {
      const items = await getAnnouncements(congregationId);
      if (request !== latestRequest.current) return;
      setAnnouncements(items);
      setError(null);
    } catch (requestError) {
      if (request === latestRequest.current) setError(formatFirestoreError(requestError));
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [congregationId]);

  useEffect(() => {
    if (!loadingProfile) void reload();
    return () => { latestRequest.current += 1; };
  }, [loadingProfile, reload]);
  useRefreshOnFocus(reload, !loadingProfile);

  return {
    announcements, canSend: canSendAnnouncements(appUser), congregationId, error, loading: loading || loadingProfile, reload,
  };
}
