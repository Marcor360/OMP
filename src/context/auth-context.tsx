import AsyncStorage from '@react-native-async-storage/async-storage';
import { onAuthStateChanged, User } from 'firebase/auth';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { auth } from '@/src/config/firebase/firebase';
import { loginWithEmail, loginWithToken, logout } from '@/src/services/auth-service';
import { requestPasskeyToken } from '@/src/services/auth/passkey-service';
import { markLocallyLocked, markLocallyUnlocked } from '@/src/services/security/app-lock-state';
import { clearLocalSessionData } from '@/src/services/session/session-cleanup';
import { AuthContextType } from '@/src/types/auth.types';
import { createLogger } from '@/src/utils/logger';

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const authLogger = createLogger('AuthProvider');

// Toda esta politica de expiracion por inactividad (wall-clock) aplica
// UNICAMENTE a web. En Android/iOS la sesion de Firebase se conserva
// indefinidamente (ver src/context/app-lock-context.tsx para el bloqueo
// local por biometria, que es un concepto distinto: no cierra sesion).
// Tiempo real de inactividad antes de cerrar sesión (única fuente de verdad).
const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000;
// Ventana de aviso previo al cierre por inactividad (vive dentro de INACTIVITY_TIMEOUT_MS).
const INACTIVITY_WARNING_MS = 60 * 1000;
// Clave de persistencia del último momento de actividad (wall clock, ms epoch).
const LAST_ACTIVITY_STORAGE_KEY = 'omp:session:last-activity-at';
// Throttle de escritura a AsyncStorage (no escribir en cada mousemove).
const ACTIVITY_PERSIST_THROTTLE_MS = 30 * 1000;
// Tick de verificación mientras la app está viva en primer plano.
const EXPIRY_CHECK_INTERVAL_MS = 60 * 1000;

// Eventos de actividad del usuario que actualizan la marca (solo web)
const WEB_ACTIVITY_EVENTS = [
  'mousemove',
  'mousedown',
  'keydown',
  'touchstart',
  'scroll',
  'click',
] as const;

// Mantener la lectura del reloj fuera del cuerpo del componente evita que el
// compilador la trate como una operacion impura durante el render. La politica
// de expiracion continua calculandose exclusivamente al manejar eventos/ticks.
const getCurrentTime = (): number => Date.now();

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showInactivityWarning, setShowInactivityWarning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  // Referencia a usuario para poder accederla desde event listeners sin closures stale
  const userRef = useRef<User | null>(null);
  const lastActivityRef = useRef<number>(0);
  const lastPersistedRef = useRef<number>(0);
  const expiryIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const warningTickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Mantener userRef sincronizado con el state
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const clearExpiryInterval = () => {
    if (expiryIntervalRef.current) {
      clearInterval(expiryIntervalRef.current);
      expiryIntervalRef.current = null;
    }
  };

  const clearWarningTick = () => {
    if (warningTickRef.current) {
      clearInterval(warningTickRef.current);
      warningTickRef.current = null;
    }
  };

  const dismissInactivityWarning = () => {
    clearWarningTick();
    setShowInactivityWarning(false);
  };

  // Arranca (si no está corriendo) un tick de 1s que recalcula el tiempo restante
  // a partir de lastActivityRef (misma fuente de verdad que checkExpiry, sin
  // temporizador aislado). El resync con AsyncStorage lo sigue haciendo el tick
  // regular de 60s y los checkExpiry disparados por resume/visibilitychange.
  const beginInactivityWarning = (remainingMs: number) => {
    setShowInactivityWarning(true);
    setSecondsLeft(Math.max(0, Math.ceil(remainingMs / 1000)));

    if (warningTickRef.current) return;

    warningTickRef.current = setInterval(() => {
      const remaining = INACTIVITY_TIMEOUT_MS - (getCurrentTime() - lastActivityRef.current);

      if (remaining <= 0) {
        clearWarningTick();
        void checkExpiry('warning-tick');
        return;
      }

      setSecondsLeft(Math.ceil(remaining / 1000));
    }, 1000);
  };

  const persistLastActivity = async (at: number, force = false) => {
    if (!force && at - lastPersistedRef.current < ACTIVITY_PERSIST_THROTTLE_MS) return;
    lastPersistedRef.current = at;
    try {
      await AsyncStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(at));
    } catch (error) {
      authLogger.warn('No se pudo persistir last-activity', error);
    }
  };

  const touchActivity = (force = false) => {
    if (Platform.OS !== 'web') return;
    if (!userRef.current) return;
    const now = getCurrentTime();
    lastActivityRef.current = now;
    void persistLastActivity(now, force);
  };

  const readPersistedLastActivity = async (): Promise<number | null> => {
    try {
      const raw = await AsyncStorage.getItem(LAST_ACTIVITY_STORAGE_KEY);
      const parsed = raw ? Number(raw) : NaN;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    } catch {
      return null;
    }
  };

  const clearPersistedLastActivity = async () => {
    try {
      await AsyncStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
    } catch {
      // noop
    }
  };

  const forceLogoutByInactivity = async () => {
    if (Platform.OS !== 'web') return;
    authLogger.info('Sesión cerrada por inactividad (wall-clock)');
    clearExpiryInterval();
    clearWarningTick();
    setShowInactivityWarning(false);
    await clearPersistedLastActivity();
    await clearLocalSessionData();
    await logout();
  };

  // Verifica expiración leyendo la mayor marca conocida (memoria vs storage).
  // Leer storage cubre multi-pestaña en web: actividad en la pestaña A cuenta para la B.
  const checkExpiry = async (source: string): Promise<boolean> => {
    if (Platform.OS !== 'web') return false;
    if (!userRef.current) return false;
    const persisted = await readPersistedLastActivity();
    const last = Math.max(lastActivityRef.current, persisted ?? 0);
    if (last === 0) {
      touchActivity(true);
      return false;
    }
    const elapsed = getCurrentTime() - last;
    const remaining = INACTIVITY_TIMEOUT_MS - elapsed;

    if (remaining <= 0) {
      authLogger.info(`Inactividad detectada (${source}): ${Math.round(elapsed / 1000)}s`);
      await forceLogoutByInactivity();
      return true;
    }

    if (remaining <= INACTIVITY_WARNING_MS) {
      beginInactivityWarning(remaining);
    } else {
      dismissInactivityWarning();
    }

    return false;
  };

  // Escuchar cambios en el estado de autenticación
  // The listener is mounted once; its helpers only use stable constants and refs.
  useEffect(() => {
    authLogger.debug('Iniciando onAuthStateChanged listener');

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      authLogger.debug('onAuthStateChanged fired', firebaseUser?.uid ?? 'null');

      userRef.current = firebaseUser;
      setAuthError(null);

      if (firebaseUser) {
        authLogger.info('Usuario autenticado', firebaseUser.uid);
        if (Platform.OS === 'web') {
          const expired = await checkExpiry('auth-restore');
          if (expired) return;
          touchActivity(true);
          dismissInactivityWarning();
          clearExpiryInterval();
          expiryIntervalRef.current = setInterval(() => {
            void checkExpiry('tick');
          }, EXPIRY_CHECK_INTERVAL_MS);
        }
      } else {
        authLogger.info('Sin sesion activa');
        clearExpiryInterval();
        dismissInactivityWarning();
        lastActivityRef.current = 0;
        lastPersistedRef.current = 0;
        void clearPersistedLastActivity();
        void clearLocalSessionData();
      }

      setUser(firebaseUser);
      setLoading(false);
    });

    return () => {
      authLogger.debug('Limpiando onAuthStateChanged listener');
      clearExpiryInterval();
      clearWarningTick();
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Web: persistir actividad y comprobar el tiempo real transcurrido al volver a la pestaña.
  // Event handlers read the current user through userRef, so they stay mounted once.
  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const handleActivity = () => {
      touchActivity();
    };

    WEB_ACTIVITY_EVENTS.forEach((event) => {
      window.addEventListener(event, handleActivity, { passive: true });
    });

    // Al volver, comprobar expiración antes de registrar actividad.
    const handleVisibilityChange = () => {
      if (!document.hidden && userRef.current) {
        void checkExpiry('web-visible').then((expired) => {
          if (!expired) {
            touchActivity();
            dismissInactivityWarning();
          }
        });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      WEB_ACTIVITY_EVENTS.forEach((event) => {
        window.removeEventListener(event, handleActivity);
      });
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Solo se monta una vez; usa userRef para evitar closures stale

  // Registrar actividad manualmente desde pantallas (util solo en web; touchActivity
  // es un no-op en movil, ver mas arriba).
  const onUserActivity = () => {
    touchActivity();
  };

  // "Seguir conectado": renueva la actividad y oculta el aviso de inactividad.
  const extendSession = () => {
    touchActivity(true);
    dismissInactivityWarning();
  };

  const login = async (email: string, password: string) => {
    await clearLocalSessionData();
    await loginWithEmail({ email, password });
    touchActivity(true);
    // Un login interactivo (el usuario ya escribio su contrasena) satisface la
    // verificacion local: no hace falta pedir biometria de inmediato despues.
    if (Platform.OS !== 'web') markLocallyUnlocked();
  };

  const loginWithPasskey = async () => {
    const token = await requestPasskeyToken();
    await clearLocalSessionData();
    await loginWithToken(token);
    touchActivity(true);
  };

  const handleLogout = async () => {
    clearExpiryInterval();
    clearWarningTick();
    setShowInactivityWarning(false);
    void clearPersistedLastActivity();
    if (Platform.OS !== 'web') markLocallyLocked();
    await clearLocalSessionData();
    await logout();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        login,
        loginWithPasskey,
        logout: handleLogout,
        onUserActivity,
        showInactivityWarning,
        secondsLeft,
        extendSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth debe usarse dentro de un AuthProvider');
  }
  return context;
}
