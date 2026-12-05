const { withAndroidManifest, withAppBuildGradle, withGradleProperties } = require('@expo/config-plugins');

/**
 * Expo config plugin that keeps Android security hardening and low-RAM Gradle flags
 * intact across `expo prebuild --clean`:
 * 1. Sets android:allowBackup="false" so unencrypted local SQLite data is not backed up via ADB/cloud.
 * 2. Configures release keystore signing from Gradle properties/env vars instead of hardcoding debug signing.
 * 3. Disables unused Fresco GIF decoding and enables PNG crunching in release builds.
 */
function withAndroidHardening(config) {
  config = withAndroidManifest(config, (mod) => {
    const application = mod.modResults?.manifest?.application?.[0];
    if (application && application.$) {
      application.$['android:allowBackup'] = 'false';
    }
    return mod;
  });

  config = withGradleProperties(config, (mod) => {
    const overrides = {
      'expo.gif.enabled': 'false',
      'android.enablePngCrunchInReleaseBuilds': 'true',
    };
    const items = mod.modResults;
    for (const [key, value] of Object.entries(overrides)) {
      const existing = items.find((item) => item.type === 'property' && item.key === key);
      if (existing) {
        existing.value = value;
      } else {
        items.push({ type: 'property', key, value });
      }
    }
    return mod;
  });

  config = withAppBuildGradle(config, (mod) => {
    let contents = mod.modResults.contents;

    const releaseSigningBlock = `    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
        release {
            def storePath = (findProperty('RELEASE_STORE_FILE') ?: System.getenv('RELEASE_STORE_FILE') ?: '').toString().trim()
            if (storePath && file(storePath).exists()) {
                storeFile file(storePath)
                storePassword(findProperty('RELEASE_STORE_PASSWORD') ?: System.getenv('RELEASE_STORE_PASSWORD'))
                keyAlias(findProperty('RELEASE_KEY_ALIAS') ?: System.getenv('RELEASE_KEY_ALIAS'))
                keyPassword(findProperty('RELEASE_KEY_PASSWORD') ?: System.getenv('RELEASE_KEY_PASSWORD'))
            }
        }
    }`;

    contents = contents.replace(
      /    signingConfigs \{[\s\S]*?\n    \}/,
      releaseSigningBlock
    );

    contents = contents.replace(
      /        release \{\s*(?:\/\/[^\n]*\n\s*)*signingConfig signingConfigs\.debug/,
      `        release {
            def releaseStorePath = (findProperty('RELEASE_STORE_FILE') ?: System.getenv('RELEASE_STORE_FILE') ?: '').toString().trim()
            def hasReleaseKeystore = releaseStorePath.length() > 0 && file(releaseStorePath).exists()
            def allowDebugSigning = (findProperty('ALLOW_DEBUG_SIGNING') ?: System.getenv('ALLOW_DEBUG_SIGNING') ?: 'false').toString().toBoolean()
            if (hasReleaseKeystore) {
                signingConfig signingConfigs.release
            } else if (allowDebugSigning) {
                signingConfig signingConfigs.debug
            }`
    );

    mod.modResults.contents = contents;
    return mod;
  });

  return config;
}

module.exports = withAndroidHardening;
