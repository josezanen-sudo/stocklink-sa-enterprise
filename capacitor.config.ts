import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'za.co.stocklinksa.app',
  appName: 'StockLink SA',
  webDir: 'dist',
  backgroundColor: '#10251d',
  android: {
    allowMixedContent: false
  }
};

export default config;
