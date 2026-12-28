/**
 * Programa con el que nace cada reunion.
 * PURO: lo usan el editor (app) y la creacion desde el planificador (servidor).
 */
export type MeetingSectionType = 'predefined' | 'dynamic' | 'special';
export type MeetingAssignmentScope = 'internal' | 'informational';

export type MeetingColorToken =
  | 'blue'
  | 'indigo'
  | 'orange'
  | 'red'
  | 'green'
  | 'teal'
  | 'dark';

export type SectionTemplate = {
  sectionKey: string;
  title: string;
  sectionType: MeetingSectionType;
  isRequired?: boolean;
  isEnabled: boolean;
  colorToken?: MeetingColorToken;
  assignmentTemplates: {
    title: string;
    roleLabel?: string;
    assignmentScope: MeetingAssignmentScope;
    allowCircuitOverseerOption?: boolean;
    controlledBy?: 'meetingEditor' | 'hospitalityMicrophones';
    lockedFromMeetingEditor?: boolean;
    sourceModule?: 'hospitalityMicrophones';
  }[];
};

export const MIDWEEK_SECTION_TEMPLATES: SectionTemplate[] = [
  {
    sectionKey: 'treasuresOfTheBible',
    title: 'TESOROS DE LA BIBLIA',
    sectionType: 'predefined',
    isRequired: true,
    isEnabled: true,
    colorToken: 'blue',
    assignmentTemplates: [
      { title: 'Discurso de Tesoros de la Biblia', assignmentScope: 'internal' },
      { title: 'Busquemos perlas escondidas', assignmentScope: 'internal' },
      { title: 'Lectura de la Biblia', assignmentScope: 'internal' },
    ],
  },
  {
    sectionKey: 'applyYourselfToTheFieldMinistry',
    title: 'SEAMOS MEJORES MAESTROS',
    sectionType: 'predefined',
    isRequired: true,
    isEnabled: true,
    colorToken: 'orange',
    assignmentTemplates: [
      { title: 'Parte 1', assignmentScope: 'internal' },
      { title: 'Parte 2', assignmentScope: 'internal' },
      { title: 'Parte 3', assignmentScope: 'internal' },
    ],
  },
  {
    sectionKey: 'livingAsChristians',
    title: 'NUESTRA VIDA CRISTIANA',
    sectionType: 'predefined',
    isRequired: true,
    isEnabled: true,
    colorToken: 'red',
    assignmentTemplates: [
      { title: 'Parte principal', assignmentScope: 'internal' },
      {
        title: 'Estudio biblico de la congregacion',
        roleLabel: 'Conductor',
        assignmentScope: 'internal',
      },
      {
        title: 'Lector',
        roleLabel: 'Lector',
        assignmentScope: 'internal',
        controlledBy: 'hospitalityMicrophones',
        lockedFromMeetingEditor: true,
        sourceModule: 'hospitalityMicrophones',
      },
    ],
  },
];

/** Título de la plantilla mientras el discurso público no tiene tema. */
export const UNSET_TALK_TITLE = 'Titulo del discurso';

/** Título que pone el servidor cuando una asignación llega sin él. */
export const fallbackAssignmentTitle = (index: number): string => `Asignacion ${index + 1}`;

/** Un tema vacío o con un título provisional todavía no está escrito. */
export const isUnsetTopic = (title: string | undefined): boolean => {
  const topic = title?.trim();
  return !topic || topic === UNSET_TALK_TITLE || /^Asignacion \d+$/.test(topic);
};

export const WEEKEND_SECTION_TEMPLATES: SectionTemplate[] = [
  {
    sectionKey: 'publicTalk',
    title: 'DISCURSO PUBLICO',
    sectionType: 'predefined',
    isRequired: true,
    isEnabled: true,
    colorToken: 'blue',
    assignmentTemplates: [
      { title: UNSET_TALK_TITLE, assignmentScope: 'informational' },
      {
        title: 'Discursante',
        roleLabel: 'Discursante',
        assignmentScope: 'informational',
      },
      { title: 'Congregacion', assignmentScope: 'informational' },
    ],
  },
  {
    sectionKey: 'weekendAssignments',
    title: 'ESTUDIO DE LA ATALAYA',
    sectionType: 'predefined',
    isRequired: true,
    isEnabled: true,
    colorToken: 'indigo',
    assignmentTemplates: [
      {
        title: 'Conductor del Estudio de la Atalaya',
        roleLabel: 'Conductor',
        assignmentScope: 'internal',
      },
      {
        title: 'Lector del Estudio de la Atalaya',
        roleLabel: 'Lector',
        assignmentScope: 'internal',
        controlledBy: 'hospitalityMicrophones',
        lockedFromMeetingEditor: true,
        sourceModule: 'hospitalityMicrophones',
      },
    ],
  },
];

/** Secciones listas para guardar, sin personas y con claves estables. */
export const buildProgramSections = (meetingType: 'midweek' | 'weekend') =>
  (meetingType === 'midweek' ? MIDWEEK_SECTION_TEMPLATES : WEEKEND_SECTION_TEMPLATES)
    .map(({ assignmentTemplates, ...section }, order) => ({
      ...section,
      order,
      assignments: assignmentTemplates.map((assignment, index) => ({
        ...assignment,
        assignmentKey: `${section.sectionKey}-${index + 1}`,
        sectionKey: section.sectionKey,
        assignees: [],
      })),
    }));
