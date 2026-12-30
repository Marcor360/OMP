import { useMemo, useRef, type ComponentRef } from 'react';
import { ScrollView, type ScrollViewProps } from 'react-native';

import { TourScrollContext, type TourScrollArea, type ViewNode } from '@/src/features/guided-tour/hooks/use-tour-target';

/** Espacio que queda sobre el elemento, para ver también su contexto. */
const TOP_OFFSET = 96;

/** ScrollView que el recorrido puede desplazar hasta un elemento. */
export function TourScrollView(props: ScrollViewProps) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const contentRef = useRef<ViewNode>(null) as React.RefObject<ViewNode>;

  const scrollArea = useMemo<TourScrollArea>(() => ({
    reveal: (node, animated) => {
      if (!contentRef.current) return;
      node.measureLayout(contentRef.current, (_x, y) => {
        scrollRef.current?.scrollTo({ y: Math.max(0, y - TOP_OFFSET), animated });
      });
    },
  }), []);

  return (
    <TourScrollContext value={scrollArea}>
      <ScrollView {...props} ref={scrollRef} innerViewRef={contentRef} />
    </TourScrollContext>
  );
}
