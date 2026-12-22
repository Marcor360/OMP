import { validateEasFirebaseEnvironment } from '../../app.config';

const env = {
  EXPO_PUBLIC_FIREBASE_API_KEY: 'synthetic',
  EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN: 'staging.example',
  EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'omp-staging-test',
  EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET: 'staging.example',
  EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '123',
  EXPO_PUBLIC_FIREBASE_APP_ID: 'synthetic-app',
  EAS_BUILD_PROFILE: 'preview',
  EAS_BUILD_PLATFORM: 'android',
};
const service = (project: string) => () => JSON.stringify({ project_info: { project_id: project } });
const noFile = () => { throw new Error('missing file'); };

describe('EAS Firebase environment isolation', () => {
  it('preserves ordinary local development and Expo introspection', () => {
    expect(() => validateEasFirebaseEnvironment({}, noFile)).not.toThrow();
    expect(() => validateEasFirebaseEnvironment({ EAS_BUILD_PROFILE: 'development' }, noFile)).not.toThrow();
  });
  it('rejects incomplete preview configuration and the production project in preview', () => {
    expect(() => validateEasFirebaseEnvironment({ EAS_BUILD_PROFILE: 'preview' }, noFile)).toThrow(/Missing Firebase/);
    expect(() => validateEasFirebaseEnvironment({ ...env, EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'ormeprassig-public' }, noFile)).toThrow(/isolated/);
  });
  it('requires real non-emulator staging and checks the Android file against it', () => {
    expect(() => validateEasFirebaseEnvironment(env, noFile)).not.toThrow();
    expect(() => validateEasFirebaseEnvironment({ ...env, EXPO_PUBLIC_USE_FIREBASE_EMULATORS: '1' }, noFile)).toThrow(/emulators/);
    expect(() => validateEasFirebaseEnvironment({ ...env, EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'demo-omp' }, noFile)).toThrow(/real/);
    expect(() => validateEasFirebaseEnvironment({ ...env, GOOGLE_SERVICES_JSON: '/fixture' }, service('other-project'))).toThrow(/different/);
    expect(() => validateEasFirebaseEnvironment({ ...env, GOOGLE_SERVICES_JSON: '/fixture' }, service('omp-staging-test'))).not.toThrow();
  });
  it('requires the Android Firebase file when native App Check is linked', () => {
    const native = { ...env, EXPO_PUBLIC_FIREBASE_APPCHECK_NATIVE: '1' };
    expect(() => validateEasFirebaseEnvironment(native, noFile)).toThrow(/Native App Check requires/);
    expect(() => validateEasFirebaseEnvironment({ ...native, EAS_BUILD_PLATFORM: 'ios' }, noFile)).not.toThrow();
    expect(() => validateEasFirebaseEnvironment({ ...native, GOOGLE_SERVICES_JSON: '/fixture' }, service('omp-staging-test'))).not.toThrow();
  });
  it('protects the production target and requires matching Android credentials', () => {
    const prod = { ...env, EAS_BUILD_PROFILE: 'production' };
    expect(() => validateEasFirebaseEnvironment(prod, noFile)).toThrow(/declared production/);
    const target = { ...prod, EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'ormeprassig-public' };
    expect(() => validateEasFirebaseEnvironment(target, noFile)).toThrow(/GOOGLE_SERVICES_JSON is required/);
    expect(() => validateEasFirebaseEnvironment({ ...target, GOOGLE_SERVICES_JSON: '/fixture' }, noFile)).toThrow(/unreadable/);
    expect(() => validateEasFirebaseEnvironment({ ...target, GOOGLE_SERVICES_JSON: '/fixture' }, service('ormeprassig-public'))).not.toThrow();
    expect(() => validateEasFirebaseEnvironment({ ...target, EAS_BUILD_PLATFORM: 'ios' }, noFile)).not.toThrow();
  });
});
