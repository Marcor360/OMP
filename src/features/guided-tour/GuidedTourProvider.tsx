import { usePathname, useRouter } from 'expo-router';
import {
  createContext, use, useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode,
} from 'react';
import { AppState, Platform } from 'react-native';

import { useToast } from '@/src/context/toast-context';
import { useUser } from '@/src/context/user-context';
import { normalizePath, restoreRoute } from '@/src/features/guided-tour/hooks/use-tour-step-target';
import {
  answerInvitation, completeStep, getPendingSteps, getResumeStepId, getStepsToRun, resetTours, shouldInvite, skipTour, visitStep,
} from '@/src/features/guided-tour/model/tour-progress';
import { resolveAvailableTours } from '@/src/features/guided-tour/model/tour-resolver';
import type {
  Tour, TourInvitation, TourPlatform, TourProgress, TourStep,
} from '@/src/features/guided-tour/model/tour.types';
import { createTourProgressStore } from '@/src/features/guided-tour/services/tour-progress-store';
import { TOUR_REGISTRY } from '@/src/features/guided-tour/tours';
import { useI18n } from '@/src/i18n';
import type { AppUser } from '@/src/types/user';

export const INTRO_TOUR_ID = 'intro';
const HOME_PATH = '/';

type RunningTour = { tourId: string; stepIds: string[]; stepId: string; originPath: string };
/** `unseen`: pasos cuyo elemento no estaba en pantalla y siguen pendientes. */
type FinishedTour = { tour: Tour; unseen: number };
export type ActiveTour = { tour: Tour; steps: TourStep[]; step: TourStep; index: number };

type GuidedTourValue = {
  tours: Tour[];
  progress: TourProgress;
  isLoaded: boolean;
  hasPendingChanges: boolean;
  isInviting: boolean;
  active: ActiveTour | null;
  /** Recorrido recién terminado, mientras se muestra la despedida. */
  finished: FinishedTour | null;
  start: (tourId: string, options?: { fromBeginning?: boolean }) => void;
  /** Avanza; el paso solo cuenta como visto si su elemento se mostró. */
  next: (wasShown: boolean) => void;
  previous: () => void;
  /** Cierra y conserva el punto donde se quedó. */
  exit: () => void;
  /** Cierra y deja constancia de que no quiso verlo. */
  skip: () => void;
  closeFinished: () => void;
  answerInvite: (answer: TourInvitation['answer']) => void;
  reset: (tourId?: string) => void;
  refresh: () => void;
};

const GuidedTourContext = createContext<GuidedTourValue | null>(null);

export function useGuidedTour(): GuidedTourValue {
  const value = use(GuidedTourContext);
  if (!value) throw new Error('useGuidedTour debe usarse dentro de GuidedTourProvider');
  return value;
}

/** Cambiar de cuenta o de congregación cierra el recorrido en curso. */
export function GuidedTourProvider({ children, registry = TOUR_REGISTRY }: {
  children: ReactNode;
  registry?: readonly Tour[];
}) {
  const { appUser, uid, congregationId, isSessionValid } = useUser();
  if (!isSessionValid || !appUser || !uid) return null;

  return (
    <TourSession key={`${uid}:${congregationId}`} uid={uid} user={appUser} registry={registry}>
      {children}
    </TourSession>
  );
}

function TourSession({ uid, user, registry, children }: {
  uid: string;
  user: AppUser;
  registry: readonly Tour[];
  children: ReactNode;
}) {
  const { t } = useI18n();
  const { showToast } = useToast();
  const router = useRouter();
  const pathname = normalizePath(usePathname());
  const [store] = useState(() => createTourProgressStore(uid));
  const { progress, isLoaded, isAccountChecked, hasPendingChanges } =
    useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const [running, setRunning] = useState<RunningTour | null>(null);
  const [finishedTourId, setFinishedTourId] = useState<string | null>(null);
  const [loadedAt] = useState(() => Date.now());

  const tours = useMemo(
    () => resolveAvailableTours(registry, { user, platform: Platform.OS as TourPlatform }),
    [registry, user]
  );

  useEffect(() => {
    void store.load();
    const handleVisibility = () => {
      void (document.visibilityState === 'hidden' ? store.flush() : store.retry());
    };
    const handleOnline = () => void store.retry();
    const subscription = AppState.addEventListener('change', (next) => {
      void (next === 'active' ? store.retry() : store.flush());
    });
    if (Platform.OS === 'web') {
      document.addEventListener('visibilitychange', handleVisibility);
      window.addEventListener('online', handleOnline);
    }
    return () => {
      subscription.remove();
      if (Platform.OS === 'web') {
        document.removeEventListener('visibilitychange', handleVisibility);
        window.removeEventListener('online', handleOnline);
      }
      store.dispose();
    };
  }, [store]);

  const active = useMemo(() => getActiveTour(running, tours), [running, tours]);

  // Un cambio de permisos puede dejar sin pasos el recorrido abierto.
  useEffect(() => {
    if (!running || active) return;
    setRunning(null);
    showToast(t('tour.permissionsChanged'), 'info');
    void store.flush();
  }, [active, running, showToast, store, t]);

  const goTo = useCallback((tour: Tour, stepIds: string[], stepId: string, originPath: string) => {
    store.update((current) => visitStep(current, tour, stepId, tours, Date.now()));
    setRunning({ tourId: tour.id, stepIds, stepId, originPath });
  }, [store, tours]);

  const start = useCallback<GuidedTourValue['start']>((tourId, { fromBeginning = false } = {}) => {
    const tour = tours.find(({ id }) => id === tourId);
    if (!tour) return;
    const current = store.getSnapshot().progress;
    const stepIds = getStepsToRun(current, tour).map(({ id }) => id);
    setFinishedTourId(null);
    goTo(tour, stepIds, fromBeginning ? stepIds[0] : getResumeStepId(current, tour), pathname);
  }, [goTo, pathname, store, tours]);

  const close = useCallback(() => {
    if (running) restoreRoute(router, running.originPath, pathname);
    setRunning(null);
    void store.flush();
  }, [pathname, router, running, store]);

  const next = useCallback((wasShown: boolean) => {
    if (!active || !running) return;
    const { tour, steps, step, index } = active;
    if (wasShown) store.update((current) => completeStep(current, tour, step.id, tours, Date.now()));
    if (index + 1 < steps.length) {
      goTo(tour, running.stepIds, steps[index + 1].id, running.originPath);
      return;
    }
    setFinishedTourId(tour.id);
    close();
  }, [active, close, goTo, running, store, tours]);

  const previous = useCallback(() => {
    if (!active || !running || active.index === 0) return;
    goTo(active.tour, running.stepIds, active.steps[active.index - 1].id, running.originPath);
  }, [active, goTo, running]);

  const skip = useCallback(() => {
    if (!active) return;
    store.update((current) => skipTour(current, active.tour, tours, Date.now()));
    close();
  }, [active, close, store, tours]);

  const answerInvite = useCallback<GuidedTourValue['answerInvite']>((answer) => {
    store.update((current) => answerInvitation(current, answer, tours, Date.now()));
    if (answer === 'accepted') start(INTRO_TOUR_ID);
    else void store.flush();
  }, [start, store, tours]);

  const reset = useCallback<GuidedTourValue['reset']>((tourId) => {
    const selected = tourId ? tours.filter(({ id }) => id === tourId) : tours;
    store.update((current) => resetTours(current, selected, Date.now()));
    void store.flush();
  }, [store, tours]);

  const closeFinished = useCallback(() => setFinishedTourId(null), []);
  const refresh = useCallback(() => void store.refresh(), [store]);

  const isInviting = isLoaded
    && isAccountChecked
    && !active
    && pathname === HOME_PATH
    && tours.some(({ id }) => id === INTRO_TOUR_ID)
    && shouldInvite(progress, loadedAt);

  const finished = useMemo<FinishedTour | null>(() => {
    const tour = tours.find(({ id }) => id === finishedTourId);
    return tour ? { tour, unseen: getPendingSteps(progress, tour).length } : null;
  }, [finishedTourId, progress, tours]);

  const value = useMemo<GuidedTourValue>(() => ({
    tours, progress, isLoaded, hasPendingChanges, isInviting, active,
    finished,
    start, next, previous, exit: close, skip, closeFinished, answerInvite, reset, refresh,
  }), [
    active, answerInvite, close, closeFinished, finished, hasPendingChanges, isInviting, isLoaded,
    next, previous, progress, refresh, reset, skip, start, tours,
  ]);

  return <GuidedTourContext value={value}>{children}</GuidedTourContext>;
}

/** Si el paso actual dejó de estar permitido, continúa en el siguiente que sí lo esté. */
function getActiveTour(running: RunningTour | null, tours: readonly Tour[]): ActiveTour | null {
  const tour = running && tours.find(({ id }) => id === running.tourId);
  if (!tour) return null;
  const allowed = new Map(tour.steps.map((step) => [step.id, step]));
  const steps = running.stepIds.flatMap((id) => allowed.get(id) ?? []);
  const remaining = running.stepIds.slice(running.stepIds.indexOf(running.stepId));
  const step = remaining.map((id) => allowed.get(id)).find(Boolean) ?? steps.at(-1);
  return step ? { tour, steps, step, index: steps.indexOf(step) } : null;
}
