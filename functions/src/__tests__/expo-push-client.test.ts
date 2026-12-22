type ClientModule = typeof import('../modules/notifications/expo-push-client.js');

const loadModule = (env: Record<string, string>) => {
  jest.resetModules();
  Object.assign(process.env, env);
  const expoConstructor = jest.fn();
  const logError = jest.fn();
  jest.doMock('expo-server-sdk', () => ({ Expo: expoConstructor }));
  jest.doMock('firebase-functions/v2', () => ({ logger: { error: logError } }));
  const module = jest.requireActual<ClientModule>('../modules/notifications/expo-push-client.js');
  return { ...module, expoConstructor, logError };
};

describe('expo push client', () => {
  beforeEach(() => {
    delete process.env.EXPO_PUSH_AUTH_ENABLED;
    delete process.env.EXPO_ACCESS_TOKEN;
  });
  afterAll(() => {
    delete process.env.EXPO_PUSH_AUTH_ENABLED;
    delete process.env.EXPO_ACCESS_TOKEN;
  });

  it('declares no secret and sends without credentials by default', () => {
    const { expoPushSecrets, getExpoClient, expoConstructor } = loadModule({ EXPO_ACCESS_TOKEN: 'ignored' });
    expect(expoPushSecrets()).toEqual([]);
    getExpoClient();
    expect(expoConstructor).toHaveBeenCalledWith({ accessToken: undefined });
  });

  it('declares the secret and authenticates once enabled, reusing the client', () => {
    const { expoPushSecrets, getExpoClient, expoConstructor, logError } = loadModule({
      EXPO_PUSH_AUTH_ENABLED: 'true', EXPO_ACCESS_TOKEN: ' synthetic-token\n',
    });
    expect(expoPushSecrets()).toEqual(['EXPO_ACCESS_TOKEN']);
    expect(getExpoClient()).toBe(getExpoClient());
    expect(expoConstructor).toHaveBeenCalledTimes(1);
    expect(expoConstructor).toHaveBeenCalledWith({ accessToken: 'synthetic-token' });
    expect(logError).not.toHaveBeenCalled();
  });

  it('reports an enabled configuration without a token', () => {
    const { getExpoClient, expoConstructor, logError } = loadModule({ EXPO_PUSH_AUTH_ENABLED: 'true' });
    getExpoClient();
    expect(expoConstructor).toHaveBeenCalledWith({ accessToken: undefined });
    expect(logError).toHaveBeenCalledTimes(1);
  });
});
