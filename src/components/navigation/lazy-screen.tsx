import { useEffect, useState, type ComponentType } from 'react';
import { Platform } from 'react-native';

import { ErrorState } from '@/src/components/common/ErrorState';
import { LoadingState } from '@/src/components/common/LoadingState';
import { useOptionalI18n } from '@/src/i18n/index';

type LoadStatus = 'loading' | 'ready' | 'failed';

/**
 * Pantalla cuyo código se descarga al abrirla por primera vez.
 * Una vez cargada se muestra de inmediato, sin pasar por el estado de carga.
 */
export function lazyScreen<Props extends object>(
  load: () => Promise<ComponentType<Props>>
): ComponentType<Props> {
  let Screen: ComponentType<Props> | null = null;

  return function LazyScreen(props: Props) {
    const i18n = useOptionalI18n();
    const [status, setStatus] = useState<LoadStatus>(Screen ? 'ready' : 'loading');

    useEffect(() => {
      if (status !== 'loading') return;
      let active = true;

      load()
        .then((component) => {
          Screen = component;
          if (active) setStatus('ready');
        })
        .catch((error: unknown) => {
          console.warn('[lazyScreen] No se pudo cargar la pantalla.', error);
          if (active) setStatus('failed');
        });

      return () => {
        active = false;
      };
    }, [status]);

    if (status === 'ready' && Screen) return <Screen {...props} />;

    if (status === 'failed') {
      // En web, recargar también resuelve los archivos que cambió una publicación nueva.
      const retry = () => (Platform.OS === 'web' ? window.location.reload() : setStatus('loading'));
      return <ErrorState message={i18n?.t('system.screenLoadFailed')} onRetry={retry} />;
    }

    return <LoadingState />;
  };
}
