import { translate } from '@/src/i18n/translate';
import type { AttendantItem } from '@/src/modules/printing/templates/attendants';
import type { CleaningTurn } from '@/src/modules/printing/templates/cleaning';
import type { MidweekProgram } from '@/src/modules/printing/templates/midweek';
import type { PrintedOrgChart } from '@/src/modules/printing/templates/org-chart';
import type { PrintedGroup } from '@/src/modules/printing/templates/preaching-groups';
import type { DatedPrintContext, PrintContext, PrintEvent } from '@/src/modules/printing/types/printing.types';
import { formatPrintPeriod, getPrintPeriod, type PrintMonthCount } from '@/src/modules/printing/utils/print-period';
import { formatDateKey } from '@/src/utils/dates/date-key';

/** Personas inventadas: ninguna corresponde a alguien real. */
const FIRST = ['Andrés', 'Bruno', 'Ciro', 'Darío', 'Efraín', 'Fabio', 'Gael', 'Hilario', 'Íñigo', 'Joel', 'Kevin', 'Leandro'];
const LAST = ['Arboleda', 'Barranco', 'Cordillera', 'Desierto', 'Estero', 'Fuentes', 'Glaciar'];
export const personName = (index: number): string => `${FIRST[index % FIRST.length]} ${LAST[index % LAST.length]}`;

const FIRST_MONTH = new Date(2027, 0, 1);

export const printContext: PrintContext = {
  congregationName: 'Congregación Ejemplo',
  language: 'es',
  locale: 'es-MX',
  t: (key, vars) => translate('es', key, vars),
};

export const datedContext = (months: PrintMonthCount): DatedPrintContext => ({
  ...printContext, months, periodLabel: formatPrintPeriod(getPrintPeriod(FIRST_MONTH, months), 'es-MX'),
});

export const assembly: PrintEvent = { title: 'Asamblea de circuito', startKey: '2027-01-16', endKey: '2027-01-17' };

type Meeting = { dateKey: string; isWeekend: boolean };

/** Miércoles y sábados del periodo, menos la semana de asamblea. */
const getMeetings = (months: PrintMonthCount): Meeting[] => {
  const { startDate, endDate } = getPrintPeriod(FIRST_MONTH, months);
  const meetings: Meeting[] = [];
  for (const day = new Date(startDate); day <= endDate; day.setDate(day.getDate() + 1)) {
    const dateKey = formatDateKey(day);
    if ([3, 6].includes(day.getDay()) && (dateKey < '2027-01-11' || dateKey > '2027-01-17')) {
      meetings.push({ dateKey, isWeekend: day.getDay() === 6 });
    }
  }
  return meetings;
};

export const attendantItems = (months: PrintMonthCount): AttendantItem[] =>
  getMeetings(months).flatMap(({ dateKey, isWeekend }, index) => {
    const roles = [
      ...(isWeekend ? ['chairman', 'watchtowerReader'] as const : ['midweekBibleStudyReader'] as const),
      'attendantAuditorium', 'attendantDoor', 'microphoneOne', 'microphoneTwo',
    ] as const;
    return roles.map((roleKey, role) => ({
      meetingDate: dateKey, meetingType: isWeekend ? 'weekend' : 'midweek', roleKey,
      userNameSnapshot: personName(index * 7 + role),
    }));
  });

export const cleaningTurns = (months: PrintMonthCount): CleaningTurn[] =>
  getMeetings(months).map((meeting, index) => ({
    ...meeting,
    groupName: `Grupo ${(index % 4) + 1}`,
    members: Array.from({ length: 5 }, (_, member) => personName((index % 4) * 5 + member)),
  }));

const names = (...indexes: number[]): string[] => indexes.map(personName);

export const midweekPrograms = (months: PrintMonthCount): MidweekProgram[] =>
  getMeetings(months).filter(({ isWeekend }) => !isWeekend).map(({ dateKey }, week) => ({
    dateKey,
    bibleReading: `Isaías ${week * 2 + 1}, ${week * 2 + 2}`,
    chairman: personName(week),
    openingSong: String(week + 11),
    middleSong: String(week + 41),
    closingSong: String(week + 71),
    openingPrayer: personName(week + 1),
    closingPrayer: personName(week + 2),
    sections: [
      { key: 'treasuresOfTheBible', title: 'TESOROS DE LA BIBLIA', parts: [
        { title: 'Dios cuida a quienes le son leales', minutes: 10, people: names(week + 3), isNumbered: true },
        { title: 'Busquemos perlas escondidas', minutes: 10, people: names(week + 4), isNumbered: true },
        { title: 'Lectura de la Biblia', minutes: 4, people: names(week + 5), isNumbered: true },
      ] },
      { key: 'applyYourselfToTheFieldMinistry', title: 'SEAMOS MEJORES MAESTROS', parts: [
        { title: 'Empecemos conversaciones', minutes: 3, people: names(week + 6, week + 7), isNumbered: true },
        { title: 'Hagamos revisitas', minutes: 4, people: names(week + 8, week + 9), isNumbered: true },
        { title: 'Expliquemos nuestras creencias', minutes: 5, people: names(week + 10, week + 11), isNumbered: true },
      ] },
      { key: 'livingAsChristians', title: 'NUESTRA VIDA CRISTIANA', parts: [
        { title: 'Necesidades de la congregación', minutes: 15, people: names(week + 12), isNumbered: true },
        { title: 'Estudio bíblico de la congregación', role: 'Conductor', minutes: 30, people: names(week + 13), isNumbered: true },
        { title: 'Lector', role: 'Lector', people: names(week + 14), isNumbered: false },
      ] },
    ],
  }));

export const preachingGroups = (count: number, members = 18): PrintedGroup[] =>
  Array.from({ length: count }, (_, group) => ({
    name: `Grupo ${group + 1}`,
    superintendent: personName(group * 5),
    assistant: personName(group * 5 + 1),
    members: Array.from({ length: members }, (__, member) => personName(group * 11 + member + 2)),
  }));

const AREAS = ['Predicación', 'Territorios', 'Discursos públicos', 'Limpieza', 'Acomodadores y micrófonos', 'Audio y video', 'Literatura', 'Mantenimiento', 'Tesorería'];

export const orgChart: PrintedOrgChart = {
  leaders: [
    { title: 'Coordinador', managers: names(0), helpers: [] },
    { title: 'Secretario', managers: names(1), helpers: [] },
  ],
  areas: AREAS.map((title, index) => ({ title, managers: names(index + 2), helpers: index % 3 ? names(index + 20) : [] })),
  groups: preachingGroups(4),
};
