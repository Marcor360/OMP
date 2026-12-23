/**
 * Consume el deep link de un push tocado (app en frio o en caliente) y navega
 * al destino de `data.url`, siempre a traves de getSafeNotificationHref.
 *
 * No navega hasta que haya sesion, el perfil termine de cargar y la app este
 * desbloqueada: un arranque en frio que empuje una ruta protegida antes de
 * montar (protected)/_layout rebota al login y pierde el destino, y mostrar
 * contenido detras de la pantalla biometrica filtraria datos privados. Por eso
 * el destino pendiente se guarda en una ref y se consume cuando
 * isAuthenticated && !loadingProfile && !isAppLocked. En la practica este hook
 * solo se monta dentro de ProtectedContent, que el layout protegido ya deja de
 * renderizar mientras isAppLocked es true, pero el chequeo se repite aqui como
 * defensa en profundidad ante una carrera con el AppState al re-bloquear.
 *
 * El sistema conserva la ultima respuesta y este hook se vuelve a montar tras
 * cada desbloqueo, asi que se borra al navegar: si no, el mismo aviso se
 * reabriria cada vez. Si el bloqueo gana antes de navegar, sigue disponible.
 */
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useRouter } from 'expo-router';

import { useAppLock } from '@/src/context/app-lock-context';
import { useUser } from '@/src/context/user-context';
import { loadExpoNotifications } from '@/src/services/notifications/expo-notifications-module';
import { getSafeNotificationHref } from '@/src/utils/navigation/redirect';
import { canUseRemotePushNotifications } from '@/src/utils/runtime';

type NotificationResponse = import('expo-notifications').NotificationResponse;

const DEFAULT_ROUTE = '/(protected)/(tabs)/';

export function useNotificationDeepLink(): void {
  const router = useRouter();
  const { congregationId, isSessionValid, loadingProfile } = useUser();
  const { isAppLocked } = useAppLock();

  const pendingHrefRef = useRef<string | null>(null);
  const clearLastResponseRef = useRef<(() => void) | null>(null);
  const processedIdsRef = useRef<Set<string>>(new Set());
  const authStateRef = useRef({ isSessionValid, loadingProfile, congregationId, isAppLocked });

  // El listener de notificaciones se registra una sola vez; mantener el estado
  // actual en una ref evita cierres obsoletos sin mutar refs durante el render.
  useEffect(() => {
    authStateRef.current = { isSessionValid, loadingProfile, congregationId, isAppLocked };
  }, [congregationId, isAppLocked, isSessionValid, loadingProfile]);

  const consumePendingHref = useCallback((): void => {
    const { isSessionValid: authed, loadingProfile: loading, isAppLocked: locked } = authStateRef.current;
    if (!pendingHrefRef.current || !authed || loading || locked) return;
    // El bloqueo por inactividad se decide al volver a primer plano.
    if (AppState.currentState === 'background' || AppState.currentState === 'inactive') return;

    const href = pendingHrefRef.current;
    pendingHrefRef.current = null;
    clearLastResponseRef.current?.();
    router.push(href as never);
  }, [router]);

  useEffect(() => {
    consumePendingHref();
  }, [isSessionValid, loadingProfile, isAppLocked, consumePendingHref]);

  useEffect(() => {
    if (!canUseRemotePushNotifications) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const subscription = AppState.addEventListener('change', (state) => {
      clearTimeout(timer);
      // Espera a que AppLockProvider procese el mismo evento; si bloquea, desmonta este hook.
      if (state === 'active') timer = setTimeout(consumePendingHref, 0);
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [consumePendingHref]);

  useEffect(() => {
    if (!canUseRemotePushNotifications) return;

    let cancelled = false;
    let subscription: { remove: () => void } | null = null;

    const handleResponse = (response: NotificationResponse): void => {
      const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;
      const notificationId =
        typeof data.notificationId === 'string' && data.notificationId.trim().length > 0
          ? data.notificationId
          : response.notification.request.identifier;

      if (processedIdsRef.current.has(notificationId)) return;
      processedIdsRef.current.add(notificationId);

      const dataCongregationId = typeof data.congregationId === 'string' ? data.congregationId : null;
      const activeCongregationId = authStateRef.current.congregationId;
      // Un usuario que cambio de congregacion no debe aterrizar en datos de otra.
      const mismatchesCongregation =
        dataCongregationId !== null &&
        activeCongregationId !== null &&
        dataCongregationId !== activeCongregationId;

      pendingHrefRef.current = mismatchesCongregation
        ? DEFAULT_ROUTE
        : getSafeNotificationHref(data.url);

      consumePendingHref();
    };

    void (async () => {
      const Notifications = await loadExpoNotifications();
      if (!Notifications || cancelled) return;

      clearLastResponseRef.current = Notifications.clearLastNotificationResponse;
      subscription = Notifications.addNotificationResponseReceivedListener(handleResponse);

      const lastResponse = Notifications.getLastNotificationResponse();
      if (lastResponse) handleResponse(lastResponse);
    })();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- suscripcion unica; el estado reactivo se lee via authStateRef.
  }, []);
}
