import { buildNotificationMessage } from '../modules/notifications/notification.helpers';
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
