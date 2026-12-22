const { withAppBuildGradle } = require('expo/config-plugins');

// La plantilla de React Native usa `proguard-android.txt`, que incluye
// `-dontoptimize`: R8 reduce y ofusca, pero no optimiza el DEX.
// `proguard-android-optimize.txt` habilita la optimización (default en AGP 9).
const DEFAULT_RULES = 'getDefaultProguardFile("proguard-android.txt")';
const OPTIMIZED_RULES = 'getDefaultProguardFile("proguard-android-optimize.txt")';

module.exports = function withAndroidR8Optimization(config) {
  return withAppBuildGradle(config, (mod) => {
    const gradle = mod.modResults.contents;
    if (gradle.includes(OPTIMIZED_RULES)) return mod;
    if (!gradle.includes(DEFAULT_RULES)) {
      throw new Error('withAndroidR8Optimization: no se encontró proguard-android.txt en app/build.gradle.');
    }
    mod.modResults.contents = gradle.replace(DEFAULT_RULES, OPTIMIZED_RULES);
    return mod;
  });
};
