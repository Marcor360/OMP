type NavigatorWithConnection = Navigator & { connection?: { saveData?: boolean } };

/** Guarda los archivos de la app en el navegador para abrir más rápido y sin conexión. */
export function registerServiceWorker(): void {
  if (__DEV__ || !('serviceWorker' in navigator)) return;
  // Con el ahorro de datos activado no se descargan pantallas por adelantado.
  if ((navigator as NavigatorWithConnection).connection?.saveData) return;

  const register = () => {
    navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
      console.warn('[service-worker] No se pudo registrar.', error);
    });
  };

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
