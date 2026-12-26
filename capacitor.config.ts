import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'app.tosho.ios',
  appName: 'Tosho',
  webDir: 'out/renderer',
  backgroundColor: '#0f0b16',
  ios: {
    contentInset: 'never',
    allowsLinkPreview: false,
    scrollEnabled: true
  },
  plugins: {
    CapacitorHttp: {
      enabled: true
    }
  }
}

export default config
