/**
 * Contrato de la carga masiva de usuarios. PURO: lo comparten la app (que lee
 * y escribe el Excel) y las Functions (que comparan, validan y aplican).
 */
import type { MeetingPart } from './meeting-parts';

export const MAX_IMPORT_ENTRIES = 1000;
/** Filas por llamada al aplicar: cada una puede crear una cuenta en Auth. */
export const IMPORT_CHUNK_SIZE = 20;
export const MIN_IMPORT_PASSWORD_LENGTH = 6;

export const importStatuses = ['active', 'inactive', 'delete'] as const;
export const importRoles = ['admin', 'supervisor', 'user'] as const;
export const importGenders = ['masculino', 'femenino'] as const;
export const importAppointments = ['none', 'elder', 'ministerialServant'] as const;
export const importPioneers = ['none', 'regular', 'auxiliary'] as const;
/** Presidir se separa por reunion; el resto coincide con participationRoles. */
export const importParticipations = [
  'chairmanMidweek', 'chairmanWeekend', 'microphone', 'attendant', 'audioVideo', 'watchtowerReader',
  'midweekBibleStudyReader', 'speaker', 'cleaning',
] as const;

export type ImportParticipation = typeof importParticipations[number];

export interface UserImportRow {
  status: typeof importStatuses[number];
  firstName: string;
  middleName: string;
  lastName: string;
  secondLastName: string;
  phone: string;
  gender: '' | typeof importGenders[number];
  role: typeof importRoles[number];
  appointment: typeof importAppointments[number];
  pioneer: typeof importPioneers[number];
  /** Cargos como `posicion:departamento`, igual que serviceAssignmentKeys. El primero es el principal. */
  functions: string[];
  /** Listas de acomodadores. null: el usuario aun no tiene perfil de participacion. */
  monthlyLimit: number | null;
  once: boolean;
  participation: ImportParticipation[];
  /** ALWAYS_MONTHLY_LIMIT: sin tope. */
  outgoingTalksLimit: number;
  meetingPartsLimit: number;
  meetingParts: MeetingPart[];
}

export type UserImportField = keyof UserImportRow;

export interface UserImportEntry {
  /** Fila del Excel, para que el administrador la encuentre. */
  line: number;
  uid?: string;
  password?: string;
  row: UserImportRow;
  /** Datos de la persona cuando se descargo la plantilla: solo se aplica lo que se edito desde entonces. */
  base?: UserImportRow;
}

export type UserImportErrorCode =
  | 'required' | 'invalidValue' | 'duplicateId' | 'unknownId' | 'protectedAccount' | 'ownAccount' | 'conflict'
  | 'passwordExisting' | 'passwordShort' | 'deleteNew' | 'duplicateUser' | 'duplicateInFile' | 'adminElderRequired'
  | 'coordinatorSecretary' | 'functionTaken' | 'functionSwap' | 'limitRequired' | 'partRequiresAppointment'
  | 'deleteNotConfirmed';

export interface UserImportIssue {
  code: UserImportErrorCode;
  field?: UserImportField | 'uid' | 'password';
  value?: string;
}

export interface UserImportChange {
  field: UserImportField;
  from: UserImportRow[UserImportField];
  to: UserImportRow[UserImportField];
}

export interface UserImportItem {
  line: number;
  uid?: string;
  name: string;
  action: 'create' | 'update' | 'delete' | 'unchanged';
  changes: UserImportChange[];
  errors: UserImportIssue[];
  /** Persona existente con un nombre parecido. No impide aplicar. */
  similarTo?: string;
}

export interface UserImportTemplate {
  congregationId: string;
  users: { uid: string; row: UserImportRow }[];
}

export interface UserImportPreview {
  /** En el orden en que deben aplicarse. */
  items: UserImportItem[];
  seats: { active: number; after: number; limit: number };
}

export interface UserImportResult {
  line: number;
  name: string;
  action: UserImportItem['action'];
  ok: boolean;
  /** Correo generado para un usuario nuevo. */
  email?: string;
  errors?: UserImportIssue[];
  /** Mensaje de Functions; la app lo traduce con su catalogo de errores. */
  message?: string;
}

export const importRowName = (row: Pick<UserImportRow, 'firstName' | 'middleName' | 'lastName' | 'secondLastName'>): string =>
  [row.firstName, row.middleName, row.lastName, row.secondLastName].filter(Boolean).join(' ');
