import {
  canPlanMeetingParts,
  canUsePeopleDirectory,
  resolveDirectoryDisplayName,
  toPeopleDirectoryEntry,
} from '../shared/people-directory.js';
import { assertCanUsePeopleDirectory, canViewFullUserProfiles } from '../users/authorization.js';
import type { RequesterProfile } from '../users/types.js';

const profile = (overrides: Partial<RequesterProfile> = {}): RequesterProfile => ({
  role: 'supervisor', isActive: true, congregationId: 'cong-a', ...overrides,
});

describe('people directory entry', () => {
  it('exposes only what the pickers need', () => {
    const entry = toPeopleDirectoryEntry('u1', {
      displayName: 'Ana Ruiz',
      congregationId: 'cong-a',
      isActive: true,
      privileges: { isRegularPioneer: true },
      participation: { monthlyLimit: 2 },
      meetingParts: ['ministry'],
      monthlyLimits: { meetingParts: 3 },
      cleaningGroupId: 'g1',
      email: 'ana@example.com',
      emailKey: 'ana@example.com',
      phone: '555',
      gender: 'femenino',
      role: 'admin',
      permissions: { usuarios: { manage: true } },
      derivedPermissions: { limpieza: { manage: true } },
      serviceAssignments: [{ position: 'encargado' }],
      createdByEmail: 'admin@example.com',
      unknownFutureField: 'x',
    });

    expect(entry).toEqual({
      uid: 'u1',
      displayName: 'Ana Ruiz',
      congregationId: 'cong-a',
      isActive: true,
      privileges: { isRegularPioneer: true },
      participation: { monthlyLimit: 2 },
      meetingParts: ['ministry'],
      monthlyLimits: { meetingParts: 3 },
      cleaningGroupId: 'g1',
    });
  });

  it('limits gender to meeting planners in the restricted directory', () => {
    const entry = (permissions: RequesterProfile['permissions']) =>
      toPeopleDirectoryEntry('u', { gender: 'femenino' }, canPlanMeetingParts(profile({ permissions })));
    expect(entry({ reuniones: { manage: true } }).gender).toBe('femenino');
    expect(entry({ asignaciones: { manage: true } }).gender).toBe('femenino');
    expect(entry({ limpieza: { manage: true } }).gender).toBeUndefined();
  });

  it('never falls back to the email as a name', () => {
    expect(resolveDirectoryDisplayName({ firstName: 'Ana', lastName: 'Ruiz', email: 'a@example.com' })).toBe('Ana Ruiz');
    expect(resolveDirectoryDisplayName({ displayName: ' ', email: 'a@example.com' })).toBe('Usuario');
  });
});

describe('people directory access', () => {
  it.each<[string, Partial<RequesterProfile>]>([
    ['meetings', { permissions: { reuniones: { create: true, edit: true } } }],
    ['assignments', { permissions: { asignaciones: { manage: true } } }],
    ['cleaning', { derivedPermissions: { limpieza: { manage: true } } }],
    ['hospitality editor', { permissions: { acomodadores_microfonos: { edit: true } } }],
    ['preaching groups', { permissions: { predicacion: { territories: { manage: true } } } }],
    ['a service assignment not materialized yet', {
      serviceAssignments: [{ position: 'encargado', department: 'predicacion' }],
    }],
  ])('gives a supervisor of %s the directory but not full profiles', (_label, overrides) => {
    const requester = profile(overrides);
    expect(canUsePeopleDirectory(requester)).toBe(true);
    expect(canViewFullUserProfiles(requester)).toBe(false);
    expect(() => assertCanUsePeopleDirectory(requester)).not.toThrow();
  });

  it('denies a supervisor or user without a module, including view-only and self-service grants', () => {
    expect(() => assertCanUsePeopleDirectory(profile())).toThrow();
    expect(() => assertCanUsePeopleDirectory(profile({
      role: 'user',
      permissions: { reuniones: { view: true }, predicacion: { create: true } },
    }))).toThrow();
    expect(() => assertCanUsePeopleDirectory(profile({ permissions: { reuniones: { edit: true } } }))).toThrow();
  });

  it('keeps full profiles for admins, secretaries and explicit usuarios grants', () => {
    expect(canViewFullUserProfiles(profile({ role: 'admin' }))).toBe(true);
    expect(canViewFullUserProfiles(profile({ servicePosition: 'secretario' }))).toBe(true);
    expect(canViewFullUserProfiles(profile({ permissions: { usuarios: { view: true } } }))).toBe(true);
    expect(canViewFullUserProfiles(profile({ permissions: { usuarios: { manage: true } } }))).toBe(true);
  });
});
