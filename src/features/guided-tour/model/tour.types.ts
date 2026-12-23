import type Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

import type { TourTargetId } from '@/src/features/guided-tour/model/tour-target-ids';
import type { es } from '@/src/i18n/locales/es';
import type { AppUser } from '@/src/types/user';

export type TourPlatform = 'web' | 'android' | 'ios';
export type TourAudience = 'general' | 'management';

/** Contexto con el que se decide qué recorridos puede ver la persona. */
export type TourAccess = { user: AppUser; platform: TourPlatform };

export type TourTextKey = keyof (typeof es)['tour']['tours'];
export type TourStepTextKey = keyof (typeof es)['tour']['steps'];

export type TourStep = {
  /** Estable: se guarda en el avance. No renombrar ni reutilizar. */
  id: string;
  /** Subirla obliga a ver de nuevo solo este paso. Por defecto, 1. */
  version?: number;
  text: TourStepTextKey;
  /** Ruta pública de la pantalla, sin grupos de Expo Router. */
  route: string;
  /** Sin destino, la tarjeta aparece centrada sobre la pantalla. */
  target?: TourTargetId;
  isAvailable?: (access: TourAccess) => boolean;
};

export type Tour = {
  /** Estable: se guarda en el avance. No renombrar ni reutilizar. */
  id: string;
  /** Subirla obliga a ver de nuevo todo el recorrido. */
  version: number;
  text: TourTextKey;
  icon: ComponentProps<typeof Ionicons>['name'];
  audience: TourAudience;
  /** Sin valor, disponible en todas las plataformas. */
  platforms?: readonly TourPlatform[];
  isAvailable: (access: TourAccess) => boolean;
  steps: readonly TourStep[];
};

export type TourInvitation = {
  answer: 'accepted' | 'later' | 'never';
  at: number;
  /** Veces que se respondió "Ahora no". */
  count: number;
};

export type TourRecord = {
  /** Aumenta al reiniciar; entre dispositivos gana el número mayor. */
  run: number;
  version: number;
  /** Paso visto → versión del paso que se vio. */
  seen: Record<string, number>;
  lastStep: string | null;
  startedAt: number | null;
  completedAt: number | null;
  skippedAt: number | null;
  updatedAt: number;
};

export type TourProgress = {
  invitation: TourInvitation | null;
  /** Recorridos ya conocidos; los disponibles que falten aquí son nuevos. */
  known: string[] | null;
  tours: Record<string, TourRecord>;
};

export type TourStatus = 'new' | 'pending' | 'in_progress' | 'skipped' | 'updated' | 'completed';
