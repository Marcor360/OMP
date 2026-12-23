const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const { generateServiceWorker } = require('../generate-service-worker');

const ORIGIN = 'https://app.example';

const createDist = (files) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omp-sw-'));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
};

const loadWorker = (dir, { cached = {}, fetch }) => {
  const listeners = {};
  const store = { names: ['omp-app-old', 'otra-cache'], added: [], deleted: [] };
  const context = {
    URL, Promise, setTimeout, fetch,
    self: { location: { origin: ORIGIN }, addEventListener: (type, fn) => { listeners[type] = fn; } },
    caches: {
      open: async () => ({ addAll: async (files) => store.added.push(...files) }),
      keys: async () => store.names,
      delete: async (name) => store.deleted.push(name),
      match: async (request) => cached[typeof request === 'string' ? request : new URL(request.url).pathname],
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(dir, 'sw.js'), 'utf8'), context);
  const dispatch = async (type, event = {}) => {
    let result;
    listeners[type]({ ...event, waitUntil: (p) => { result = p; }, respondWith: (p) => { result = p; } });
    return result && (await result);
  };
  return { store, dispatch };
};

const files = {
  'index.html': 'v1',
  'metadata.json': '{}',
  '.htaccess': '',
  '_expo/static/js/web/entry-1.js': 'a',
  'assets/fonts/Ionicons.1.ttf': 'f',
  'assets/images/large.png': 'p',
};

test('guarda la aplicación y no los archivos auxiliares', async () => {
  const dir = createDist(files);
  generateServiceWorker(dir);
  const { store, dispatch } = loadWorker(dir, {});
  await dispatch('install');
  assert.deepEqual([...store.added].sort(), [
    '/_expo/static/js/web/entry-1.js', '/assets/fonts/Ionicons.1.ttf', '/index.html',
  ]);
});

test('al activarse borra solo sus versiones anteriores', async () => {
  const dir = createDist(files);
  generateServiceWorker(dir);
  const { store, dispatch } = loadWorker(dir, {});
  await dispatch('activate');
  assert.deepEqual(store.deleted, ['omp-app-old']);
});

test('la versión cambia cuando cambia el contenido', () => {
  const version = (content) => {
    const dir = createDist({ ...files, 'index.html': content });
    generateServiceWorker(dir);
    return fs.readFileSync(path.join(dir, 'sw.js'), 'utf8').match(/CACHE_PREFIX \+ '(\w+)'/)[1];
  };
  assert.equal(version('v1'), version('v1'));
  assert.notEqual(version('v1'), version('v2'));
});

test('abre la red primero y la copia guardada sin conexión', async () => {
  const dir = createDist(files);
  generateServiceWorker(dir);
  const request = { method: 'GET', mode: 'navigate', url: `${ORIGIN}/meetings` };
  const online = loadWorker(dir, { cached: { '/index.html': 'guardada' }, fetch: async () => 'red' });
  assert.equal(await online.dispatch('fetch', { request }), 'red');
  const offline = loadWorker(dir, { cached: { '/index.html': 'guardada' }, fetch: async () => { throw new Error('offline'); } });
  assert.equal(await offline.dispatch('fetch', { request }), 'guardada');
});

test('no toca otros dominios ni las escrituras', async () => {
  const dir = createDist(files);
  generateServiceWorker(dir);
  const { dispatch } = loadWorker(dir, { fetch: async () => 'red' });
  for (const request of [
    { method: 'GET', mode: 'cors', url: 'https://firestore.googleapis.com/x' },
    { method: 'POST', mode: 'cors', url: `${ORIGIN}/_expo/x.js` },
  ]) assert.equal(await dispatch('fetch', { request }), undefined);
});
