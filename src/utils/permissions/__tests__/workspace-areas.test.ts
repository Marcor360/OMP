import { getWorkspaceAreas } from '@/src/utils/permissions/workspace-areas';

type Profile = NonNullable<Parameters<typeof getWorkspaceAreas>[0]>;
const keys = (user: Profile | null) => getWorkspaceAreas(user).map(area => area.key);

describe('getWorkspaceAreas', () => {
  it('returns nothing for missing or inactive profiles', () => {
    expect(keys(null)).toEqual([]);
    expect(keys({ role: 'admin', isActive: false } as Profile)).toEqual([]);
  });

  it('gives an ordinary member no administrative areas', () => {
    expect(keys({ role: 'user', isActive: true } as Profile)).toEqual([]);
  });

  it('limits a supervisor to the areas granted, not the whole system', () => {
    const cleaningSupervisor = {
      role: 'supervisor', isActive: true,
      permissions: { limpieza: { view: true, create: true, edit: true, manage: true } },
    } as Profile;
    expect(keys(cleaningSupervisor)).toEqual(['cleaning']);
  });

  it('distinguishes hospitality editors (drafts) from managers (publish)', () => {
    const auxiliar = {
      role: 'user', isActive: true,
      serviceAssignments: [{ position: 'auxiliar', department: 'acomodadores_microfonos' }],
    } as Profile;
    const encargado = {
      role: 'user', isActive: true,
      serviceAssignments: [{ position: 'encargado', department: 'acomodadores_microfonos' }],
    } as Profile;
    expect(getWorkspaceAreas(auxiliar).find(area => area.key === 'hospitalityPlanner')?.access).toBe('draft');
    expect(getWorkspaceAreas(encargado).find(area => area.key === 'hospitalityPlanner')?.access).toBe('publish');
  });

  it('opens the preaching manager only to elders in charge of preaching', () => {
    const elder = {
      role: 'user', isActive: true, privileges: { isElder: true },
      serviceAssignments: [{ position: 'encargado', department: 'predicacion' }],
    } as Profile;
    const notElder = { ...elder, privileges: { isElder: false } } as Profile;
    expect(keys(elder)).toContain('preaching');
    expect(keys(notElder)).not.toContain('preaching');
  });

  it('lists every area for an admin and keeps a stable order', () => {
    const admin = { role: 'admin', isActive: true } as Profile;
    const areas = keys(admin);
    expect(areas.slice(0, 2)).toEqual(['meetings', 'assignments']);
    expect(areas).toContain('users');
    expect(getWorkspaceAreas(admin).find(area => area.key === 'users')?.access).toBe('manage');
  });
});
