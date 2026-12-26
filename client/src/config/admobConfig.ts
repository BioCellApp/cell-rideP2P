// Google AdMob configuration.
//
// Defaults are Google's official test ad unit IDs. Production builds override
// them through Vite environment variables (see doc/technical_architecture.md).

export interface AdMobConfig {
  isTesting: boolean;
  bannerAdId: string;
  interstitialAdId: string;
  interstitialCooldownMs: number;
}

const TEST_IDS = {
  androidBanner: 'ca-app-pub-3940256099942544/6300978111',
  androidInterstitial: 'ca-app-pub-3940256099942544/1033173712',
  iosBanner: 'ca-app-pub-3940256099942544/2934735716',
  iosInterstitial: 'ca-app-pub-3940256099942544/4411468910',
} as const;

function envValue(name: string): string | undefined {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const value = env?.[name];
  return value !== undefined && value !== '' ? value : undefined;
}

export function getAdMobConfig(platform: string): AdMobConfig {
  const isIos = platform === 'ios';
  const cooldownSec = Number(envValue('VITE_ADMOB_INTERSTITIAL_COOLDOWN_SEC') ?? '300');
  return {
    isTesting: envValue('VITE_ADMOB_TESTING') !== 'false',
    bannerAdId:
      envValue(isIos ? 'VITE_ADMOB_IOS_BANNER_ID' : 'VITE_ADMOB_ANDROID_BANNER_ID') ??
      (isIos ? TEST_IDS.iosBanner : TEST_IDS.androidBanner),
    interstitialAdId:
      envValue(isIos ? 'VITE_ADMOB_IOS_INTERSTITIAL_ID' : 'VITE_ADMOB_ANDROID_INTERSTITIAL_ID') ??
      (isIos ? TEST_IDS.iosInterstitial : TEST_IDS.androidInterstitial),
    interstitialCooldownMs: (Number.isFinite(cooldownSec) && cooldownSec >= 0 ? cooldownSec : 300) * 1000,
  };
}
