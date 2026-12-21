import { filterPersonCandidates, matchesPersonSearch, normalizePersonSearch } from '@/src/utils/search/person-search';

describe('person search', () => {
  const people = [
    { uid: 'jose', displayName: 'José Pérez', email: 'jose@example.com' },
    { uid: 'ana', displayName: 'Ana Núñez', email: null },
  ];

  it('ignores accents, case and surrounding spaces', () => {
    expect(normalizePersonSearch('  JOSÉ ')).toBe('jose');
    expect(matchesPersonSearch(people[1], 'nunez')).toBe(true);
    expect(matchesPersonSearch(people[0], 'PEREZ')).toBe(true);
  });

  it('matches by email and returns every person for an empty query', () => {
    expect(filterPersonCandidates(people, 'example.com').map(person => person.uid)).toEqual(['jose']);
    expect(filterPersonCandidates(people, '   ').map(person => person.uid)).toEqual(['jose', 'ana']);
  });

  it('returns a new list without mutating the input', () => {
    const result = filterPersonCandidates(people, '');
    expect(result).not.toBe(people);
    expect(result).toEqual(people);
  });
});
