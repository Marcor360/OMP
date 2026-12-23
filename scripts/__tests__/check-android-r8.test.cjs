const assert = require('node:assert/strict');
const { test } = require('node:test');
const { findR8Problems } = require('../check-android-r8.cjs');

const READY_PROPERTIES = [
  'android.enableMinifyInReleaseBuilds=true',
  'android.enableShrinkResourcesInReleaseBuilds=true',
].join('\n');
const READY_GRADLE = 'proguardFiles getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro"';
const STALE_GRADLE = 'proguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"';

test('acepta una carpeta android/ generada con R8', () => {
  assert.deepEqual(findR8Problems(READY_PROPERTIES, READY_GRADLE), []);
});

test('detecta una carpeta android/ generada antes de activar R8', () => {
  assert.equal(findR8Problems('hermesEnabled=true', STALE_GRADLE).length, 3);
});

test('rechaza minify desactivado explícitamente', () => {
  const properties = READY_PROPERTIES.replace('enableMinifyInReleaseBuilds=true', 'enableMinifyInReleaseBuilds=false');
  assert.deepEqual(findR8Problems(properties, READY_GRADLE), [
    'Falta android.enableMinifyInReleaseBuilds=true en android/gradle.properties',
  ]);
});

test('acepta saltos de línea de Windows', () => {
  assert.deepEqual(findR8Problems(READY_PROPERTIES.replace('\n', '\r\n'), READY_GRADLE), []);
});
