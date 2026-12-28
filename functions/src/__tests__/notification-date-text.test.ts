import { buildNotificationMessage, resolveDirectAssignedUsers } from '../modules/notifications/notification.helpers';
import { longDateLabel } from '../shared/date-label';

describe('fechas en los avisos', () => {
  it('escribe la fecha como la lee una persona', () => {
    expect(longDateLabel('2027-01-02')).toBe('sábado, 2 de enero de 2027');
    expect(buildNotificationMessage({ category: 'cleaning', date: '2027-01-02', meetingType: 'weekend' }).body)
      .toBe('Se te asignó limpieza para el sábado, 2 de enero de 2027.');
  });

  it('respeta los textos que no son una fecha', () => {
    expect(longDateLabel('20 de julio de 2026')).toBe('20 de julio de 2026');
  });

  it('omite la fecha cuando no existe', () => {
    expect(buildNotificationMessage({ category: 'hospitality', date: null, meetingType: 'weekend' }).body)
      .toBe('Se te asignó hospitalidad.');
  });
});

describe('destinatarios de una asignación individual', () => {
  const recipients = (data: Record<string, unknown>, category: 'cleaning' | 'hospitality' | 'platform') =>
    [...resolveDirectAssignedUsers(data, category).userIds];

  it.each(['cleaning', 'hospitality', 'platform'] as const)('avisa a la persona elegida en %s', (category) => {
    expect(recipients({ assignedToUid: 'flora' }, category)).toEqual(['flora']);
    expect(recipients({ assignedToUid: 'manual:flora-meza' }, category)).toEqual([]);
  });

  it('no repite a quien ya está en la lista de hospitalidad', () => {
    expect(recipients({ assignedToUid: 'flora', hospitalityUserIds: ['flora', 'gina'] }, 'hospitality'))
      .toEqual(['flora', 'gina']);
  });
});
