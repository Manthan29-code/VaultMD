const fs = require('fs');
const path = require('path');
const { withAppBuildGradle, withDangerousMod } = require('@expo/config-plugins');

const ABI_SPLITS_BLOCK = `    splits {
        abi {
            reset()
            enable true
            universalApk false
            include "arm64-v8a"
        }
    }`;

const PROGUARD_MARKER = '# VaultMD APK Size Optimization';
const PROGUARD_RULES = `
${PROGUARD_MARKER}
-keep class com.facebook.hermes.unicode.** { *; }
-keep class com.facebook.jni.** { *; }
-keep class com.facebook.react.bridge.** { *; }
-keepclassmembers class * {
    @com.facebook.react.bridge.ReactMethod *;
}
`;

function withAbiSplits(config) {
  return withAppBuildGradle(config, (modConfig) => {
    const contents = modConfig.modResults.contents;
    if (contents.includes('include "arm64-v8a"') || contents.includes("include 'arm64-v8a'")) {
      return modConfig;
    }

    if (contents.includes('android {')) {
      modConfig.modResults.contents = contents.replace(
        'android {',
        `android {\n${ABI_SPLITS_BLOCK}`
      );
    }

    return modConfig;
  });
}

function withCustomProguardRules(config) {
  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const proguardPath = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'proguard-rules.pro'
      );

      let existing = '';
      if (fs.existsSync(proguardPath)) {
        existing = fs.readFileSync(proguardPath, 'utf8');
      }

      if (!existing.includes(PROGUARD_MARKER)) {
        fs.writeFileSync(proguardPath, `${existing.trimEnd()}\n${PROGUARD_RULES}`, 'utf8');
      }

      return modConfig;
    },
  ]);
}

module.exports = function withAndroidSplits(config) {
  return withCustomProguardRules(withAbiSplits(config));
};
