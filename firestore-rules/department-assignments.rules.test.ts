import { readFileSync } from 'fs';
import { resolve } from 'path';

import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteField, doc, setDoc, updateDoc } from 'firebase/firestore';

// El organigrama lo lee toda la congregacion, por eso no admite correos.
let testEnv: RulesTestEnvironment;
const rules = readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8');
jest.setTimeout(60_000);

const assignment = {
  congregationId: 'A', departmentId: 'coordinacion', departmentName: 'Coordinacion', userId: 'coordinator',
  displayName: 'Ana', position: 'coordinador', title: 'Coordinador', level: 0, order: 1, isActive: true,
};

const assignmentRef = (id: string) =>
  doc(testEnv.authenticatedContext('coordinator').firestore(), `congregations/A/departmentAssignments/${id}`);

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-omp',
    firestore: { rules, host: '127.0.0.1', port: 9085 },
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const seed = context.firestore();
    await Promise.all([
      setDoc(doc(seed, 'congregations/A'), {
        name: 'A', isActive: true, active: true, enabled: true, disabled: false,
        deactivated: false, accessDisabled: false, status: 'active',
      }),
      setDoc(doc(seed, 'users/coordinator'), {
        uid: 'coordinator', email: 'ana@example.com', firstName: 'Ana', lastName: 'User', role: 'user',
        isActive: true, congregationId: 'A', servicePosition: 'coordinador', serviceDepartment: '',
        serviceAssignments: [], serviceAssignmentKeys: [], protectedFromDeletion: false, isSystemUser: false,
        isPrimaryAdmin: false, isRootAdmin: false, systemProtected: false,
      }),
      setDoc(doc(seed, 'congregations/A/departments/coordinacion'), { congregationId: 'A' }),
      setDoc(doc(seed, 'congregations/A/departmentAssignments/clean'), assignment),
      setDoc(doc(seed, 'congregations/A/departmentAssignments/legacy'), { ...assignment, email: 'ana@example.com' }),
    ]);
  });
});

describe('departmentAssignments without emails', () => {
  it('accepts an assignment without email and rejects one with it', async () => {
    await assertSucceeds(setDoc(assignmentRef('new'), assignment));
    await assertFails(setDoc(assignmentRef('new-with-email'), { ...assignment, email: 'ana@example.com' }));
  });

  it('rejects adding an email to an existing assignment', async () => {
    await assertSucceeds(updateDoc(assignmentRef('clean'), { order: 2 }));
    await assertFails(updateDoc(assignmentRef('clean'), { email: 'ana@example.com' }));
  });

  it('allows removing the email from an old assignment', async () => {
    await assertSucceeds(updateDoc(assignmentRef('legacy'), { email: deleteField() }));
  });
});
