import { resolveAppCheckSetup } from '@/src/lib/firebase/app-check-config';

describe('resolveAppCheckSetup', () => {
  it.each(['web', 'android', 'ios'])('stays disabled on %s without configuration', (platform) => {
    expect(resolveAppCheckSetup(platform, {})).toEqual({ kind: 'disabled' });
    expect(resolveAppCheckSetup(platform, {
      recaptchaEnterpriseSiteKey: ' ', recaptchaV3SiteKey: '', nativeEnabled: '0',
    })).toEqual({ kind: 'disabled' });
  });

  it('prefers reCAPTCHA Enterprise and keeps supporting v3 on web', () => {
    expect(resolveAppCheckSetup('web', { recaptchaEnterpriseSiteKey: 'ent', recaptchaV3SiteKey: 'v3' }))
      .toEqual({ kind: 'recaptcha-enterprise', siteKey: 'ent' });
    expect(resolveAppCheckSetup('web', { recaptchaV3SiteKey: 'v3' }))
      .toEqual({ kind: 'recaptcha-v3', siteKey: 'v3' });
  });

  it('attests Android only and never applies web keys to native', () => {
    expect(resolveAppCheckSetup('android', { nativeEnabled: '1' })).toEqual({ kind: 'play-integrity' });
    expect(resolveAppCheckSetup('ios', { nativeEnabled: '1' })).toEqual({ kind: 'disabled' });
    expect(resolveAppCheckSetup('web', { nativeEnabled: '1' })).toEqual({ kind: 'disabled' });
    expect(resolveAppCheckSetup('android', { recaptchaV3SiteKey: 'v3' })).toEqual({ kind: 'disabled' });
  });
});
