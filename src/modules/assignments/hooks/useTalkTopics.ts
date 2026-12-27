import { useCallback, useEffect, useRef, useState } from 'react';

import type { TalkTopic } from '@/functions/src/shared/talk-topics';
import { getTalkTopics } from '@/src/modules/assignments/services/talk-topics.service';
import { formatFirestoreError } from '@/src/utils/errors/errors';

/** Lee la lista de temas mientras `enabled` sea verdadero; no abre escuchas en tiempo real. */
export function useTalkTopics(congregationId: string | null | undefined, enabled: boolean) {
  const [topics, setTopics] = useState<TalkTopic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const latestRequest = useRef(0);

  const reload = useCallback(async () => {
    if (!congregationId || !enabled) return;
    const request = ++latestRequest.current;
    setLoading(true);
    try {
      const next = await getTalkTopics(congregationId);
      if (request !== latestRequest.current) return;
      setTopics(next);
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

  return { error, loading, reload, setTopics, topics };
}
