const { withAppBuildGradle } = require('expo/config-plugins');

// android/ se regenera en cada prebuild, así que la llave de subida no puede
// vivir ahí. Se lee de ~/.gradle/gradle.properties (fuera del repositorio).
// Sin OMP_UPLOAD_STORE_FILE, release sigue firmando con la llave debug (igual
// que la plantilla). EAS Build sustituye la firma con sus propias credenciales.
const SIGNING_CONFIG = `
        ompUpload {
            if (findProperty('OMP_UPLOAD_STORE_FILE')) {
                storeFile file(findProperty('OMP_UPLOAD_STORE_FILE'))
                storePassword findProperty('OMP_UPLOAD_STORE_PASSWORD')
                keyAlias findProperty('OMP_UPLOAD_KEY_ALIAS')
                keyPassword findProperty('OMP_UPLOAD_KEY_PASSWORD')
            }
        }`;
const DEBUG_SIGNING_END = "keyPassword 'android'\n        }";
const RELEASE_SIGNING = /(release \{[^}]*?)signingConfig signingConfigs\.debug/;
const UPLOAD_SIGNING = "signingConfig findProperty('OMP_UPLOAD_STORE_FILE') ? signingConfigs.ompUpload : signingConfigs.debug";

function addReleaseSigning(gradle) {
  if (gradle.includes('signingConfigs.ompUpload')) return gradle;
  if (!gradle.includes(DEBUG_SIGNING_END) || !RELEASE_SIGNING.test(gradle)) {
    throw new Error('withAndroidReleaseSigning: app/build.gradle no tiene la estructura de firma esperada.');
  }
  return gradle
    .replace(DEBUG_SIGNING_END, DEBUG_SIGNING_END + SIGNING_CONFIG)
    .replace(RELEASE_SIGNING, `$1${UPLOAD_SIGNING}`);
}

module.exports = function withAndroidReleaseSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    mod.modResults.contents = addReleaseSigning(mod.modResults.contents);
    return mod;
  });
};
module.exports.addReleaseSigning = addReleaseSigning;
