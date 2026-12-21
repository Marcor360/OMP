/** Busqueda de personas sin distinguir acentos ni mayusculas ("jose" encuentra "José"). */
export const normalizePersonSearch = (value: string): string =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();

type SearchablePerson = { displayName: string; email?: string | null };

export const matchesPersonSearch = (person: SearchablePerson, search: string): boolean => {
  const query = normalizePersonSearch(search);
  return !query || normalizePersonSearch(`${person.displayName} ${person.email ?? ''}`).includes(query);
};

export const filterPersonCandidates = <T extends SearchablePerson>(people: readonly T[], search: string): T[] =>
  normalizePersonSearch(search) ? people.filter((person) => matchesPersonSearch(person, search)) : [...people];
