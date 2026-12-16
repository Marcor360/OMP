import AsyncStorage from '@react-native-async-storage/async-storage';

import type { HospitalityPlanningRow } from '../hooks/useHospitalityScheduleBuilder';
import type { HospitalityOptionalRoles, HospitalityRoleKey } from '@/src/types/hospitality-microphones';

export type DraftLocation = { scheduleId: string | null; start: string; end: string };
type Edit = { meeting: string; role: HospitalityRoleKey; before: string | null; after: string | null };
export type LocalPlanningDraft = DraftLocation & {
  baseTitle: string; baseOptions: HospitalityOptionalRoles;
  title: string; optionalRoles: HospitalityOptionalRoles; edits: Edit[]; savedAt: number;
};

export function draftNamespace(uid: string, congregation: string) {
  return `@omp/hospitality/v1/${encodeURIComponent(uid)}/${encodeURIComponent(congregation)}/`;
}
export function planningDraftKey(namespace: string, location: DraftLocation) {
  return namespace + JSON.stringify([location.scheduleId, location.start, location.end]);
}

export function selectionEdits(base: HospitalityPlanningRow[], rows: HospitalityPlanningRow[]): Edit[] {
  const originals = new Map(base.map(row => [row.meetingId, row.assignments]));
  return rows.flatMap(row => {
    const original = originals.get(row.meetingId);
    if (!original) return [];
    return (Object.keys(row.assignments) as HospitalityRoleKey[]).flatMap(role => {
      const before = original[role] ?? null;
      const after = row.assignments[role] ?? null;
      return before === after ? [] : [{ meeting: row.meetingId, role, before, after }];
    });
  });
}

export function restoreSelections(rows: HospitalityPlanningRow[], edits: Edit[]) {
  const byId = new Map(rows.map(row => [row.meetingId, { ...row, assignments: { ...row.assignments } }]));
  const conflictingEdits: Edit[] = [];
  const applied = new Set<Edit>();
  for (const edit of edits) {
    const row = byId.get(edit.meeting);
    if (!row || !(edit.role in row.assignments)) { conflictingEdits.push(edit); continue; }
    const current = row.assignments[edit.role] ?? null;
    if (current === edit.after) continue;
    if (current !== edit.before) {
      conflictingEdits.push(edit);
      continue;
    }
    row.assignments[edit.role] = edit.after ?? undefined;
    applied.add(edit);
  }
  // Validate after applying all edits so that a deliberate swap remains valid.
  // Restoring an original occupant can itself invalidate another local move.
  let reverted: boolean;
  do {
    reverted = false;
    for (const edit of applied) {
      const row = byId.get(edit.meeting)!;
      if (edit.after && Object.entries(row.assignments).some(([role, uid]) => role !== edit.role && uid === edit.after)) {
        row.assignments[edit.role] = edit.before ?? undefined;
        applied.delete(edit);
        conflictingEdits.push(edit);
        reverted = true;
      }
    }
  } while (reverted);
  return { rows: [...byId.values()], conflicts: conflictingEdits.length, conflictingEdits };
}

// Keep writes ordered even when the screen unmounts between two edits.
let pending = Promise.resolve();
export function writePlanningDraft(key: string, draft: LocalPlanningDraft | null) {
  const write = pending.then(() => draft
    ? AsyncStorage.setItem(key, JSON.stringify(draft)) : AsyncStorage.removeItem(key));
  pending = write.catch(() => {});
  return write;
}

export async function readPlanningDraft(key: string) {
  await pending;
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return null;
  try {
    const value: LocalPlanningDraft = JSON.parse(raw);
    if (!value || !Array.isArray(value.edits) || !Number.isFinite(value.savedAt)
      || typeof value.title !== 'string' || !value.optionalRoles) return null;
    return value;
  } catch { return null; }
}

export async function latestPlanningDraft(namespace: string) {
  await pending;
  const keys = (await AsyncStorage.getAllKeys()).filter(key => key.startsWith(namespace));
  const drafts = await Promise.all(keys.map(readPlanningDraft));
  return drafts.filter((draft): draft is LocalPlanningDraft => draft !== null)
    .sort((left, right) => right.savedAt - left.savedAt);
}
