import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fmmanager.mobile',
  appName: '绿茵传奇足球经理',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#0b111e'
  },
  server: {
    androidScheme: 'https'
  }
};

export default config;
