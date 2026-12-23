const assert = require('node:assert/strict');
const { test } = require('node:test');
const { findBlockedPermissions, parseNodes } = require('../android-smoke.cjs');

test('lee el texto y el centro de cada control', () => {
  const xml = '<hierarchy><node text="" content-desc="Continuar" bounds="[10,20][30,60]" /></hierarchy>';
  assert.deepEqual(parseNodes(xml), [{ texts: ['', 'Continuar', ''], x: 20, y: 40 }]);
});

test('detecta un permiso bloqueado que volvió a entrar', () => {
  const dump = 'requested permissions:\n android.permission.INTERNET\n android.permission.RECORD_AUDIO';
  assert.deepEqual(findBlockedPermissions(dump), ['android.permission.RECORD_AUDIO']);
  assert.deepEqual(findBlockedPermissions('android.permission.INTERNET'), []);
});
