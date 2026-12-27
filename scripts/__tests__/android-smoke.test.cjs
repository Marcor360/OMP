const assert = require('node:assert/strict');
const { test } = require('node:test');
const { findBlockedPermissions, parseNodes } = require('../android-smoke.cjs');

test('distingue un campo de su rótulo y calcula su centro', () => {
  const xml = '<hierarchy><node text="Correo" class="android.widget.TextView" bounds="[0,0][10,10]" />'
    + '<node text="" content-desc="Correo" class="android.widget.EditText" bounds="[10,20][30,60]" /></hierarchy>';
  assert.deepEqual(parseNodes(xml), [
    { isInput: false, texts: ['Correo', '', ''], x: 5, y: 5 },
    { isInput: true, texts: ['', 'Correo', ''], x: 20, y: 40 },
  ]);
});

test('detecta un permiso bloqueado que volvió a entrar', () => {
  const dump = 'requested permissions:\n android.permission.INTERNET\n android.permission.RECORD_AUDIO';
  assert.deepEqual(findBlockedPermissions(dump), ['android.permission.RECORD_AUDIO']);
  assert.deepEqual(findBlockedPermissions('android.permission.INTERNET'), []);
});
