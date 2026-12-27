import type { MidweekProgram } from '@/src/modules/printing/templates/midweek';
import type { PrintContext } from '@/src/modules/printing/types/printing.types';

export type MidweekRow = {
  /** Hora de inicio; solo si se conoce la hora de la reunión y lo que dura todo lo anterior. */
  time?: string;
  number?: number;
  isSong?: boolean;
  title: string;
  minutes?: number;
  /** Se muestra antes del nombre: presidente, oración, conductor, lector. */
  role?: string;
  /** Vacío deja una línea para escribir; `undefined` es una fila sin asignado. */
  people?: readonly string[];
};
export type MidweekBlock = { key: string; title?: string; rows: readonly MidweekRow[] };

const START_TIME = /^(\d{1,2}):([0-5]\d)$/;
const LIVING_AS_CHRISTIANS = 'livingAsChristians';
const FIELD_MINISTRY = 'applyYourselfToTheFieldMinistry';
const BIBLE_READING_POSITION = 2;

/** Minutos que ocupa lo que no guarda su duración. */
const SONG_AND_PRAYER = 5;
const INTRODUCTION = 1;
const MIDDLE_SONG = 4;
const CONCLUSION = 3;
/** El presidente da un consejo después de cada parte de estudiante. */
const COUNSEL = 1;

/** Minutos desde medianoche, o `undefined` si no es una hora válida. */
export const parseStartTime = (value: string): number | undefined => {
  const [, hours, minutes] = START_TIME.exec(value.trim()) ?? [];
  return hours && Number(hours) < 24 ? Number(hours) * 60 + Number(minutes) : undefined;
};

const formatTime = (minutes: number): string =>
  `${(Math.floor(minutes / 60) + 11) % 12 + 1}:${String(minutes % 60).padStart(2, '0')}`;

const nameOrBlank = (name: string | undefined): string[] => (name ? [name] : []);

/** El programa de una semana fila por fila, en el orden en que se presenta. */
export const buildMidweekBlocks = (
  program: MidweekProgram, startMinutes: number | undefined, t: PrintContext['t']
): MidweekBlock[] => {
  let clock = startMinutes;
  let number = 0;

  /** Sin duración ya no se sabe a qué hora empieza lo que sigue. */
  const schedule = (row: MidweekRow, duration: number | undefined): MidweekRow => {
    const time = clock === undefined ? undefined : formatTime(clock);
    clock = clock === undefined || duration === undefined ? undefined : clock + duration;
    return { ...row, time };
  };
  const song = (stored: string | undefined): Pick<MidweekRow, 'isSong' | 'title'> => ({
    isSong: true,
    title: stored && !/^\d/.test(stored) ? stored : `${t('printing.song')} ${stored ?? '______'}`,
  });
  const prayer = (stored: string | undefined, name: string | undefined): MidweekRow =>
    schedule({ ...song(stored), role: t('printing.prayer'), people: nameOrBlank(name) }, SONG_AND_PRAYER);

  const opening = [
    prayer(program.openingSong, program.openingPrayer),
    schedule({
      title: t('printing.introduction'), minutes: INTRODUCTION,
      role: t('printing.chairman'), people: nameOrBlank(program.chairman),
    }, INTRODUCTION),
  ];

  const sections = program.sections.map(({ key, title, parts }): MidweekBlock => ({
    key,
    title,
    rows: [
      ...(key === LIVING_AS_CHRISTIANS ? [schedule(song(program.middleSong), MIDDLE_SONG)] : []),
      ...parts.map((part, position): MidweekRow => {
        if (!part.isNumbered) return { title: '', role: part.role ?? part.title, people: part.people };
        number += 1;
        const isStudentPart = key === FIELD_MINISTRY || (number === position + 1 && position === BIBLE_READING_POSITION);
        return schedule(
          { number, title: part.title, minutes: part.minutes, role: part.role, people: part.people },
          part.minutes && part.minutes + (isStudentPart ? COUNSEL : 0)
        );
      }),
    ],
  }));

  const closing = [
    schedule({ title: t('printing.conclusion'), minutes: CONCLUSION }, CONCLUSION),
    prayer(program.closingSong, program.closingPrayer),
  ];
  return [{ key: 'opening', rows: opening }, ...sections, { key: 'closing', rows: closing }];
};
