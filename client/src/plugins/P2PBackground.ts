import { registerPlugin } from '@capacitor/core';

export interface P2PBackgroundPlugin {
  /** Persist the Phase 1 background mode and start/stop P2PService to match. */
  setDriverMode(options: { enabled: boolean }): Promise<void>;
  isDriverMode(): Promise<{ value: boolean }>;
  /** Persistent device identifier used for Relay session device binding. */
  getDeviceId(): Promise<{ value: string }>;
  /** Finish the activity stack (hardware-back exit confirmation). */
  exitApp(): Promise<void>;
}

const P2PBackground = registerPlugin<P2PBackgroundPlugin>('P2PBackground', {
  web: () => ({
    setDriverMode: async () => {
      console.warn('P2PBackground not supported on web.');
    },
    isDriverMode: async () => ({ value: false }),
    // Web fallback: no device identity is generated here. Only a value
    // injected by the E2E test harness (window.deviceId) is returned.
    getDeviceId: async () => ({
      value: (typeof window !== 'undefined' && (window as any).deviceId) || '',
    }),
    exitApp: async () => {
      console.warn('P2PBackground.exitApp not supported on web.');
    },
  }),
});

export { P2PBackground };