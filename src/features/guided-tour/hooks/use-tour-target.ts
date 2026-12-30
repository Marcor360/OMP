import { createContext, use, useCallback, useMemo, useRef, type ComponentRef } from 'react';
import { Platform, type View } from 'react-native';

import type { Rect } from '@/src/features/guided-tour/model/tour-layout';
import type { TourTargetId } from '@/src/features/guided-tour/model/tour-target-ids';

const MEASURE_TIMEOUT_MS = 300;

export type ViewNode = ComponentRef<typeof View>;

/** Desplaza el contenedor hasta dejar visible el elemento (solo Android e iOS). */
export type TourScrollArea = { reveal: (node: ViewNode, animated: boolean) => void };
export const TourScrollContext = createContext<TourScrollArea | null>(null);

type TargetEntry = { node: ViewNode; scrollArea: TourScrollArea | null };
export type LocatedTarget = { rect: Rect; reveal: (animated: boolean) => void };

// Las pantallas del Stack siguen montadas: puede haber varios elementos con el
// mismo identificador y se usa el más reciente que esté visible.
const targets = new Map<TourTargetId, TargetEntry[]>();

/**
 * Marca un elemento real como destino del recorrido:
 * `<TouchableOpacity {...useTourTarget('users.create')} />`.
 */
export function useTourTarget(id: TourTargetId | undefined) {
  const scrollArea = use(TourScrollContext);
  const registered = useRef<TargetEntry | null>(null);

  const ref = useCallback((node: ViewNode | null) => {
    if (!id) return;
    const others = (targets.get(id) ?? []).filter((entry) => entry !== registered.current);
    registered.current = node ? { node, scrollArea } : null;
    targets.set(id, registered.current ? [...others, registered.current] : others);
  }, [id, scrollArea]);

  return useMemo(
    () => (id ? { ref, testID: `tour:${id}`, collapsable: false } : {}),
    [id, ref]
  );
}

const measure = (node: ViewNode): Promise<Rect | null> =>
  new Promise((resolve) => {
    // Un nodo desmontado puede no responder nunca.
    const timer = setTimeout(() => resolve(null), MEASURE_TIMEOUT_MS);
    node.measureInWindow((x, y, width, height) => {
      clearTimeout(timer);
      resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
    });
  });

const revealOnWeb = (node: ViewNode, animated: boolean): void => {
  const element = node as unknown as HTMLElement;
  const isTall = element.offsetHeight > window.innerHeight / 2;
  element.scrollIntoView({
    behavior: animated ? 'smooth' : 'auto',
    block: isTall ? 'start' : 'center',
    inline: 'nearest',
  });
};

export async function locateTourTarget(id: TourTargetId): Promise<LocatedTarget | null> {
  for (const { node, scrollArea } of [...(targets.get(id) ?? [])].reverse()) {
    const rect = await measure(node);
    if (rect) {
      return {
        rect,
        reveal: (animated) => Platform.OS === 'web'
          ? revealOnWeb(node, animated)
          : scrollArea?.reveal(node, animated),
      };
    }
  }
  return null;
}

export const measureInWindow = measure;
