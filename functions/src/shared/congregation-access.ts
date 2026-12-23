/**
 * Fuente unica del bloqueo administrativo de una congregacion en Cloud Functions.
 * PURO: prohibido importar firebase, firebase-admin o react-native aqui.
 * Espejo de congregationDataAccessBlocked() y systemMaintenanceDataBlocked() en
 * rules_src/07-congregation-access.rules: cualquier cambio va en ambos.
 */
import { billingTimestampToMillis as timestampToMillis } from './billing-restriction.js';

type RecordLike = Record<string, unknown>;

/** Documentos de `system/` que pueden bloquear a todas las congregaciones. */
export const SYSTEM_ACCESS_DOC_IDS = ['maintenance', 'congregationAccess', 'platform'] as const;

/** Tope de los bloqueos por mantenimiento; pausas, bloqueos y archivos no lo usan. */
const MAX_ACCESS_BLOCK_MS = 5 * 60 * 60 * 1000;

const BLOCKED_STATUSES: ReadonlySet<unknown> = new Set([
  'inactive', 'inactivo', 'disabled', 'desactivada',
  'suspended', 'suspendida', 'maintenance', 'mantenimiento',
]);
const ADMINISTRATIVE_BLOCKS: ReadonlySet<unknown> = new Set(['paused', 'blocked', 'archived']);

const BLOCK_END_FIELDS = [
  'blockedUntil', 'disabledUntil', 'deactivatedUntil', 'maintenanceUntil', 'maintenanceEndsAt',
  'unlockAt', 'reactivateAt', 'reactivationAt', 'expiresAt', 'endsAt',
] as const;
const BLOCK_START_FIELDS = [
  'deactivatedAt', 'disabledAt', 'blockedAt', 'maintenanceStartedAt', 'startedAt', 'updatedAt',
] as const;

const hasPassed = (value: unknown, nowMs: number, extraMs = 0): boolean => {
  const millis = timestampToMillis(value);
  return millis !== null && millis + extraMs <= nowMs;
};

const isMaintenanceExpired = (data: RecordLike, nowMs: number): boolean => {
  if (BLOCK_END_FIELDS.some((field) => hasPassed(data[field], nowMs))) return true;

  // createdAt solo cuenta como inicio cuando no hay otra fecha.
  const startFields = BLOCK_START_FIELDS.some((field) => field in data)
    ? BLOCK_START_FIELDS
    : (['createdAt'] as const);
  return startFields.some((field) => hasPassed(data[field], nowMs, MAX_ACCESS_BLOCK_MS));
};

export const isCongregationAccessBlocked = (data: RecordLike, nowMs: number = Date.now()): boolean => {
  const lifecycleStatus = 'lifecycleStatus' in data ? data.lifecycleStatus : 'active';
  const flagged =
    data.disabled === true ||
    data.deactivated === true ||
    data.accessDisabled === true ||
    data.isActive === false ||
    data.active === false ||
    data.enabled === false ||
    lifecycleStatus !== 'active' ||
    BLOCKED_STATUSES.has(data.status);
  if (!flagged) return false;

  // Solo una pausa termina sola, y unicamente en pausedUntil.
  return ADMINISTRATIVE_BLOCKS.has(lifecycleStatus)
    ? !(lifecycleStatus === 'paused' && hasPassed(data.pausedUntil, nowMs))
    : !isMaintenanceExpired(data, nowMs);
};

export const isSystemAccessBlocked = (data: RecordLike, nowMs: number = Date.now()): boolean =>
  (data.maintenanceMode === true ||
    data.systemMaintenance === true ||
    data.disableCongregations === true ||
    data.allCongregationsDisabled === true ||
    data.congregationsDisabled === true ||
    data.enabled === false ||
    data.isActive === false) &&
  !isMaintenanceExpired(data, nowMs);
