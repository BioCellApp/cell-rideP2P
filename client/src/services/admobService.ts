// AdMob integration service.
//
// The SCXML kernel decides *when* ads may appear and sends a single
// Ride.Internal.AdControl event; this service owns the native SDK calls, the
// screen allow-list policy, the interstitial cooldown and all fail-open
// fallbacks. On web (Playwright E2E) no native SDK is called: the same policy
// state is maintained on window.__admobState and the banner height can be
// mocked through ?admobMockBannerHeight=<px> or window.__admobMockBannerHeight.

import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  BannerAdPosition,
  BannerAdPluginEvents,
  BannerAdSize,
} from '@capacitor-community/admob';
import { getAdMobConfig } from '../config/admobConfig';

export interface AdControlPayload {
  screen?: string;
  action?: string;
  placement?: string;
}

export interface AdMobHistoryEntry {
  screen: string;
  action: string;
  placement: string;
  bannerVisible: boolean;
  interstitialShown: boolean;
  reason: string;
  at: number;
}

export interface AdMobState {
  initialized: boolean;
  currentScreen: string;
  bannerVisible: boolean;
  bannerHeight: number;
  interstitialCount: number;
  lastPlacement: string;
  lastInterstitialAt: number;
  history: AdMobHistoryEntry[];
}

// Fail-closed allow-list: only these screens may show the bottom banner.
const BANNER_ALLOWED_SCREENS = new Set([
  'LoginScreen',
  'RideRequest',
  'DriverOrders',
  'DriverWaiting',
  'OrderHistory',
  'PassengerSettings',
  'DriverSettings',
  'VehicleManagement',
  'PeersRating',
  'MutualAid',
  'About',
  'GuestExpired',
  'TripTracking',
]);

// Screens that must never show an interstitial, even if a placement trigger
// somehow arrives while they are current. TripTracking is intentionally not
// listed here: no SCXML trigger fires an interstitial mid-trip, and the
// trip_finished trigger legitimately fires while leaving TripTracking.
const INTERSTITIAL_FORBIDDEN_SCREENS = new Set([
  'RideRadar',
  'DriverOffers',
  'OrderConfirmed',
  'PickupChangeConfirm',
  'QrVerification',
  'SafetyAlert',
  'UserRegistration',
  'VehicleRegistration',
  'ModelDownload',
  'UserBanned',
]);

const INTERSTITIAL_PLACEMENTS = new Set(['trip_finished', 'guest_expired']);

const state: AdMobState = {
  initialized: false,
  currentScreen: '',
  bannerVisible: false,
  bannerHeight: 0,
  interstitialCount: 0,
  lastPlacement: '',
  lastInterstitialAt: 0,
  history: [],
};

const win = window as unknown as Record<string, unknown>;
win.__admobState = state;
win.__admobService = { handleAdControl, initAdMob, getState };

export function getState(): AdMobState {
  return state;
}

function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

// Native banner lifecycle: hideBanner() only hides (the banner object stays
// alive), so a created-but-hidden banner is resumed instead of re-shown.
// ShowUI fires on every layout render, so calls are skipped while showing.
let bannerCreated = false;
let bannerShowing = false;
// Whether an interstitial is preloaded and ready to show immediately.
let interstitialReady = false;

function applyBannerHeight(height: number): void {
  const safe = Number.isFinite(height) && height > 0 ? height : 0;
  state.bannerHeight = safe;
  // On iOS (contentInset: 'never'), BOTTOM_CENTER banners sit above
  // safeAreaLayoutGuide.bottom, so the occupied height from screen bottom
  // includes safe-area-inset-bottom. Keep '0px' when hidden.
  const cssValue = safe > 0 ? `calc(${safe}px + env(safe-area-inset-bottom, 0px))` : '0px';
  document.documentElement.style.setProperty('--ad-banner-height', cssValue);
}

function mockBannerHeight(): number | null {
  const runtime = (window as unknown as { __admobMockBannerHeight?: unknown }).__admobMockBannerHeight;
  if (typeof runtime === 'number' && Number.isFinite(runtime) && runtime >= 0) return runtime;
  const fromUrl = new URLSearchParams(window.location.search).get('admobMockBannerHeight');
  if (fromUrl !== null) {
    const parsed = Number(fromUrl);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return null;
}

function record(entry: Omit<AdMobHistoryEntry, 'at'>): void {
  state.history.push({ ...entry, at: Date.now() });
  if (state.history.length > 100) state.history.splice(0, state.history.length - 100);
}

async function prepareInterstitialBestEffort(): Promise<boolean> {
  try {
    const config = getAdMobConfig(Capacitor.getPlatform());
    await AdMob.prepareInterstitial({ adId: config.interstitialAdId, isTesting: config.isTesting });
    interstitialReady = true;
    return true;
  } catch (e) {
    interstitialReady = false;
    console.warn('AdMob interstitial preload failed', e);
    return false;
  }
}

export async function initAdMob(
  enqueueNativePermission?: (task: () => Promise<void>) => Promise<void>,
): Promise<void> {
  if (state.initialized) return;
  state.initialized = true;
  if (!isNative()) return;
  const task = async () => {
    try {
      // iOS App Tracking Transparency, then the UMP consent flow. Both are
      // best-effort: any failure must never block app startup or ads entirely.
      try {
        await AdMob.requestTrackingAuthorization();
      } catch (e) {
        console.warn('AdMob ATT request failed', e);
      }
      try {
        const consent = await AdMob.requestConsentInfo({});
        if (consent.isConsentFormAvailable) {
          await AdMob.showConsentForm();
        }
      } catch (e) {
        console.warn('AdMob consent flow failed', e);
      }
      const config = getAdMobConfig(Capacitor.getPlatform());
      await AdMob.initialize({ initializeForTesting: config.isTesting });
      AdMob.addListener(BannerAdPluginEvents.SizeChanged, (info) => {
        applyBannerHeight(state.bannerVisible ? info.height : 0);
      }).catch((e) => console.warn('AdMob SizeChanged listener failed', e));
      AdMob.addListener(BannerAdPluginEvents.FailedToLoad, (info) => {
        console.warn('AdMob banner failed to load', info);
        bannerCreated = false;
        bannerShowing = false;
        applyBannerHeight(0);
      }).catch((e) => console.warn('AdMob FailedToLoad listener failed', e));
      await prepareInterstitialBestEffort();
    } catch (e) {
      console.warn('AdMob initialization failed', e);
      applyBannerHeight(0);
    }
  };
  try {
    if (enqueueNativePermission) {
      await enqueueNativePermission(task);
    } else {
      await task();
    }
  } catch (e) {
    console.warn('AdMob init task failed', e);
  }
}

export async function handleAdControl(payload: AdControlPayload): Promise<void> {
  const screen = payload?.screen ?? '';
  const action = payload?.action ?? '';
  const placement = payload?.placement ?? '';
  try {
    if (action === 'screen') {
      state.currentScreen = screen;
      const allowed = BANNER_ALLOWED_SCREENS.has(screen);
      state.bannerVisible = allowed;
      record({ screen, action, placement, bannerVisible: allowed, interstitialShown: false, reason: allowed ? 'banner_allowed' : 'banner_not_allowed' });
      if (!allowed) {
        applyBannerHeight(0);
        // hideBanner() does not destroy the banner: keep bannerCreated so the
        // next allowed screen can resume instead of re-creating it.
        bannerShowing = false;
        if (isNative()) {
          await AdMob.hideBanner().catch((e) => console.warn('AdMob hideBanner failed', e));
        }
        return;
      }
      const mock = mockBannerHeight();
      if (mock !== null) {
        applyBannerHeight(mock);
      } else if (!isNative()) {
        applyBannerHeight(0);
      }
      if (!isNative()) {
        bannerCreated = true;
        bannerShowing = true;
        return;
      }
      if (bannerShowing) {
        return;
      }
      if (bannerCreated) {
        try {
          await AdMob.resumeBanner();
          bannerShowing = true;
          const size = await AdMob.getBannerSize().catch(() => null);
          if (size && size.height > 0) applyBannerHeight(size.height);
          return;
        } catch (e) {
          console.warn('AdMob resumeBanner failed, falling back to showBanner', e);
          bannerCreated = false;
          bannerShowing = false;
        }
      }
      {
        const config = getAdMobConfig(Capacitor.getPlatform());
        try {
          await AdMob.showBanner({
            adId: config.bannerAdId,
            adSize: BannerAdSize.BANNER,
            position: BannerAdPosition.BOTTOM_CENTER,
            isTesting: config.isTesting,
          });
          const size = await AdMob.getBannerSize().catch(() => null);
          if (size && size.height > 0) applyBannerHeight(size.height);
          bannerCreated = true;
          bannerShowing = true;
        } catch (e) {
          console.warn('AdMob showBanner failed', e);
          bannerCreated = false;
          bannerShowing = false;
          applyBannerHeight(0);
        }
      }
      return;
    }

    if (action === 'interstitial') {
      const config = getAdMobConfig(Capacitor.getPlatform());
      const now = Date.now();
      if (!INTERSTITIAL_PLACEMENTS.has(placement)) {
        record({ screen, action, placement, bannerVisible: state.bannerVisible, interstitialShown: false, reason: 'placement_not_allowed' });
        return;
      }
      if (INTERSTITIAL_FORBIDDEN_SCREENS.has(screen)) {
        record({ screen, action, placement, bannerVisible: state.bannerVisible, interstitialShown: false, reason: 'screen_forbidden' });
        return;
      }
      if (state.lastInterstitialAt > 0 && now - state.lastInterstitialAt < config.interstitialCooldownMs) {
        record({ screen, action, placement, bannerVisible: state.bannerVisible, interstitialShown: false, reason: 'cooldown' });
        return;
      }
      if (!isNative()) {
        state.lastInterstitialAt = now;
        state.lastPlacement = placement;
        state.interstitialCount += 1;
        record({ screen, action, placement, bannerVisible: state.bannerVisible, interstitialShown: true, reason: 'mock_shown' });
        return;
      }
      if (!interstitialReady) {
        // Not preloaded yet: never block on a synchronous load here. Kick off
        // a background preload for the next trigger and record not_ready
        // without starting the cooldown.
        record({ screen, action, placement, bannerVisible: state.bannerVisible, interstitialShown: false, reason: 'not_ready' });
        void prepareInterstitialBestEffort();
        return;
      }
      try {
        await AdMob.showInterstitial();
        interstitialReady = false;
        // Cooldown starts only after a successful show, so a load/show
        // failure above never locks out the next 300 seconds.
        state.lastInterstitialAt = now;
        state.lastPlacement = placement;
        state.interstitialCount += 1;
        record({ screen, action, placement, bannerVisible: state.bannerVisible, interstitialShown: true, reason: 'shown' });
        void prepareInterstitialBestEffort();
      } catch (e) {
        interstitialReady = false;
        console.warn('AdMob interstitial failed', e);
        record({ screen, action, placement, bannerVisible: state.bannerVisible, interstitialShown: false, reason: 'show_failed' });
      }
      return;
    }

    // Unknown action: fail closed (no banner change, no interstitial).
    record({ screen, action, placement, bannerVisible: state.bannerVisible, interstitialShown: false, reason: 'unknown_action' });
  } catch (e) {
    // Fail-open: ad failures must never affect the ride-hailing flows.
    console.warn('AdControl handling failed', e);
    if (action === 'screen') applyBannerHeight(0);
  }
}
