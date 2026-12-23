import type { ParticipationRole, PlanningAvailability } from '@/functions/src/shared/participation';
import {
  fillHospitalityVacancies, rolesForMeetingType, type HospitalityPlanningRow,
} from '@/src/modules/assignments/hooks/useHospitalityScheduleBuilder';
import type { ActiveCongregationUser } from '@/src/services/users/active-users-service';
import type { HospitalityRoleKey } from '@/src/types/hospitality-microphones';

import { clearAutomatic, markAutomatic } from '../utils/automatic-assignments';
import { choiceKey, explainAutomaticChoices } from '../utils/choice-explanations';
import { isEligibleForHospitalityRole } from '../utils/hospitality-eligibility';
import { explainHospitalityVacancies } from '../utils/vacancy-diagnostics';

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() }));
jest.mock('firebase/firestore', () => ({ Timestamp: class Timestamp {} }));
jest.mock('@/src/context/user-context', () => ({ useUser: jest.fn() }));
jest.mock('@/src/i18n', () => ({ useI18n: jest.fn() }));
jest.mock('@/src/services/hospitality-microphones/hospitality-microphones-service', () => ({}));
jest.mock('@/src/services/meetings/meetings-service', () => ({}));
jest.mock('@/src/services/hospitality-microphones/planning-availability', () => ({}));
jest.mock('@/src/services/users/active-users-service', () => ({}));

/** Numeros pseudoaleatorios repetibles: un fallo se reproduce con la misma semilla. */
const randomFrom = (seed: number) => () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
  return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
};

const ROLES: ParticipationRole[] = ['chairman', 'microphone', 'attendant', 'audioVideo', 'watchtowerReader', 'midweekBibleStudyReader'];
const OPTIONAL = { microphoneThree: false, attendantExtra: false } as Parameters<typeof fillHospitalityVacancies>[2];
// Cruza dos meses para probar los limites mensuales por separado.
const DATES = ['2027-01-20', '2027-01-24', '2027-01-27', '2027-01-31', '2027-02-03', '2027-02-07'];
const roleKeysFor = (row: Pick<HospitalityPlanningRow, 'meetingType'>) => rolesForMeetingType(row.meetingType, OPTIONAL);

function scenario(seed: number) {
  const random = randomFrom(seed);
  const chance = (probability: number) => random() < probability;
  const people = 2 + Math.floor(random() * 22);
  const users = Array.from({ length: people }, (_, index) => ({
    uid: `p${index}`, displayName: `P${index}`, congregationId: 'c1',
    isActive: !chance(0.08), isElder: chance(0.5), isMinisterialServant: chance(0.8),
    participation: chance(0.06) ? undefined : {
      roles: ROLES.filter(() => chance(0.6)), monthlyLimit: 1 + Math.floor(random() * 5),
      ...(chance(0.12) ? { once: true, ...(chance(0.3) ? { exhausted: true } : {}) } : {}),
    },
  })) as ActiveCongregationUser[];
  const some = (probability: number) => new Set(users.filter(() => chance(probability)).map(({ uid }) => uid));
  const outgoing: Record<string, Set<string>> = {};
  const rows = DATES.map((meetingDate, index): HospitalityPlanningRow => {
    const meetingType = index % 2 ? 'weekend' : 'midweek';
    if (meetingType === 'weekend') outgoing[meetingDate] = some(0.1);
    const row: HospitalityPlanningRow = {
      meetingId: `m${index}`, meetingTitle: 'Reunión', meetingDate, meetingType, assignments: {}, assignmentItemIds: {},
      unavailable: some(0.1), program: { readers: some(0.05), opening: some(0.05) },
    };
    if (chance(0.3)) {
      const [role] = roleKeysFor(row).filter(() => chance(0.3));
      if (role) row.assignments[role] = users[Math.floor(random() * people)].uid;
    }
    if (chance(0.2)) row.chairmanUserId = row.assignments.chairman = users[Math.floor(random() * people)].uid;
    return row;
  });
  const history: PlanningAvailability['history'] = users.flatMap(({ uid }) => [
    ...(chance(0.3) ? [{ uid, date: '2027-01-06' }] : []),
    ...(chance(0.2) ? [{ uid, date: '2027-01-10', weekend: true, talk: true }] : []),
  ]);
  return { users, rows, outgoing, history };
}

type Scenario = ReturnType<typeof scenario>;
type Seat = { row: HospitalityPlanningRow; role: HospitalityRoleKey };

/** Reglas escritas aparte del motor, para no comprobarlo contra si mismo. */
function brokenRule({ users, outgoing, history }: Scenario, rows: HospitalityPlanningRow[], { row, role }: Seat, uid: string) {
  const user = users.find((entry) => entry.uid === uid)!;
  const month = row.meetingDate.slice(0, 7);
  const used = (within: string) => rows.filter(({ meetingDate }) => meetingDate.startsWith(within))
    .reduce((total, entry) => total + Object.values(entry.assignments).filter((value) => value === uid).length, 0);
  if (!user.isActive || !user.participation) return 'inactivo o sin perfil';
  if (user.participation.exhausted || !isEligibleForHospitalityRole(user, role, row.meetingType)) return 'sin autorización';
  if (row.unavailable?.has(uid)) return 'ausente';
  if (row.chairmanUserId && (uid === row.chairmanUserId) !== (role === 'chairman')) return 'preside';
  if (role.startsWith('microphone') && row.program?.readers.has(uid)) return 'lee';
  if (role.startsWith('attendant') && row.program?.opening.has(uid)) return 'parte al inicio';
  if (Object.values(row.assignments).filter((value) => value === uid).length > 1) return 'dos puestos';
  if (row.meetingType === 'weekend' && outgoing[row.meetingDate].has(uid)) return 'sale a discursar';
  if (user.participation.once && used('') > 1) return 'participación única';
  const past = history.filter((entry) => entry.uid === uid && !entry.talk && entry.date.startsWith(month)).length;
  return used(month) + past > user.participation.monthlyLimit ? 'máximo mensual' : undefined;
}

const place = (rows: HospitalityPlanningRow[], { row, role }: Seat, uid: string) =>
  rows.map((entry) => entry.meetingId === row.meetingId ? { ...entry, assignments: { ...entry.assignments, [role]: uid } } : entry);
const seatsOf = (rows: HospitalityPlanningRow[]): Seat[] => rows.flatMap((row) => roleKeysFor(row).map((role) => ({ row, role })));
const canTake = (data: Scenario, rows: HospitalityPlanningRow[], seat: Seat, uid: string) => {
  const next = place(rows, seat, uid);
  return !brokenRule(data, next, { role: seat.role, row: next.find(({ meetingId }) => meetingId === seat.row.meetingId)! }, uid);
};

const seeds = Array.from({ length: 400 }, (_, index) => index + 1);
const planned = seeds.map((seed) => {
  const data = scenario(seed);
  const filled = markAutomatic(data.rows, fillHospitalityVacancies(data.rows, data.users, OPTIONAL, data.outgoing, data.history));
  return { seed, data, filled };
});

describe('planificador con cobertura suficiente e insuficiente', () => {
  it('los escenarios incluyen listas completas y con vacantes', () => {
    const complete = planned.filter(({ filled }) => seatsOf(filled).every(({ row, role }) => row.assignments[role])).length;
    expect(complete).toBeGreaterThan(20);
    expect(planned.length - complete).toBeGreaterThan(100);
  });

  it('nunca incumple una regla para llenar un puesto y conserva lo elegido a mano', () => {
    const problems = planned.flatMap(({ seed, data, filled }) => seatsOf(filled).flatMap(({ row, role }) => {
      const uid = row.assignments[role];
      const manual = data.rows.find(({ meetingId }) => meetingId === row.meetingId)!.assignments[role];
      if (manual) return manual === uid ? [] : [`${seed}: cambió ${role}`];
      const rule = uid && brokenRule(data, filled, { row, role }, uid);
      return rule ? [`${seed}: ${role} ${rule}`] : [];
    }));
    expect(problems).toEqual([]);
  });

  it('no deja vacío un puesto que alguien libre podía cubrir', () => {
    const missed = planned.flatMap(({ seed, data, filled }) => seatsOf(filled)
      .filter(({ row, role }) => !row.assignments[role])
      .filter((seat) => data.users.some(({ uid }) => canTake(data, filled, seat, uid)))
      .map(({ row, role }) => `${seed}: ${row.meetingId} ${role}`));
    expect(missed).toEqual([]);
  });

  it('rehacer solo lo automático da el mismo resultado', () => {
    for (const { data, filled } of planned.slice(0, 100)) {
      const redone = fillHospitalityVacancies(clearAutomatic(filled), data.users, OPTIONAL, data.outgoing, data.history);
      expect(redone.map(({ assignments }) => ({ ...assignments }))).toEqual(filled.map(({ assignments }) => ({ ...assignments })));
    }
  });

  it('cada motivo mostrado es cierto', () => {
    const problems = planned.flatMap(({ seed, data, filled }) => {
      const params = { rows: filled, users: data.users, outgoing: data.outgoing, history: data.history, roleKeysFor };
      const choices = explainAutomaticChoices(params);
      const automatic = seatsOf(filled).filter(({ row, role }) => row.automatic?.[role] && row.assignments[role]);
      expect(choices.size).toBe(automatic.length);
      return automatic.flatMap((seat) => {
        const { reason, candidateCount } = choices.get(choiceKey(seat.row.meetingId, seat.role))!;
        if (reason === 'outdated') return [`${seed}: ${seat.role} recién propuesto y "desactualizado"`];
        // Si alguien más cabe incluso en la lista final, no era el único.
        const uid = seat.row.assignments[seat.role]!;
        const freed = filled.map((row) => row.meetingId === seat.row.meetingId
          ? { ...row, assignments: { ...row.assignments, [seat.role]: undefined } } : row);
        const alternative = data.users.some((user) => user.uid !== uid && canTake(data, freed, seat, user.uid));
        return reason === 'onlyCandidate' && (alternative || candidateCount !== 1) ? [`${seed}: ${seat.role} no era el único`] : [];
      });
    });
    expect(problems).toEqual([]);
  });

  it('dice que hay personas disponibles solo cuando alguien puede cubrir el puesto', () => {
    const problems = planned.flatMap(({ seed, data, filled }) => [filled, clearAutomatic(filled)].flatMap((rows) =>
      explainHospitalityVacancies({ rows, users: data.users, outgoing: data.outgoing, history: data.history, roleKeysFor })
        .flatMap(({ meetingId, roleKey, reason }) => {
          const seat = { row: rows.find((row) => row.meetingId === meetingId)!, role: roleKey };
          const free = data.users.some(({ uid }) => canTake(data, rows, seat, uid));
          return free === (reason === 'available') ? [] : [`${seed}: ${roleKey} ${reason} libre=${free}`];
        })));
    expect(problems).toEqual([]);
  });

  it('el motivo de una vacante describe a todas las personas que seguían siendo opción', () => {
    const STAGES = ['participationLimit', 'unavailable', 'meetingConflict', 'outgoingTalk'];
    const stageOf = (rule: string | undefined) => rule === 'máximo mensual' || rule === 'participación única' ? 0
      : rule === 'ausente' ? 1 : rule === 'sale a discursar' ? 3 : 2;
    const seen = new Set<string>();
    const problems = planned.flatMap(({ seed, data, filled }) =>
      explainHospitalityVacancies({ rows: filled, users: data.users, outgoing: data.outgoing, history: data.history, roleKeysFor })
        .flatMap(({ meetingId, roleKey, reason }) => {
          seen.add(reason);
          const row = filled.find((entry) => entry.meetingId === meetingId)!;
          const authorized = data.users.filter((user) => user.isActive && user.participation
            && isEligibleForHospitalityRole(user, roleKey, row.meetingType));
          if (!authorized.length || reason === 'noAuthorized') return authorized.length || reason !== 'noAuthorized' ? [`${seed}: ${roleKey} ${reason}`] : [];
          // Etapa en la que cae cada persona, con las reglas de esta prueba y en el orden que promete el diagnóstico.
          const stages = authorized.map(({ uid, participation }) => {
            const next = place(filled, { row, role: roleKey }, uid);
            const seat = { role: roleKey, row: next.find((entry) => entry.meetingId === meetingId)! };
            const limited = brokenRule({ ...data, outgoing: Object.fromEntries(DATES.map((date) => [date, new Set<string>()])) },
              next.map((entry) => ({ ...entry, unavailable: undefined, program: undefined })),
              { ...seat, row: { ...seat.row, unavailable: undefined, program: undefined, chairmanUserId: undefined, assignments: {} } }, uid);
            return participation!.exhausted || limited ? 0 : stageOf(brokenRule(data, next, seat, uid));
          });
          const last = STAGES[Math.max(...stages)];
          return last === reason ? [] : [`${seed}: ${roleKey} dice ${reason} y era ${last}`];
        }));
    expect(problems).toEqual([]);
    expect([...seen].sort()).toEqual(['meetingConflict', 'noAuthorized', 'outgoingTalk', 'participationLimit', 'unavailable']);
  });
});

it('con personas iguales y suficientes, la carga del mes difiere a lo más en uno', () => {
  const users = Array.from({ length: 13 }, (_, index) => ({
    uid: `p${index}`, isActive: true, isElder: true, participation: { roles: ROLES, monthlyLimit: 31 },
  })) as unknown as ActiveCongregationUser[];
  const filled = fillHospitalityVacancies(scenario(1).rows.map((row) => ({
    ...row, assignments: {}, unavailable: undefined, program: undefined, chairmanUserId: undefined,
  })), users, OPTIONAL, {}, []);
  const january = filled.filter(({ meetingDate }) => meetingDate.startsWith('2027-01')).flatMap(({ assignments }) => Object.values(assignments));
  const loads = users.map(({ uid }) => january.filter((value) => value === uid).length);
  expect(Math.max(...loads) - Math.min(...loads)).toBeLessThanOrEqual(1);
});
