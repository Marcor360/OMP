import { Timestamp } from 'firebase-admin/firestore';

import { getWithdrawnTargets, normalizeMeetingSectionsFromDoc } from '../modules/meetings/meeting-sections.js';

const sections = (parts: Record<string, { userId: string; notified?: boolean; id?: string }[]>) =>
  normalizeMeetingSectionsFromDoc({
    sections: [{
      sectionKey: 'livingAsChristians', title: 'Vida cristiana', order: 0, isEnabled: true,
      assignments: Object.entries(parts).map(([assignmentKey, people]) => ({
        assignmentKey, title: assignmentKey, assignmentScope: 'internal',
        assignees: people.map(({ userId, notified = true, id = userId }) => ({
          id, assigneeType: 'registeredUser', assigneeUserId: userId, assigneeNameSnapshot: userId,
          ...(notified ? { publishNotificationSentAt: Timestamp.fromMillis(1) } : {}),
        })),
      })),
    }],
  });
const withdrawn = (before: Parameters<typeof sections>[0], after: Parameters<typeof sections>[0]) =>
  getWithdrawnTargets(sections(before), sections(after)).map(({ assignmentKey, userId }) => `${assignmentKey}:${userId}`);

describe('asignaciones retiradas de una reunión publicada', () => {
  it('incluye a quien fue sustituido o cambió de parte', () => {
    expect(withdrawn({ a: [{ userId: 'ana' }] }, { a: [{ userId: 'luis' }] })).toEqual(['a:ana']);
    expect(withdrawn({ a: [{ userId: 'ana' }], b: [] }, { a: [], b: [{ userId: 'ana' }] })).toEqual(['a:ana']);
  });

  it('omite los puestos de una lista publicada, que avisan por su cuenta', () => {
    const before = sections({ a: [{ userId: 'ana' }] });
    before[0].assignments[0].controlledBy = 'hospitalityMicrophones';
    expect(getWithdrawnTargets(before, sections({ a: [] }))).toEqual([]);
  });

  it('omite a quien conserva la parte o nunca recibió el aviso', () => {
    expect(withdrawn({ a: [{ userId: 'ana', id: '1' }] }, { a: [{ userId: 'ana', id: '2', notified: false }] })).toEqual([]);
    expect(withdrawn({ a: [{ userId: 'ana', notified: false }] }, { a: [] })).toEqual([]);
  });
});
