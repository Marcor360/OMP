import { readFileSync } from 'fs';
import { resolve } from 'path';

import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

const projectId = 'demo-omp';
const rules = readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8');

jest.setTimeout(30_000);

type SeedUser = {
  uid: string;
  role: 'admin' | 'supervisor' | 'user';
  congregationId: string;
  isActive?: boolean;
  permissions?: Record<string, unknown>;
  servicePosition?: string;
  serviceDepartment?: string;
  serviceAssignments?: Record<string, unknown>[];
};

const userDoc = ({
  uid,
  role,
  congregationId,
  isActive = true,
  permissions,
  servicePosition,
  serviceDepartment,
  serviceAssignments,
}: SeedUser) => ({
  ...{
    uid,
    email: `${uid}@example.com`,
    firstName: uid,
    lastName: 'User',
    role,
    isActive,
    congregationId,
    servicePosition: servicePosition ?? '',
    serviceDepartment: serviceDepartment ?? '',
    serviceAssignments: serviceAssignments ?? [],
    protectedFromDeletion: false,
    isSystemUser: false,
    isPrimaryAdmin: false,
    isRootAdmin: false,
    systemProtected: false,
  },
  ...(permissions ? { permissions } : {}),
  ...(servicePosition ? { servicePosition } : {}),
  ...(serviceDepartment ? { serviceDepartment } : {}),
});

const authedDb = (uid: string) => testEnv.authenticatedContext(uid).firestore();

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: {
      rules,
      host: '127.0.0.1',
      port: 9085,
    },
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await Promise.all([
      setDoc(doc(db, 'congregations/c1'), {
        name: 'Congregation 1',
        isActive: true,
        active: true,
        enabled: true,
        disabled: false,
        deactivated: false,
        accessDisabled: false,
        status: 'active',
      }),
      setDoc(doc(db, 'congregations/c2'), {
        name: 'Congregation 2',
        isActive: true,
        active: true,
        enabled: true,
        disabled: false,
        deactivated: false,
        accessDisabled: false,
        status: 'active',
      }),
      setDoc(doc(db, 'congregations/suspended'), {
        name: 'Suspended',
        isActive: false,
        status: 'suspended',
        updatedAt: Timestamp.now(),
      }),
      setDoc(doc(db, 'users/admin'), userDoc({ uid: 'admin', role: 'admin', congregationId: 'c1' })),
      setDoc(doc(db, 'users/supervisor'), userDoc({ uid: 'supervisor', role: 'supervisor', congregationId: 'c1' })),
      setDoc(doc(db, 'users/orgSupervisor'), userDoc({
        uid: 'orgSupervisor',
        role: 'supervisor',
        congregationId: 'c1',
        permissions: { organigrama: { manage: true } },
      })),
      setDoc(doc(db, 'users/coordinator'), userDoc({
        uid: 'coordinator',
        role: 'admin',
        congregationId: 'c1',
        servicePosition: 'coordinador',
        serviceAssignments: [{ position: 'coordinador', label: 'Coordinador' }],
      })),
      setDoc(doc(db, 'users/secretary'), userDoc({
        uid: 'secretary',
        role: 'admin',
        congregationId: 'c1',
        servicePosition: 'secretario',
        serviceAssignments: [{ position: 'secretario', label: 'Secretario' }],
      })),
      setDoc(doc(db, 'users/member'), userDoc({ uid: 'member', role: 'user', congregationId: 'c1' })),
      setDoc(doc(db, 'users/manager'), userDoc({
        uid: 'manager',
        role: 'user',
        congregationId: 'c1',
        permissions: { usuarios: { view: true } },
      })),
      setDoc(doc(db, 'users/inactive'), userDoc({
        uid: 'inactive',
        role: 'user',
        congregationId: 'c1',
        isActive: false,
      })),
      setDoc(doc(db, 'users/other'), userDoc({ uid: 'other', role: 'user', congregationId: 'c2' })),
      setDoc(doc(db, 'users/suspendedAdmin'), userDoc({
        uid: 'suspendedAdmin',
        role: 'admin',
        congregationId: 'suspended',
      })),
      setDoc(doc(db, 'users/suspendedMember'), userDoc({
        uid: 'suspendedMember',
        role: 'user',
        congregationId: 'suspended',
      })),
      setDoc(doc(db, 'users/root'), userDoc({uid: 'root', role: 'admin', congregationId: 'c1'})),
      setDoc(doc(db, 'superAdmins/root'), {isActive: true}),
    ]);
  });
});

describe('users rules', () => {
  it('allows an active user to read their own profile', async () => {
    await assertSucceeds(getDoc(doc(authedDb('member'), 'users/member')));
  });

  it('blocks a normal user from reading another profile in the same congregation', async () => {
    await assertFails(getDoc(doc(authedDb('member'), 'users/supervisor')));
  });

  const congregationUsers = (uid: string) =>
    getDocs(query(collection(authedDb(uid), 'users'), where('congregationId', '==', 'c1')));

  it('allows an admin to read same-congregation users', async () => {
    await assertSucceeds(getDoc(doc(authedDb('admin'), 'users/member')));
    await assertSucceeds(congregationUsers('admin'));
  });

  it('limits a supervisor without usuarios.view to their own profile', async () => {
    await assertSucceeds(getDoc(doc(authedDb('supervisor'), 'users/supervisor')));
    await assertFails(getDoc(doc(authedDb('supervisor'), 'users/member')));
    await assertFails(congregationUsers('supervisor'));
  });

  it('does not open full profiles to a supervisor who only manages a module', async () => {
    await testEnv.withSecurityRulesDisabled((context) =>
      setDoc(doc(context.firestore(), 'users/cleaningSupervisor'), userDoc({
        uid: 'cleaningSupervisor',
        role: 'supervisor',
        congregationId: 'c1',
        permissions: { limpieza: { manage: true } },
      }))
    );
    await assertFails(getDoc(doc(authedDb('cleaningSupervisor'), 'users/member')));
    await assertFails(congregationUsers('cleaningSupervisor'));
  });

  it('keeps full profiles for a supervisor with an explicit usuarios.view grant', async () => {
    await testEnv.withSecurityRulesDisabled((context) =>
      setDoc(doc(context.firestore(), 'users/usersSupervisor'), userDoc({
        uid: 'usersSupervisor',
        role: 'supervisor',
        congregationId: 'c1',
        permissions: { usuarios: { view: true } },
      }))
    );
    await assertSucceeds(getDoc(doc(authedDb('usersSupervisor'), 'users/member')));
    await assertSucceeds(congregationUsers('usersSupervisor'));
  });

  // Esta rama se evalua al final: con varias lecturas del perfil agotaba las 1000 expresiones.
  it('keeps full profiles for a supervisor who manages departments, only in their congregation', async () => {
    await testEnv.withSecurityRulesDisabled((context) =>
      setDoc(doc(context.firestore(), 'users/departmentsSupervisor'), userDoc({
        uid: 'departmentsSupervisor',
        role: 'supervisor',
        congregationId: 'c1',
        permissions: { departments: { manage: true } },
      }))
    );
    await assertSucceeds(getDoc(doc(authedDb('departmentsSupervisor'), 'users/member')));
    await assertSucceeds(congregationUsers('departmentsSupervisor'));
    await assertFails(getDoc(doc(authedDb('departmentsSupervisor'), 'users/other')));
  });

  it('blocks same-role reads across congregations', async () => {
    await assertFails(getDoc(doc(authedDb('admin'), 'users/other')));
  });

  it('blocks inactive users from reading another profile', async () => {
    await assertFails(getDoc(doc(authedDb('inactive'), 'users/member')));
  });

  it('blocks congregation data access when the congregation is suspended', async () => {
    await assertFails(getDoc(doc(authedDb('suspendedAdmin'), 'users/suspendedMember')));
  });
});

describe('push token rules', () => {
  it('blocks clients from writing legacy notificationTokens on the profile', async () => {
    const ownProfile = doc(authedDb('member'), 'users/member');

    await assertFails(setDoc(ownProfile, {
      uid: 'member',
      notificationTokens: ['ExponentPushToken[legacy]'],
      pushTokenUpdatedAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    }, { merge: true }));
    await assertFails(updateDoc(ownProfile, { notificationTokens: ['ExponentPushToken[legacy]'] }));
  });

  it('keeps managed registrations and installation metadata under server control', async () => {
    const path = 'users/member/pushTokens/managed';
    const data = {
      token: 'ExpoPushToken[synthetic]', userId: 'member', congregationId: 'c1',
      platform: 'android', deviceName: null, isActive: true, updatedAt: Timestamp.now(),
    };
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, path), { ...data, serverManaged: true, locale: 'en' });
      await setDoc(doc(db, 'pushInstallations/synthetic'), { uid: 'member' });
    });
    const db = authedDb('member');
    await assertSucceeds(getDoc(doc(db, path)));
    await assertFails(setDoc(doc(db, path), data));
    await assertFails(deleteDoc(doc(db, path)));
    await assertFails(setDoc(doc(db, 'users/member/pushTokens/forged'), { ...data, serverManaged: true }));
    await assertFails(getDoc(doc(db, 'pushInstallations/synthetic')));
    await assertFails(setDoc(doc(db, 'pushInstallationRevocations/synthetic'), { revoked: true }));
  });

  it('keeps passkeys and WebAuthn challenges server-only, even for their owner', async () => {
    const paths = ['users/member/passkeys/device', 'webauthnChallenges/challenge'];
    for (const path of paths) {
      for (const uid of ['member', 'admin']) {
        await assertFails(getDoc(doc(authedDb(uid), path)));
        await assertFails(setDoc(doc(authedDb(uid), path), { publicKey: 'forged', uid }));
        await assertFails(deleteDoc(doc(authedDb(uid), path)));
      }
    }
  });

  it('allows only the authenticated user to write their push token document', async () => {
    const ownTokenRef = doc(authedDb('member'), 'users/member/pushTokens/token-1');
    const otherTokenRef = doc(authedDb('admin'), 'users/member/pushTokens/token-2');

    await assertSucceeds(setDoc(ownTokenRef, {
      token: 'ExponentPushToken[test]',
      userId: 'member',
      congregationId: 'c1',
      platform: 'android',
      deviceName: 'Pixel',
      isActive: true,
      updatedAt: Timestamp.now(),
    }));

    await assertFails(setDoc(otherTokenRef, {
      token: 'ExponentPushToken[test]',
      userId: 'member',
      congregationId: 'c1',
      platform: 'android',
      deviceName: 'Pixel',
      isActive: true,
      updatedAt: Timestamp.now(),
    }));
  });
});

const departmentDoc = (createdBy: string) => ({
  congregationId: 'c1',
  name: 'Limpieza',
  order: 10,
  isActive: true,
  allowMultipleManagers: false,
  allowMultipleAssistants: true,
  createdAt: Timestamp.now(),
  updatedAt: Timestamp.now(),
  createdBy,
  updatedBy: createdBy,
});

describe('org chart department rules', () => {
  it('blocks supervisor legacy organigrama.manage from creating departments', async () => {
    await assertFails(
      setDoc(
        doc(authedDb('orgSupervisor'), 'congregations/c1/departments/limpieza'),
        departmentDoc('orgSupervisor')
      )
    );
  });

  it('blocks common admins without coordinator/secretary assignment from creating departments', async () => {
    await assertFails(
      setDoc(
        doc(authedDb('admin'), 'congregations/c1/departments/limpieza'),
        departmentDoc('admin')
      )
    );
  });

  it('allows coordinator and secretary to create departments', async () => {
    await assertSucceeds(
      setDoc(
        doc(authedDb('coordinator'), 'congregations/c1/departments/coordinador-test'),
        departmentDoc('coordinator')
      )
    );
    await assertSucceeds(
      setDoc(
        doc(authedDb('secretary'), 'congregations/c1/departments/secretario-test'),
        departmentDoc('secretary')
      )
    );
  });

  it('blocks direct organization service assignment writes even for coordinator', async () => {
    await assertFails(
      updateDoc(doc(authedDb('coordinator'), 'users/member'), {
        serviceAssignments: [
          { position: 'encargado', department: 'limpieza', label: 'Encargado de Limpieza' },
        ],
        servicePosition: 'encargado',
        serviceDepartment: 'limpieza',
        department: 'Encargado de Limpieza',
        updatedAt: Timestamp.now(),
      })
    );
  });

  it('blocks supervisor legacy organigrama.manage from syncing organization service assignments', async () => {
    await assertFails(
      updateDoc(doc(authedDb('orgSupervisor'), 'users/member'), {
        serviceAssignments: [
          { position: 'encargado', department: 'limpieza', label: 'Encargado de Limpieza' },
        ],
        servicePosition: 'encargado',
        serviceDepartment: 'limpieza',
        department: 'Encargado de Limpieza',
        updatedAt: Timestamp.now(),
      })
    );
  });
});

describe('sensitive user writes', () => {
  it('allows users to update only their own boolean notification preferences', async () => {
    const ownRef = doc(authedDb('member'), 'users/member');

    await assertSucceeds(updateDoc(ownRef, {
      platformNotifications: false,
      updatedAt: Timestamp.now(),
    }));
    await assertSucceeds(updateDoc(ownRef, {
      eventsNotifications: false,
      updatedAt: Timestamp.now(),
    }));
    await assertFails(updateDoc(ownRef, {
      billingNotifications: 'no',
      updatedAt: Timestamp.now(),
    }));
    await assertFails(updateDoc(ownRef, {
      platformNotifications: 'no',
      updatedAt: Timestamp.now(),
    }));
    await assertFails(updateDoc(doc(authedDb('member'), 'users/admin'), {
      platformNotifications: false,
      updatedAt: Timestamp.now(),
    }));
  });

  it.each(['outgoingTalksNotifications', 'territoriesNotifications', 'billingNotifications', 'preachingReportsNotifications'])(
    'lets each member turn %s off and on again, even with every other preference saved', async (field) => {
      const ownRef = doc(authedDb('member'), 'users/member');
      await testEnv.withSecurityRulesDisabled((context) => updateDoc(doc(context.firestore(), 'users/member'), {
        notificationsEnabled: true, platformNotifications: true, cleaningNotifications: true, hospitalityNotifications: true,
        eventsNotifications: true, outgoingTalksNotifications: true, territoriesNotifications: true, billingNotifications: true,
        preachingReportsNotifications: true,
      }));
      await assertSucceeds(updateDoc(ownRef, { [field]: false, updatedAt: Timestamp.now() }));
      await assertSucceeds(updateDoc(ownRef, { [field]: true, updatedAt: Timestamp.now() }));
    });

  it('keeps meeting part authorizations read-only for clients without blocking preferences', async () => {
    await testEnv.withSecurityRulesDisabled((context) =>
      updateDoc(doc(context.firestore(), 'users/member'), { meetingParts: ['living'], monthlyLimits: { meetingParts: 2 } }));
    const ownRef = doc(authedDb('member'), 'users/member');
    await assertSucceeds(updateDoc(ownRef, { platformNotifications: false, updatedAt: Timestamp.now() }));
    await assertFails(updateDoc(ownRef, { meetingParts: ['treasures'], updatedAt: Timestamp.now() }));
    await assertFails(updateDoc(ownRef, { monthlyLimits: { meetingParts: 31 }, updatedAt: Timestamp.now() }));
    await assertFails(updateDoc(doc(authedDb('supervisor'), 'users/member'), { meetingParts: [], updatedAt: Timestamp.now() }));
  });

  it('rejects legacy role aliases even for superadmin writes', async () => {
    await assertFails(setDoc(doc(authedDb('root'), 'users/legacy-admin'), {
      ...userDoc({ uid: 'legacy-admin', role: 'user', congregationId: 'c1' }),
      role: 'administrador',
    }));
    await assertFails(setDoc(doc(authedDb('root'), 'users/legacy-user'), {
      ...userDoc({ uid: 'legacy-user', role: 'user', congregationId: 'c1' }),
      role: 'usuario',
    }));
    await assertFails(updateDoc(doc(authedDb('root'), 'users/member'), {
      role: 'administrador',
      updatedAt: Timestamp.now(),
    }));
  });

  it('blocks self role, permissions, congregation and protection escalation', async () => {
    const ref = doc(authedDb('member'), 'users/member');
    await assertFails(updateDoc(ref, {role: 'admin', updatedAt: Timestamp.now()}));
    await assertFails(updateDoc(ref, {permissions: {usuarios: {manage: true}}, updatedAt: Timestamp.now()}));
    await assertFails(updateDoc(ref, {congregationId: 'c2', updatedAt: Timestamp.now()}));
    await assertFails(updateDoc(ref, {protectedFromDeletion: true, updatedAt: Timestamp.now()}));
  });

  it('lets only active accounts change their own preferences', async () => {
    await testEnv.withSecurityRulesDisabled((context) => setDoc(doc(context.firestore(), 'users/removed'),
      userDoc({ uid: 'removed', role: 'user', congregationId: 'c1', isActive: false })));
    const change = { eventsNotifications: false, updatedAt: Timestamp.now() };
    await assertSucceeds(updateDoc(doc(authedDb('member'), 'users/member'), change));
    await assertFails(updateDoc(doc(authedDb('removed'), 'users/removed'), change));
    await assertFails(updateDoc(doc(authedDb('removed'), 'users/removed'), { displayName: 'Otro', updatedAt: Timestamp.now() }));
  });

  it('accepts acomodadores_microfonos and rejects unknown permission keys', async () => {
    const valid = userDoc({
      uid: 'hospitality-manager', role: 'supervisor', congregationId: 'c1',
      permissions: {acomodadores_microfonos: {view: true, manage: true}},
    });
    await assertSucceeds(setDoc(doc(authedDb('root'), 'users/hospitality-manager'), valid));
    await assertSucceeds(updateDoc(doc(authedDb('root'), 'users/hospitality-manager'), {
      permissions: {acomodadores_microfonos: {view: true, edit: true}},
      updatedAt: Timestamp.now(),
    }));
    await assertFails(setDoc(doc(authedDb('root'), 'users/invalid-permission'), {
      ...userDoc({uid: 'invalid-permission', role: 'user', congregationId: 'c1'}),
      permissions: {desconocido: {view: true}},
    }));
  });

  it('does not protect a user because of creator strings', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/string-marker'), {
        ...userDoc({uid: 'string-marker', role: 'user', congregationId: 'c1'}),
        createdBy: 'system', createdByName: 'Sistema Sistema', createdByEmail: 'tu_correo@gmail.com',
      });
    });
    await assertSucceeds(getDoc(doc(authedDb('admin'), 'users/string-marker')));
  });
});

// F0.3: derivedPermissions (Fase 0) es escritura exclusiva del Admin SDK. Ningun
// camino de cliente (self-update, push token, membresia de limpieza,
// preferencias de notificacion) lo incluye en su sameKeysOnUpdate().
describe('derivedPermissions (Fase 0)', () => {
  it('el propio usuario NO puede escribir derivedPermissions', async () => {
    const ref = doc(authedDb('member'), 'users/member');
    await assertFails(updateDoc(ref, {
      derivedPermissions: {limpieza: {view: true, manage: true}},
      updatedAt: Timestamp.now(),
    }));
  });

  it('el propio usuario no puede colar derivedPermissions junto a un update valido', async () => {
    const ref = doc(authedDb('member'), 'users/member');
    await assertFails(updateDoc(ref, {
      firstName: 'Nuevo Nombre',
      derivedPermissions: {usuarios: {manage: true}},
      updatedAt: Timestamp.now(),
    }));
  });

  it('otro usuario de limpieza no puede escribir derivedPermissions via la membresia de limpieza', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/cleaningManager'), userDoc({
        uid: 'cleaningManager', role: 'user', congregationId: 'c1',
        servicePosition: 'encargado', serviceDepartment: 'limpieza',
      }));
    });
    await assertFails(updateDoc(doc(authedDb('cleaningManager'), 'users/member'), {
      derivedPermissions: {limpieza: {manage: true}},
      cleaningGroupId: 'group1',
      updatedAt: Timestamp.now(),
    }));
  });

  it('superAdmin con derivedPermissions valido -> allow', async () => {
    const valid = userDoc({
      uid: 'derived-ok', role: 'user', congregationId: 'c1',
    });
    await assertSucceeds(setDoc(doc(authedDb('root'), 'users/derived-ok'), {
      ...valid,
      derivedPermissions: {limpieza: {view: true, edit: true}},
    }));
    await assertSucceeds(updateDoc(doc(authedDb('root'), 'users/derived-ok'), {
      derivedPermissions: {limpieza: {view: true, edit: true, manage: true}},
      updatedAt: Timestamp.now(),
    }));
  });

  it('rechaza derivedPermissions con una clave de departamento desconocida', async () => {
    await assertFails(setDoc(doc(authedDb('root'), 'users/derived-bad'), {
      ...userDoc({uid: 'derived-bad', role: 'user', congregationId: 'c1'}),
      derivedPermissions: {desconocido: {view: true}},
    }));
  });

  it('derivedPermissions.usuarios.view sin permissions -> puede leer otro perfil de su congregacion', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/usuariosViewerDerived'), {
        ...userDoc({ uid: 'usuariosViewerDerived', role: 'user', congregationId: 'c1' }),
        derivedPermissions: { usuarios: { view: true } },
      });
    });

    await assertSucceeds(getDoc(doc(authedDb('usuariosViewerDerived'), 'users/member')));
  });

  it('derivedPermissions.usuarios.manage implica view (manage es superconjunto dentro del mismo mapa)', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/usuariosManagerDerived'), {
        ...userDoc({ uid: 'usuariosManagerDerived', role: 'user', congregationId: 'c1' }),
        derivedPermissions: { usuarios: { manage: true } },
      });
    });

    await assertSucceeds(getDoc(doc(authedDb('usuariosManagerDerived'), 'users/member')));
  });

  it('sin permissions ni derivedPermissions, un miembro comun no puede leer otro perfil', async () => {
    await assertFails(getDoc(doc(authedDb('member'), 'users/supervisor')));
  });

  describe('teléfono propio', () => {
    const change = (uid: string, changes: Record<string, unknown>, target = uid) =>
      updateDoc(doc(authedDb(uid), `users/${target}`), {
        updatedAt: serverTimestamp(), updatedBy: uid, updatedByName: deleteField(), updatedByEmail: deleteField(), ...changes,
      });

    it.each(['member', 'supervisor', 'admin'])('%s cambia y quita su propio teléfono', async (uid) => {
      await assertSucceeds(change(uid, { phone: '+52 (55) 1234-5678' }));
      await assertSucceeds(change(uid, { phone: deleteField() }));
    });

    it.each(['member', 'supervisor', 'admin'])('%s con nombramientos y cuenta protegida también puede', async (uid) => {
      await testEnv.withSecurityRulesDisabled((context) =>
        updateDoc(doc(context.firestore(), `users/${uid}`), {
          privileges: { isElder: true, isRegularPioneer: true },
          participation: { active: true, monthlyLimit: 2, roles: { microphones: true } },
          serviceAssignments: [{ position: 'coordinador' }, { position: 'encargado', department: 'predicacion' }],
          isPrimaryAdmin: uid === 'admin',
          protectedFromDeletion: uid === 'admin',
          phone: '5500000000',
        }));
      await assertSucceeds(change(uid, { phone: '5512345678' }));
      await assertFails(change(uid, { phone: '5512345678', privileges: {} }));
    });

    it('rechaza formatos no válidos', async () => {
      for (const phone of ['123', 'abcdefgh', '1234567890123456', '55 1234 5678 <b>', 5512345678]) {
        await assertFails(change('member', { phone }));
      }
    });

    it('no permite cambiar rol, congregación, permisos ni otros datos junto con el teléfono', async () => {
      for (const extra of [
        { role: 'admin' }, { congregationId: 'c2' }, { permissions: { usuarios: { manage: true } } },
        { email: 'otro@example.com' }, { isActive: false }, { updatedByName: 'Admin' }, { updatedBy: 'admin' },
      ]) {
        await assertFails(change('member', { phone: '5512345678', ...extra }));
      }
    });

    it('no permite cambiar el teléfono de otra persona', async () => {
      await assertFails(change('member', { phone: '5512345678' }, 'supervisor'));
      await assertFails(change('member', { phone: '5512345678' }, 'other'));
    });

    it.each(['inactive', 'suspendedMember'])('no permite el cambio a %s', async (uid) => {
      await assertFails(change(uid, { phone: '5512345678' }));
    });

    it('no permite saltarse el formato por otra vía', async () => {
      await assertFails(updateDoc(doc(authedDb('member'), 'users/member'), { phone: 'abc', updatedAt: serverTimestamp() }));
    });
  });
});
