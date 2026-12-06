const staticConfig = require('./app.json').expo;

// The iOS OAuth client is optional for Android builds. The placeholder scheme
// keeps Expo config valid; iOS sign-in is gated until a real iOS client is set.
const iosUrlScheme = process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME || 'com.googleusercontent.apps.ios-client-not-configured';

module.exports = {
  ...staticConfig,
  plugins: [
    ...staticConfig.plugins.map((plugin) =>
      plugin === '@react-native-google-signin/google-signin'
        ? ['@react-native-google-signin/google-signin', { iosUrlScheme }]
        : plugin,
    ),
    // The Windows SDK CMake 3.22.1 bundles Ninja 1.10, which fails on the
    // generated React Native codegen paths. This machine already has CMake
    // 4.1.2 (Ninja 1.12.1); keep the override host-specific for EAS Linux.
    ...(process.platform === 'win32'
      ? [['expo-build-properties', { android: { cmakeVersion: '4.1.2' } }]]
      : []),
  ],
};
