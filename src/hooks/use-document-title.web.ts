import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

const APP_NAME = 'OMP Suite';

/**
 * Titula la pestaña con la pantalla visible. Depende del foco porque las
 * pantallas anteriores siguen montadas y deben recuperar su título al volver.
 */
export function useDocumentTitle(title: string): void {
  useFocusEffect(
    useCallback(() => {
      document.title = title ? `${title} · ${APP_NAME}` : APP_NAME;
    }, [title])
  );
}
