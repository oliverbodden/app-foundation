import type { ConfigContext, ExpoConfig } from "expo/config";

// app.json holds the settings; this only adds a base path when the web build is
// hosted under a sub-path (apps/web serves it at /app; see apps/web/scripts/build-phone-app.mjs).
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});
