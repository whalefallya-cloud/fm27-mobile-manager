import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fmmanager.mobile',
  appName: '绿茵传奇足球经理',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#0b111e'
  },
  ios: {
    backgroundColor: '#0b111e',
    contentInset: 'never',
    limitsNavigationsToAppBoundDomains: false
  },
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor'
  },
  plugins: {
    CapacitorUpdater: {
      // Self-hosted manual OTA mode (zero third-party cloud dependency, preserves saves & facepack IDB origin)
      autoUpdate: false,
      appReadyTimeout: 15000,
      responseTimeout: 25
    }
  }
};

export default config;
