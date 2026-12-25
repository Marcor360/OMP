/** Busqueda de personas sin distinguir acentos ni mayusculas ("jose" encuentra "José"). */
export const normalizePersonSearch = (value: string): string =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();

type SearchablePerson = { displayName: string; email?: string | null };

/** Cada palabra puede ir en cualquier orden: "perez juan" encuentra "Juan Carlos Pérez". */
export const matchesPersonSearch = (person: SearchablePerson, search: string): boolean => {
  const target = normalizePersonSearch(`${person.displayName} ${person.email ?? ''}`);
  return normalizePersonSearch(search).split(/\s+/).every((word) => target.includes(word));
};

export const filterPersonCandidates = <T extends SearchablePerson>(people: readonly T[], search: string): T[] =>
  normalizePersonSearch(search) ? people.filter((person) => matchesPersonSearch(person, search)) : [...people];
