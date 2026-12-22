import type { AppTranslationKey, I18nContextType } from '@/src/i18n/index';
import { MeetingProgramSection } from '@/src/types/meeting/program';

import { normalizeText } from './meeting-form.mapper';

type Translate = I18nContextType['t'];

const PUBLISH_MESSAGE_KEYS: Record<string, AppTranslationKey> = {
  'La reunion debe tener tipo.': 'meetings.editor.publish.type',
  'La reunion debe pertenecer a una congregacion valida.': 'meetings.editor.publish.congregation',
  'La reunion debe tener una fecha valida.': 'meetings.editor.publish.date',
  'La reunion debe incluir al menos una seccion.': 'meetings.editor.publish.section',
};

export interface MeetingFormErrors {
  title?: string;
}

export interface PublishPanelItem {
  id: string;
  message: string;
}

export const toPanelItems = (messages: string[], t: Translate): PublishPanelItem[] =>
  Array.from(new Set(messages.filter((item) => normalizeText(item))))
    .map((message) => (PUBLISH_MESSAGE_KEYS[message] ? t(PUBLISH_MESSAGE_KEYS[message]) : message))
    .map((message, index) => ({ id: `${index}-${message}`, message }));

export const validateMeetingTopLevel = (title: string, t: Translate): MeetingFormErrors => {
  const nextErrors: MeetingFormErrors = {};

  if (!normalizeText(title)) {
    nextErrors.title = t('meetings.editor.titleRequired');
  }

  return nextErrors;
};

export const collectMissingAssignmentLabels = (sections: MeetingProgramSection[], t: Translate): string[] => {
  const missing: string[] = [];

  sections
    .filter((section) => section.isEnabled !== false)
    .forEach((section) => {
      const sectionTitle = section.title || t('meetings.editor.unnamedSection');
      if (section.assignments.length === 0) {
        missing.push(t('meetings.editor.missingPart', { section: sectionTitle }));
      }

      section.assignments.forEach((assignment) => {
        if (!normalizeText(assignment.title)) {
          missing.push(t('meetings.editor.missingPartTitle', { section: sectionTitle }));
        }

        if (assignment.assignmentScope !== 'internal') {
          return;
        }

        assignment.assignees.forEach((assignee) => {
          if (assignee.assigneeType !== 'registeredUser' || !normalizeText(assignee.assigneeUserId ?? '')) {
            missing.push(t('meetings.editor.missingUser', { section: assignment.title || sectionTitle }));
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
