import { createNativeTokenSource, readTokenExpiration } from '@/src/lib/firebase/native-app-check-token';

const jwt = (claims: object) =>
  `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`;

describe('native App Check token source', () => {
  afterEach(() => jest.useRealTimers());

  it('reads the expiration from base64url payloads of any length', () => {
    for (const sub of ['a', 'ab', 'abc', '1:1:android:ñ?>']) {
      expect(readTokenExpiration(jwt({ sub, exp: 1_800_000_000 }))).toBe(1_800_000_000_000);
    }
  });

  it('rejects tokens without a usable expiration', () => {
    expect(() => readTokenExpiration('opaque')).toThrow(/not a JWT/);
    expect(() => readTokenExpiration(jwt({ sub: 'x' }))).toThrow(/no expiration/);
  });

  it('serves the native cache first and forces renewal when it repeats', async () => {
    const first = jwt({ exp: 100 });
    const renewed = jwt({ exp: 200 });
    const fetchToken = jest.fn(async (force: boolean) => ({ token: force ? renewed : first }));
    const getToken = createNativeTokenSource(fetchToken);

    await expect(getToken()).resolves.toEqual({ token: first, expireTimeMillis: 100_000 });
    expect(fetchToken.mock.calls).toEqual([[false]]);
    await expect(getToken()).resolves.toEqual({ token: renewed, expireTimeMillis: 200_000 });
    expect(fetchToken.mock.calls).toEqual([[false], [false], [true]]);
  });

  it('propagates a failed renewal so the SDK backs off', async () => {
    const fetchToken = jest.fn(async (force: boolean) => {
      if (force) throw new Error('quota');
      return { token: jwt({ exp: 100 }) };
    });
    const getToken = createNativeTokenSource(fetchToken);
    await getToken();
    await expect(getToken()).rejects.toThrow('quota');
  });

  it('gives up when the attestation never answers', async () => {
    jest.useFakeTimers();
    const result = expect(createNativeTokenSource(() => new Promise(() => undefined))()).rejects.toThrow(/timed out/);
    await jest.advanceTimersByTimeAsync(10_000);
    await result;
  });
});
