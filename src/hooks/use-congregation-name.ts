import { useEffect, useState } from 'react';

import { getCongregationDisplayName } from '@/src/services/congregations/congregations-service';

/** Nombre visible de la congregación. Lee la copia local antes que Firestore. */
export function useCongregationName(congregationId: string | null | undefined): string {
  const [resolved, setResolved] = useState({ congregationId: '', name: '' });

  useEffect(() => {
    if (!congregationId) return;

    let isActive = true;
    void getCongregationDisplayName(congregationId).then((name) => {
      if (isActive) setResolved({ congregationId, name });
    });

    return () => {
      isActive = false;
    };
  }, [congregationId]);

  return resolved.congregationId === congregationId ? resolved.name : '';
}
