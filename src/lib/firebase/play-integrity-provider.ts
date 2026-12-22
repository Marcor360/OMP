import type { CustomProvider } from 'firebase/app-check';

/** Play Integrity solo existe en Android; Metro usa ahí el archivo `.android.ts`. */
export const createPlayIntegrityProvider = (): CustomProvider => {
  throw new Error('Play Integrity is only available on Android');
};
