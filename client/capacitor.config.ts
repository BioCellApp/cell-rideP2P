import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cell.p2p.rideshare',
  appName: 'RideP2P',
  webDir: 'dist',
  ios: {
    contentInset: 'never',
    backgroundColor: '#16171d',
    scrollEnabled: false,
    zoomEnabled: false
  },
  android: {
    loggingBehavior: 'production'
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 3000,
      launchAutoHide: true,
      backgroundColor: '#100f21'
    }
  }
};

export default config;
