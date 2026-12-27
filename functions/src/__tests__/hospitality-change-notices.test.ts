import { buildHospitalityChangeNotices, type HospitalityAssignmentChange } from '../modules/notifications/hospitality-substitution.js';

const change: HospitalityAssignmentChange = {
  congregationId: 'c1', scheduleId: 'list', roleLabel: 'Presidente', meetingDate: '2027-01-02',
  previousUserId: 'before', newUserId: 'after', isMeetingPublished: false, sentBy: 'manager',
};
const recipients = (data: Partial<HospitalityAssignmentChange>) =>
  buildHospitalityChangeNotices({ ...change, ...data }).map(({ userId }) => userId);

describe('avisos al cambiar una asignación publicada', () => {
  it('avisa a la persona nueva y a la sustituida, con el puesto y la fecha de la reunión', () => {
    const [assigned, replaced] = buildHospitalityChangeNotices(change);
    expect(assigned).toMatchObject({ userId: 'after', title: 'Tienes una nueva asignación' });
    expect(replaced).toMatchObject({ userId: 'before', title: 'Ya no tienes una asignación' });
    for (const { body } of [assigned, replaced]) {
      expect(body).toContain('Presidente');
      expect(body).toContain('2 de enero de 2027');
    }
  });

  it('no repite el aviso que la reunión publicada ya envía a la persona nueva', () => {
    expect(recipients({ isMeetingPublished: true })).toEqual(['before']);
  });

  it('solo avisa a la persona nueva cuando el puesto estaba vacío', () => {
    expect(recipients({ previousUserId: null })).toEqual(['after']);
  });

  it('no avisa si la persona no cambió', () => {
    expect(recipients({ previousUserId: 'after' })).toEqual([]);
  });
});
