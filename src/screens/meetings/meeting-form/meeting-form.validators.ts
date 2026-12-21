import { MeetingProgramSection } from '@/src/types/meeting/program';

import { normalizeText } from './meeting-form.mapper';

export interface MeetingFormErrors {
  title?: string;
}

export interface PublishPanelItem {
  id: string;
  message: string;
}

export const toPanelItems = (messages: string[]): PublishPanelItem[] =>
  Array.from(new Set(messages.filter((item) => normalizeText(item))))
    .map((message) => message
      .replace('La reunion debe tener tipo.', 'Elige el tipo de reunion antes de publicar.')
      .replace('La reunion debe pertenecer a una congregacion valida.', 'No se encontro una congregacion valida para esta reunion.')
      .replace('La reunion debe tener una fecha valida.', 'Elige una fecha valida para la reunion.')
      .replace('La reunion debe incluir al menos una seccion.', 'Agrega al menos una seccion al programa.'))
    .map((message, index) => ({ id: `${index}-${message}`, message }));

export const validateMeetingTopLevel = (title: string): MeetingFormErrors => {
  const nextErrors: MeetingFormErrors = {};

  if (!normalizeText(title)) {
    nextErrors.title = 'El titulo es obligatorio.';
  }

  return nextErrors;
};

export const collectMissingAssignmentLabels = (sections: MeetingProgramSection[]): string[] => {
  const missing: string[] = [];

  sections
    .filter((section) => section.isEnabled !== false)
    .forEach((section) => {
      if (section.assignments.length === 0) {
        missing.push(`${section.title || 'Seccion sin nombre'}: falta agregar al menos una parte.`);
      }

      section.assignments.forEach((assignment) => {
        if (!normalizeText(assignment.title)) {
          missing.push(`${section.title || 'Seccion sin nombre'}: falta el titulo de una parte.`);
        }

        if (assignment.assignmentScope !== 'internal') {
          return;
        }

        assignment.assignees.forEach((assignee) => {
          if (assignee.assigneeType !== 'registeredUser' || !normalizeText(assignee.assigneeUserId ?? '')) {
            missing.push(`${assignment.title || section.title}: falta seleccionar un usuario.`);
          }
        });
      });
    });

  return Array.from(new Set(missing));
};

export const collectControlledFieldLabels = (sections: MeetingProgramSection[]): string[] =>
  Array.from(
    new Set(
      sections.flatMap((section) =>
        section.assignments
          .filter((assignment) => assignment.lockedFromMeetingEditor === true)
          .map((assignment) => `${section.title}: ${assignment.roleLabel ?? assignment.title}`)
      )
    )
  );
