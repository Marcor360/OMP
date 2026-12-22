import { useState } from 'react';

import {
  collectAssigneeIds,
  proposeMeetingParts,
  type MeetingPartsProposal,
} from '@/src/modules/assignments/utils/meeting-parts-proposal';
import { getMeetingPartsHistory } from '@/src/services/meetings/meeting-parts-history-service';
import type { ActiveCongregationUser } from '@/src/services/users/active-users-service';
import type { MeetingProgramSection } from '@/src/types/meeting/program';
import { formatDateKey } from '@/src/utils/dates/date-key';
import { formatFirestoreError } from '@/src/utils/errors/errors';

interface MeetingPartsProposalParams {
  congregationId?: string | null;
  meetingId?: string;
  meetingDate: Date;
  /** Programa que se esta editando. */
  sections: MeetingProgramSection[];
  /** Programa cargado: el editor de fin de semana no muestra todas sus secciones. */
  storedSections: MeetingProgramSection[];
  chairmanUserId?: string;
  users: ActiveCongregationUser[];
  blockedUserIds: ReadonlySet<string>;
  onApply: (sections: MeetingProgramSection[]) => void;
}

/** El editor debe quedar bloqueado mientras `proposing` es true para no perder cambios. */
export const useMeetingPartsProposal = (params: MeetingPartsProposalParams) => {
  const [proposing, setProposing] = useState(false);
  const [result, setResult] = useState<Pick<MeetingPartsProposal, 'filled' | 'vacancies'>>();
  const [error, setError] = useState<string>();

  const propose = async () => {
    const { congregationId, meetingId, meetingDate, sections } = params;
    if (proposing || !congregationId || !meetingId) return;
    setProposing(true);
    setError(undefined);
    setResult(undefined);
    try {
      const history = await getMeetingPartsHistory({ congregationId, meetingId, meetingDate });
      const editedKeys = new Set(sections.map((section) => section.sectionKey));
      const { sections: proposed, filled, vacancies } = proposeMeetingParts({
        sections,
        users: params.users,
        meetingDate: formatDateKey(meetingDate),
        history,
        unavailableUserIds: new Set([
          ...params.blockedUserIds,
          ...(params.chairmanUserId ? [params.chairmanUserId] : []),
          ...collectAssigneeIds(params.storedSections.filter((section) => !editedKeys.has(section.sectionKey))),
        ]),
      });
      if (filled > 0) params.onApply(proposed);
      setResult({ filled, vacancies });
    } catch (cause) {
      setError(formatFirestoreError(cause));
    } finally {
      setProposing(false);
    }
  };

  return { proposing, result, error, propose };
};
