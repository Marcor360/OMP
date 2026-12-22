const assert = require('node:assert/strict');
const { beforeEach, test } = require('node:test');

process.env.GCLOUD_PROJECT = 'demo-omp';

let profile;
let deletedPaths;
let deleteError;

// Sustituye Firestore antes de cargar el disparador compilado.
const firestorePath = require.resolve('firebase-admin/firestore');
require.cache[firestorePath] = {
  id: firestorePath,
  filename: firestorePath,
  loaded: true,
  exports: {
    getFirestore: () => ({
      collection: (name) => ({
        doc: (uid) => ({
          get: async () => ({ exists: profile !== undefined, data: () => profile }),
          delete: async () => {
            if (deleteError) throw deleteError;
            deletedPaths.push(`${name}/${uid}`);
          },
        }),
      }),
    }),
  },
};

const triggers = require('..');
const { engines } = require('../package.json');

beforeEach(() => {
  profile = { role: 'user' };
  deletedPaths = [];
  deleteError = undefined;
});

test('solo publica disparadores Gen1 y declara Node 22', () => {
  assert.equal(engines.node, '22');
  assert.deepEqual(Object.keys(triggers), ['deleteUserProfileOnAuthDelete']);
  const endpoint = triggers.deleteUserProfileOnAuthDelete.__endpoint;
  assert.equal(endpoint.platform, 'gcfv1');
  assert.deepEqual(endpoint.region, ['us-central1']);
  assert.equal(endpoint.eventTrigger.eventType, 'providers/firebase.auth/eventTypes/user.delete');
});

test('borra el perfil del usuario eliminado', async () => {
  await triggers.deleteUserProfileOnAuthDelete.run({ uid: 'u1' });
  assert.deepEqual(deletedPaths, ['users/u1']);
});

test('conserva el perfil de un usuario protegido del sistema', async () => {
  profile = { isPrimaryAdmin: true };
  await triggers.deleteUserProfileOnAuthDelete.run({ uid: 'u1' });
  assert.deepEqual(deletedPaths, []);
});

test('propaga los errores de Firestore', async () => {
  deleteError = new Error('unavailable');
  await assert.rejects(triggers.deleteUserProfileOnAuthDelete.run({ uid: 'u1' }), deleteError);
});
