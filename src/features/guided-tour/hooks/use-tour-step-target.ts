import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { locateTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import type { Rect } from '@/src/features/guided-tour/model/tour-layout';
import type { TourStep } from '@/src/features/guided-tour/model/tour.types';

/** Margen para pantallas que cargan datos con una conexión lenta. */
export const TARGET_TIMEOUT_MS = 10_000;
const SEARCH_INTERVAL_MS = 120;
const FOLLOW_INTERVAL_MS = 250;

export type StepTarget =
  /** Abriendo la pantalla o esperando a que aparezca el elemento. */
  | { status: 'searching' }
  | { status: 'found'; rect: Rect }
  /** Paso sin elemento propio. */
  | { status: 'centered' }
  /** El elemento no apareció: la tarjeta se muestra sin resaltar nada. */
  | { status: 'missing' }
  /** La persona salió de la pantalla del paso. */
  | { status: 'away' };

const SEARCHING: StepTarget = { status: 'searching' };

const isSameTarget = (left: StepTarget, right: StepTarget): boolean =>
  left.status === right.status
  && (left.status !== 'found' || right.status !== 'found'
    || (['x', 'y', 'width', 'height'] as const).every((key) => Math.abs(left.rect[key] - right.rect[key]) < 1));

export const normalizePath = (path: string): string => path.replace(/\/+$/, '') || '/';

type Router = ReturnType<typeof useRouter>;

const TAB_PATHS = new Set([
  '/', '/meetings', '/assignments', '/preaching', '/org-chart', '/users', '/cleaning', '/profile', '/settings',
]);

/** Las pestañas se reutilizan; así el recorrido no apila copias de la misma pantalla. */
export function openRoute(router: Router, route: string, currentPath: string): void {
  if (!TAB_PATHS.has(route)) {
    router.navigate(route as Href);
    return;
  }
  const href = `/(protected)/(tabs)${route === '/' ? '' : route}` as Href;
  if (TAB_PATHS.has(currentPath)) router.navigate(href);
  else router.dismissTo(href);
}

/** Al cerrar el recorrido, vuelve a la pantalla desde la que se abrió. */
export function restoreRoute(router: Router, route: string, currentPath: string): void {
  if (route === currentPath) return;
  // Entre pantallas apiladas, `dismissTo` retrocede a la de origen u ocupa el lugar de la actual.
  if (!TAB_PATHS.has(route) && !TAB_PATHS.has(currentPath)) router.dismissTo(route as Href);
  else openRoute(router, route, currentPath);
}

/** Abre la pantalla del paso y sigue la posición real de su elemento. */
export function useTourStepTarget(step: TourStep, reduceMotion: boolean) {
  const router = useRouter();
  const pathname = normalizePath(usePathname());
  const pathnameRef = useRef(pathname);
  const [attempt, setAttempt] = useState(0);
  const key = `${step.id}:${step.route}:${attempt}`;
  const [result, setResult] = useState<{ key: string; target: StepTarget }>({ key, target: SEARCHING });

  useEffect(() => { pathnameRef.current = pathname; }, [pathname]);

  useEffect(() => {
    if (pathnameRef.current !== step.route) {
      openRoute(router, step.route, pathnameRef.current);
    }

    const startedAt = Date.now();
    let isCancelled = false;
    let hasArrived = false;
    let hasRevealed = false;
    let timer: ReturnType<typeof setTimeout>;

    const findTarget = async (): Promise<StepTarget> => {
      if (pathnameRef.current !== step.route) {
        if (hasArrived) return { status: 'away' };
      } else {
        hasArrived = true;
        if (!step.target) return { status: 'centered' };
        const located = await locateTourTarget(step.target);
        if (located && !isCancelled) {
          if (!hasRevealed) {
            hasRevealed = true;
            located.reveal(!reduceMotion);
          }
          return { status: 'found', rect: located.rect };
        }
      }
      return Date.now() - startedAt > TARGET_TIMEOUT_MS ? { status: 'missing' } : SEARCHING;
    };

    const follow = async () => {
      const target = await findTarget();
      if (isCancelled) return;
      setResult((current) =>
        current.key === key && isSameTarget(current.target, target) ? current : { key, target });
      timer = setTimeout(() => void follow(), target.status === 'searching' ? SEARCH_INTERVAL_MS : FOLLOW_INTERVAL_MS);
    };
    void follow();

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [key, reduceMotion, router, step.route, step.target]);

  return {
    target: result.key === key ? result.target : SEARCHING,
    reopen: () => setAttempt((current) => current + 1),
  };
}
