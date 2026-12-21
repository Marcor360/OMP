/**
 * Maximum-cardinality matching for simultaneous operational slots.
 * Candidate lists must already be filtered by the existing eligibility,
 * availability, congregation and monthly-limit rules. Their order expresses
 * the caller's fairness preference. No IO, randomness or external services.
 */
export interface AssignmentSlot {
  id: string;
  candidateIds: readonly string[];
}

export function matchAssignmentSlots(
  slots: readonly AssignmentSlot[],
  occupiedIds: readonly string[] = [],
): Map<string, string> {
  const occupied = new Set(occupiedIds);
  const seenSlots = new Set<string>();
  const candidates = new Map<string, string[]>();
  for (const slot of slots) {
    if (!slot.id || seenSlots.has(slot.id)) {
      throw new Error('Invalid or duplicate assignment slot');
    }
    seenSlots.add(slot.id);
    candidates.set(slot.id, [...new Set(slot.candidateIds)].filter(
      (id) => Boolean(id) && !occupied.has(id),
    ));
  }
  const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
  const ordered = [...seenSlots].sort((a, b) =>
    candidates.get(a)!.length - candidates.get(b)!.length || compare(a, b),
  );
  const owners = new Map<string, string>();
  const result = new Map<string, string>();
  function augment(slot: string, visited: Set<string>): boolean {
    const ids = candidates.get(slot)!;
    // Prefer free candidates before disturbing an existing proposal.
    for (const id of ids) {
      if (visited.has(id) || owners.has(id)) continue;
      visited.add(id);
      owners.set(id, slot);
      result.set(slot, id);
      return true;
    }
    for (const id of ids) {
      if (visited.has(id)) continue;
      visited.add(id);
      const previous = owners.get(id);
      if (previous !== undefined && augment(previous, visited)) {
        owners.set(id, slot);
        result.set(slot, id);
        return true;
      }
    }
    return false;
  }
  for (const slot of ordered) augment(slot, new Set<string>());
  return result;
}
