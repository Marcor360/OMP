import { Expo } from 'expo-server-sdk';
import { logger } from 'firebase-functions/v2';

const EXPO_ACCESS_TOKEN = 'EXPO_ACCESS_TOKEN';

/**
 * Se lee de `functions/.env.<proyecto>` tanto al desplegar como en ejecución.
 * Es opt-in porque Firebase rechaza el despliegue si una función declara un
 * secreto que todavía no existe en Secret Manager.
 */
const isExpoPushAuthEnabled = (): boolean => process.env.EXPO_PUSH_AUTH_ENABLED?.trim() === 'true';

/** Secretos que debe declarar toda función que llame al servicio push de Expo. */
export const expoPushSecrets = (): string[] => (isExpoPushAuthEnabled() ? [EXPO_ACCESS_TOKEN] : []);

let client: Expo | undefined;

export const getExpoClient = (): Expo => {
  if (client) return client;

  const accessToken = isExpoPushAuthEnabled()
    ? process.env[EXPO_ACCESS_TOKEN]?.trim() || undefined
    : undefined;
  if (isExpoPushAuthEnabled() && !accessToken) {
    logger.error('EXPO_PUSH_AUTH_ENABLED is true but EXPO_ACCESS_TOKEN is empty; sending without credentials');
  }

  client = new Expo({ accessToken });
  return client;
};
