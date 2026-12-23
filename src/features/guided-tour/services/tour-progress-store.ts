import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  emptyTourProgress,
  mergeTourProgress,
  parseTourProgress,
} from '@/src/features/guided-tour/model/tour-progress';
import type { TourProgress } from '@/src/features/guided-tour/model/tour.types';
import { firestoreTourProgressRepository } from '@/src/services/repositories/firestore/firestore-tour-progress-repository';
import type { TourProgressRepository } from '@/src/services/repositories/ports/tour-progress-repository.port';
import { createLogger } from '@/src/utils/logger';

const log = createLogger('tour-progress');

/** Agrupa los pasos seguidos en una sola escritura. */
export const SYNC_DELAY_MS = 20_000;
export const SYNC_TIMEOUT_MS = 15_000;
/** Al volver al centro de aprendizaje no se relee la cuenta antes de este plazo. */
export const REFRESH_INTERVAL_MS = 5 * 60_000;

export const getTourStorageKey = (uid: string): string => `@omp/guided-tour-v1:${uid}`;

export type TourProgressState = {
  progress: TourProgress;
  /** El avance local ya se leyó. */
  isLoaded: boolean;
  /** La cuenta ya respondió: es seguro decidir si se invita a la persona. */
  isAccountChecked: boolean;
  /** Hay cambios guardados solo en este dispositivo. */
  hasPendingChanges: boolean;
};

type Storage = Pick<typeof AsyncStorage, 'getItem' | 'setItem'>;

const withTimeout = <T,>(operation: Promise<T>): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Tour sync timed out')), SYNC_TIMEOUT_MS);
  });
  return Promise.race([operation, timeout]).finally(() => clearTimeout(timer));
};

/**
 * Avance de una persona: responde al instante desde el dispositivo y se
 * sincroniza con su cuenta en segundo plano. Si la red falla, los cambios quedan
 * marcados como pendientes y se envían en el siguiente intento.
 */
export function createTourProgressStore(
  uid: string,
  repository: TourProgressRepository = firestoreTourProgressRepository,
  storage: Storage = AsyncStorage
) {
  const storageKey = getTourStorageKey(uid);
  const listeners = new Set<() => void>();
  let state: TourProgressState = {
    progress: emptyTourProgress(),
    isLoaded: false,
    isAccountChecked: false,
    hasPendingChanges: false,
  };
  let revision = 0;
  let lastSyncAt = 0;
  let isDisposed = false;
  let syncTimer: ReturnType<typeof setTimeout> | undefined;
  let activeSync: Promise<void> | null = null;
  let pendingWrite: Promise<void> = Promise.resolve();

  const setState = (next: Partial<TourProgressState>) => {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
  };

  const saveLocally = () => {
    const payload = JSON.stringify({ ...state.progress, hasPendingChanges: state.hasPendingChanges });
    pendingWrite = pendingWrite
      .then(() => storage.setItem(storageKey, payload))
      .catch((error: unknown) => log.warn('No se pudo guardar el avance en el dispositivo.', error));
  };

  const readLocally = async () => {
    try {
      const raw = await storage.getItem(storageKey);
      const stored: unknown = raw ? JSON.parse(raw) : null;
      return {
        progress: parseTourProgress(stored),
        hasPendingChanges: (stored as { hasPendingChanges?: unknown } | null)?.hasPendingChanges === true,
      };
    } catch {
      return { progress: emptyTourProgress(), hasPendingChanges: false };
    }
  };

  const runSync = async () => {
    const syncedRevision = revision;
    const local = state.progress;
    try {
      const remote = state.hasPendingChanges
        ? await withTimeout(repository.merge(uid, (stored) => mergeTourProgress(parseTourProgress(stored), local)))
        : parseTourProgress(await withTimeout(repository.read(uid)));
      lastSyncAt = Date.now();
      setState({
        progress: mergeTourProgress(state.progress, remote),
        isAccountChecked: true,
        // Lo que se vio mientras se guardaba sigue pendiente.
        hasPendingChanges: revision !== syncedRevision,
      });
      saveLocally();
      if (state.hasPendingChanges) scheduleSync();
    } catch (error) {
      log.warn('No se pudo sincronizar el avance del recorrido.', error);
    }
  };

  const sync = (): Promise<void> => {
    clearTimeout(syncTimer);
    syncTimer = undefined;
    activeSync ??= runSync().finally(() => { activeSync = null; });
    return activeSync;
  };

  const scheduleSync = () => {
    clearTimeout(syncTimer);
    if (isDisposed) return;
    syncTimer = setTimeout(() => void sync(), SYNC_DELAY_MS);
  };

  const flush = async (): Promise<void> => {
    if (!state.hasPendingChanges) return;
    await activeSync;
    if (state.hasPendingChanges) await sync();
  };

  return {
    getSnapshot: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    load: async () => {
      isDisposed = false;
      const local = await readLocally();
      setState({ ...local, progress: mergeTourProgress(state.progress, local.progress), isLoaded: true });
      await sync();
    },
    update: (change: (progress: TourProgress) => TourProgress) => {
      const progress = change(state.progress);
      if (progress === state.progress) return;
      revision += 1;
      setState({ progress, hasPendingChanges: true });
      saveLocally();
      scheduleSync();
    },
    /** Envía ya los cambios pendientes: al salir, terminar o ir a segundo plano. */
    flush,
    /** Al recuperar la conexión: envía lo pendiente y consulta la cuenta si aún no respondió. */
    retry: async () => {
      if (!state.isLoaded) return;
      await activeSync;
      if (state.hasPendingChanges || !state.isAccountChecked) await sync();
    },
    /** Reintenta lo pendiente y trae lo que cambió en otros dispositivos. */
    refresh: async () => {
      if (!state.isLoaded) return;
      const isFresh = Date.now() - lastSyncAt < REFRESH_INTERVAL_MS;
      if (state.hasPendingChanges || !isFresh) await sync();
    },
    dispose: () => {
      isDisposed = true;
      clearTimeout(syncTimer);
      void flush();
    },
  };
}

export type TourProgressStore = ReturnType<typeof createTourProgressStore>;
