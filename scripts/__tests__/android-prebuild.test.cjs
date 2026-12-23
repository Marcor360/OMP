const assert = require('node:assert/strict');
const { mkdirSync, mkdtempSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { findSigningMaterial } = require('../android-prebuild.cjs');
const { addReleaseSigning } = require('../../plugins/withAndroidReleaseSigning.js');

function androidDir(files) {
  const dir = join(mkdtempSync(join(tmpdir(), 'omp-android-')), 'android');
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  return dir;
}

test('permite regenerar cuando android/ no existe', () => {
  assert.deepEqual(findSigningMaterial(join(tmpdir(), 'omp-no-existe', 'android')), []);
});

test('ignora la llave debug de la plantilla', () => {
  const dir = androidDir({ 'app/debug.keystore': 'x', 'gradle.properties': 'hermesEnabled=true' });
  assert.deepEqual(findSigningMaterial(dir), []);
});

test('detecta una llave de subida dentro de android/', () => {
  const dir = androidDir({ 'app/upload.jks': 'x', 'app/release.keystore': 'x' });
  assert.equal(findSigningMaterial(dir).length, 2);
});

test('detecta datos de firma en gradle.properties', () => {
  const dir = androidDir({ 'gradle.properties': 'MYAPP_UPLOAD_STORE_FILE=upload.jks' });
  assert.equal(findSigningMaterial(dir).length, 1);
});

test('no revisa salidas de compilación', () => {
  const dir = androidDir({ 'app/build/tmp/cache.jks': 'x' });
  assert.deepEqual(findSigningMaterial(dir), []);
});

const TEMPLATE_GRADLE = `    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution!
            signingConfig signingConfigs.debug
            minifyEnabled enableMinifyInReleaseBuilds
        }
    }`;

test('release firma con la llave de subida solo si está configurada', () => {
  const gradle = addReleaseSigning(TEMPLATE_GRADLE);
  assert.match(gradle, /ompUpload \{/);
  assert.match(gradle, /release \{[^}]*signingConfigs\.ompUpload : signingConfigs\.debug/);
  assert.match(gradle, /debug \{\n {12}signingConfig signingConfigs\.debug\n/);
  assert.equal(addReleaseSigning(gradle), gradle);
});
