import { logger } from 'firebase-functions/v2';

import { adminDb } from '../config/firebaseAdmin.js';
import { retentionCutoff } from './retention-policy.js';

/** Meses completos que se conserva una lista después de su último mes: la de enero se borra al terminar abril. */
export const PLANNING_LIST_RETENTION_MONTHS = 3;

/** Primer día que se conserva: se borran las listas que terminaron antes. */
export const planningListCutoff = (now: Date): string =>
  `${retentionCutoff(now, PLANNING_LIST_RETENTION_MONTHS).toISOString().slice(0, 7)}-01`;

/**
 * Borra las listas de asignaciones vencidas, con su historial. Los borradores no se tocan.
 * Consulta por congregación para no necesitar un índice de grupo de colecciones.
 */
export async function deleteExpiredPlanningLists(now: Date): Promise<{ deletedLists: number; errors: number }> {
  const cutoff = planningListCutoff(now);
  const congregations = await adminDb.collection('congregations').select().get();
  const stats = { deletedLists: 0, errors: 0 };
  for (const congregation of congregations.docs) {
    try {
      const expired = await congregation.ref.collection('hospitalitySchedules').where('endDate', '<', cutoff).get();
      for (const list of expired.docs) {
        if (list.get('status') !== 'published' && list.get('status') !== 'archived') continue;
        await adminDb.recursiveDelete(list.ref);
        stats.deletedLists += 1;
      }
    } catch (error) {
      stats.errors += 1;
      logger.error('[scheduledDataCleanup] Error eliminando listas de asignaciones vencidas', {
        congregationId: congregation.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return stats;
}
