import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { TOUR_TARGET_IDS } from '@/src/features/guided-tour/model/tour-target-ids';
import { resolveAvailableTours } from '@/src/features/guided-tour/model/tour-resolver';
import { TOUR_REGISTRY } from '@/src/features/guided-tour/tours';
import { es } from '@/src/i18n/locales/es';
import type { AppUser } from '@/src/types/user';

import { buildAccess } from './tour-fixtures';

const ROOT = join(__dirname, '../../../..');
const steps = TOUR_REGISTRY.flatMap((tour) => tour.steps.map((step) => ({ tour, step })));

const idsFor = (changes: Partial<AppUser> = {}): string[] =>
  resolveAvailableTours(TOUR_REGISTRY, buildAccess(changes)).map(({ id }) => id);
const stepsFor = (tourId: string, changes: Partial<AppUser>): string[] | undefined =>
  resolveAvailableTours(TOUR_REGISTRY, buildAccess(changes))
    .find(({ id }) => id === tourId)?.steps.map(({ id }) => id);

const GENERAL = [
  'intro', 'profile', 'meetings', 'assignments', 'availability', 'reports', 'my-territories',
  'notifications', 'organization', 'cleaning',
];

describe('catálogo', () => {
  const sources = (function read(directory: string): string {
    return readdirSync(directory, { withFileTypes: true }).map((entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) return entry.name === '__tests__' ? '' : read(path);
      return entry.name.endsWith('.tsx') ? readFileSync(path, 'utf8') : '';
    }).join('\n');
  });
  const screens = sources(join(ROOT, 'src')) + sources(join(ROOT, 'app'));

  it('uses unique ids', () => {
    expect(new Set(TOUR_REGISTRY.map(({ id }) => id)).size).toBe(TOUR_REGISTRY.length);
    TOUR_REGISTRY.forEach((tour) =>
      expect(new Set(tour.steps.map(({ id }) => id)).size).toBe(tour.steps.length));
  });

  it.each(TOUR_TARGET_IDS)('has a step and an element on screen for %s', (id) => {
    expect(steps.some(({ step }) => step.target === id)).toBe(true);
    expect(screens).toMatch(new RegExp(`(useTourTarget\\([^)]*'${id}'\\)|tourTarget="${id}")`));
  });

  it.each([...new Set(steps.map(({ step }) => step.route))])('leads to an existing screen: %s', (route) => {
    const name = route === '/' ? '/index' : route;
    const candidates = ['(protected)', '(protected)/(tabs)'].flatMap((group) =>
      [`app/${group}${name}.tsx`, `app/${group}${name}/index.tsx`]);
    expect(candidates.some((path) => existsSync(join(ROOT, path)))).toBe(true);
  });

  it('uses every text it defines', () => {
    expect(new Set(steps.map(({ step }) => step.text))).toEqual(new Set(Object.keys(es.tour.steps)));
    expect(new Set(TOUR_REGISTRY.map(({ text }) => text))).toEqual(new Set(Object.keys(es.tour.tours)));
  });
});

describe('permisos', () => {
  it('shows only personal tools to a general user', () => {
    expect(idsFor()).toEqual(GENERAL);
    expect(stepsFor('reports', {})).not.toContain('hours');
  });

  it('shows nothing to an inactive account', () => {
    expect(idsFor({ isActive: false })).toEqual([]);
  });

  it('does not treat the supervisor role as a permission', () => {
    expect(idsFor({ role: 'supervisor' })).toEqual([...GENERAL, 'preferences']);
  });

  it('does not grant tools because of a congregation privilege', () => {
    expect(idsFor({ isElder: true, privileges: { isElder: true } } as Partial<AppUser>)).toEqual(GENERAL);
  });

  it('gives an administrator every management tour without repeating any', () => {
    const ids = idsFor({ role: 'admin' });
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining([
      ...GENERAL, 'admin-panel', 'users-admin', 'meetings-admin', 'assignments-admin', 'planner',
      'outgoing-talks', 'cleaning-admin', 'territories', 'events',
    ]));
  });

  it('separates viewing, creating and assigning roles', () => {
    const permissions = (usuarios: object) =>
      ({ role: 'supervisor', permissions: { usuarios } }) as Partial<AppUser>;
    expect(stepsFor('users-admin', permissions({ view: true }))).toEqual(['list']);
    expect(stepsFor('users-admin', permissions({ view: true, create: true }))).toEqual(['list', 'create']);
    expect(stepsFor('users-admin', { role: 'admin' })).toEqual(['list', 'edit', 'create', 'role', 'permissions', 'participation']);
    expect(stepsFor('users-admin', permissions({ view: true, edit: true }))).toEqual(['list', 'edit']);
  });

  it('offers the bulk upload only to administrators on the web', () => {
    const available = (role: AppUser['role'], platform: 'web' | 'android') =>
      resolveAvailableTours(TOUR_REGISTRY, { ...buildAccess({ role }), platform }).some(({ id }) => id === 'users-import');
    expect(available('admin', 'web')).toBe(true);
    expect(available('admin', 'android')).toBe(false);
    expect(available('supervisor', 'web')).toBe(false);
  });

  it('teaches an assistant to prepare drafts, not to publish', () => {
    const assigned = (position: string) => ({
      role: 'supervisor',
      serviceAssignments: [{ position, department: 'acomodadores_microfonos' }],
    }) as Partial<AppUser>;
    expect(stepsFor('planner', assigned('auxiliar'))).toEqual(['setup', 'load', 'draft']);
    expect(stepsFor('planner', assigned('encargado'))).toEqual(['setup', 'load', 'publish']);
  });

  it('combines several responsibilities without duplicates', () => {
    const ids = idsFor({
      role: 'supervisor',
      serviceAssignments: [
        { position: 'encargado', department: 'limpieza' },
        { position: 'encargado', department: 'discursos' },
        { position: 'auxiliar', department: 'acomodadores_microfonos' },
      ],
    } as Partial<AppUser>);
    expect(ids).toEqual(expect.arrayContaining(['cleaning-admin', 'outgoing-talks', 'planner', 'admin-panel']));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('users-admin');
    expect(ids).not.toContain('billing');
  });
});
