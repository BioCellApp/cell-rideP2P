import { registerPlugin } from '@capacitor/core';

export interface GpsPluginPlugin {
  start(): Promise<void>;
  stop(): Promise<void>;
  getAuthorizationStatus(): Promise<{ status: string }>;
}

const GpsPlugin = registerPlugin<GpsPluginPlugin>('GpsPlugin', {
  web: () => ({
    start: async () => { console.warn('GpsPlugin not supported on web.'); },
    stop: async () => {},
  }),
});

export default GpsPlugin;