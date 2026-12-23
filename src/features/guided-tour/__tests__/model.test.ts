import {
  emptyTourProgress, getTourHref, getTourPath, getTourSteps, markTourStepSeen,
  nextUnseenStep, parseTourProgress, tourStorageKey,
} from '../model';

type User = NonNullable<Parameters<typeof getTourSteps>[0]>;
const profile = (overrides: Partial<User> = {}): User => ({
  role: 'user', isActive: true, ...overrides,
} as User);
const ids = (user: User) => getTourSteps(user).map((step) => step.id);

describe('guided tour catalog', () => {
  it('shows common tasks but not user administration for ordinary accounts', () => {
    const visible = ids(profile());
    expect(visible).toEqual(expect.arrayContaining(['home', 'profile', 'meetings', 'assignments', 'report']));
    expect(visible).not.toContain('create-user');
    expect(visible).not.toContain('edit-user');
    expect(visible).not.toContain('manage-assignments');
  });

  it('exposes administration when the existing permissions allow it', () => {
    expect(ids(profile({ role: 'admin' }))).toEqual(expect.arrayContaining([
      'users', 'create-user', 'edit-user', 'manage-meetings', 'manage-assignments',
    ]));
  });

  it('does not expose any steps for inactive or missing users', () => {
    expect(getTourSteps(null)).toEqual([]);
    expect(getTourSteps(profile({ isActive: false }))).toEqual([]);
  });

  it('navigates to real tabs and does not mark steps viewed when merely opening them', () => {
    const steps = getTourSteps(profile());
    const home = steps.find((step) => step.id === 'home')!;
    const personal = steps.find((step) => step.id === 'profile')!;
    const progress = emptyTourProgress();
    expect(getTourPath(home)).toBe('/');
    expect(getTourHref(personal)).toBe('/(protected)/(tabs)/profile');
    expect(nextUnseenStep(steps, progress)).toBe(home);
    const updated = markTourStepSeen(progress, home);
    expect(updated).toEqual({ offered: true, seen: ['home'] });
    expect(nextUnseenStep(steps, updated)).toBe(personal);
    expect(markTourStepSeen(updated, home)).toEqual(updated);
  });

  it('preserves progress across permission changes and ignores invalid stored data', () => {
    const progress = parseTourProgress('{"offered":true,"seen":["profile","create-user","profile","unknown"]}');
    expect(progress).toEqual({ offered: true, seen: ['profile', 'create-user'] });
    expect(parseTourProgress('invalid')).toEqual(emptyTourProgress());
    expect(parseTourProgress('{"offered":true,"seen":null}')).toEqual(emptyTourProgress());
    expect(tourStorageKey('a:b', 'c')).not.toBe(tourStorageKey('a', 'b:c'));
    expect(tourStorageKey('a', 'c')).not.toBe(tourStorageKey('b', 'c'));
  });
});
