import { Timestamp } from 'firebase-admin/firestore';

import { buildEventNotificationMessage, hasMaterialChange } from '../events.js';

describe('event notification material changes', () => {
  it('ignores audit-only updates', () => {
    const date = Timestamp.fromDate(new Date('2026-08-10T06:00:00.000Z'));

    expect(hasMaterialChange(
      { title: 'Evento', startDate: date, updatedBy: 'user-1' },
      { title: 'Evento', startDate: date, updatedBy: 'user-2' }
    )).toBe(false);
  });

  it('detects a changed timestamp value', () => {
    expect(hasMaterialChange(
      { startDate: Timestamp.fromDate(new Date('2026-08-10T06:00:00.000Z')) },
      { startDate: Timestamp.fromDate(new Date('2026-08-11T06:00:00.000Z')) }
    )).toBe(true);
  });

  it('treats a missing previous event as material', () => {
    expect(hasMaterialChange(null, { title: 'Evento' })).toBe(true);
  });
});

describe('announcement notices', () => {
  it('detects an edited text', () => {
    expect(hasMaterialChange({ type: 'anuncio', message: 'Antes' }, { type: 'anuncio', message: 'Después' })).toBe(true);
  });

  it('carries the title and text the manager wrote', () => {
    const data = { type: 'anuncio', title: 'Cambio de horario', message: 'Empieza a las 18:00.' };
    expect(buildEventNotificationMessage('event-1', data, false)).toMatchObject({ title: data.title, body: data.message });
    expect(buildEventNotificationMessage('event-1', data, true)).toMatchObject({ title: data.title, body: data.message });
  });

  it('shortens a long text', () => {
    const { body } = buildEventNotificationMessage('event-1', { type: 'anuncio', title: 'A', message: 'x'.repeat(1000) }, false);
    expect(body).toBe(`${'x'.repeat(199)}…`);
  });
});
