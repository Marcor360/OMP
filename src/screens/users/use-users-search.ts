import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { getAllUsers } from '@/src/services/users/users-service';
import type { AppUser } from '@/src/types/user';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { createLogger } from '@/src/utils/logger';
import { filterPersonCandidates } from '@/src/utils/search/person-search';

const log = createLogger('users-search');

type UsersSearchParams = {
  congregationId: string | null | undefined;
  /** Usuarios de las páginas ya cargadas. */
  loadedUsers: AppUser[];
  /** Indica que faltan páginas por cargar. */
  hasMore: boolean;
};

/**
 * Busca en toda la congregación aunque la lista se cargue por páginas. El directorio
 * completo se pide solo al buscar y si faltan páginas; mientras llega, busca en lo cargado.
 */
export function useUsersSearch({ congregationId, loadedUsers, hasMore }: UsersSearchParams) {
  const [search, setSearch] = useState('');
  const [directory, setDirectory] = useState<AppUser[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const isSearching = search.trim().length > 0;
  const needsDirectory = isSearching && hasMore && Boolean(congregationId);

  const loadDirectory = useCallback(async (forceServer: boolean) => {
    if (!congregationId) return;
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const users = await getAllUsers(congregationId, { forceServer });
      if (requestId === requestIdRef.current) setDirectory(users);
    } catch (requestError) {
      if (requestId !== requestIdRef.current) return;
      log.error('useUsersSearch load error:', requestError);
      setError(formatFirestoreError(requestError));
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [congregationId]);

  useEffect(() => {
    if (!needsDirectory) return;
    void loadDirectory(false);
    return () => {
      requestIdRef.current += 1;
      setDirectory(null);
      setLoading(false);
      setError(null);
    };
  }, [loadDirectory, needsDirectory]);

  const reload = useCallback(async () => {
    if (needsDirectory) await loadDirectory(true);
  }, [loadDirectory, needsDirectory]);

  const results = useMemo(
    () => filterPersonCandidates(directory ?? loadedUsers, search),
    [directory, loadedUsers, search]
  );

  return { search, setSearch, isSearching, results, loading, error, reload };
}
