/**
 * Partes de la reunion que se autorizan persona por persona en su perfil.
 * PURO: lo usan la administracion de usuarios (servidor) y la propuesta (app).
 *
 * La autorizacion es explicita: no se deduce del rol del sistema ni del
 * privilegio. Las partes que se dirigen exigen ademas ser anciano o siervo
 * ministerial. Presidente y lectores siguen en participation (hospitalidad).
 */
export const meetingParts = [
  'treasures', 'bibleReading', 'ministry', 'living', 'congregationStudy', 'publicTalk', 'watchtowerConductor',
] as const;
export type MeetingPart = typeof meetingParts[number];

const OPEN_PARTS: readonly MeetingPart[] = ['bibleReading', 'ministry'];

/** Solo un anciano o siervo ministerial puede dirigir la parte. */
export const requiresElderOrServant = (part: MeetingPart): boolean => !OPEN_PARTS.includes(part);

const isMeetingPart = (value: unknown): value is MeetingPart =>
  (meetingParts as readonly unknown[]).includes(value);

/** undefined si el valor no es una lista de partes conocidas. */
export function readMeetingParts(value: unknown): MeetingPart[] | undefined {
  return Array.isArray(value) && value.every(isMeetingPart) ? [...new Set(value)] : undefined;
}

const comparable = (value: string | undefined): string =>
  (value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

/** Parte que corresponde a una asignacion del programa, o undefined si no se propone a nadie. */
export function resolveMeetingPart(
  assignment: { sectionKey: string; title?: string; roleLabel?: string }
): MeetingPart | undefined {
  const { sectionKey } = assignment;
  const title = comparable(assignment.title);
  const role = comparable(assignment.roleLabel);
  if (/^(cancion|cantico|oracion|song|prayer|palabras de|opening comments|concluding comments)\b/.test(title)) return undefined;

  if (sectionKey === 'treasuresOfTheBible') {
    return /\b(lectura|reading)\b/.test(title) ? 'bibleReading' : 'treasures';
  }
  if (sectionKey === 'applyYourselfToTheFieldMinistry') return 'ministry';
  if (sectionKey === 'livingAsChristians') {
    if (/^(lector|reader)\b/.test(title) || /^(lector|reader)\b/.test(role)) return undefined;
    return /estudio biblico|bible study/.test(title) ? 'congregationStudy' : 'living';
  }
  if (/^publicTalk(__\d+)?$/.test(sectionKey)) {
    return /discursante|speaker/.test(`${title} ${role}`) ? 'publicTalk' : undefined;
  }
  if (/^weekendAssignments(__\d+)?$/.test(sectionKey)) {
    return /conductor/.test(`${title} ${role}`) ? 'watchtowerConductor' : undefined;
  }
  return undefined;
}
