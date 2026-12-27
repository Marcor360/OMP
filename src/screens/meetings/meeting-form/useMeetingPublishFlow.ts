import { useI18n } from '@/src/i18n/index';
import { isFirebaseErrorCode } from '@/src/lib/firebase/errors';
import { retryMeetingCleaningSync } from '@/src/services/meetings/manager-meetings-service';
import { createMeeting, updateMeeting } from '@/src/services/meetings/meetings-service';
import { Meeting, UpdateMeetingDTO } from '@/src/types/meeting';
import { MeetingProgramSection, MeetingProgramType } from '@/src/types/meeting/program';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { showAlert } from '@/src/utils/ui/alerts';

import {
  CleaningSelectionMode,
  FormStepKey,
  MidweekDetails,
  Mode,
  SaveIntent,
  buildMeetingPayload,
  normalizeText,
} from './meeting-form.mapper';
import { MeetingFormErrors } from './meeting-form.validators';
import { getErrorText } from '@/src/utils/errors/error-text';

type MeetingPublishFlowProps = {
  mode: Mode;
  id?: string;
  expectedUpdatedAt?: Meeting['updatedAt'];
  onConflict: () => void;
  congregationId: string | null;
  uid: string | null;
  authUid?: string | null;
  authEmail?: string | null;
  appUserDisplayName?: string | null;
  meetingType: MeetingProgramType;
  title: string;
  description: string;
  selectedWeekLabel: string;
  location: string;
  meetingUrl: string;
  notes: string;
  midweekDetails: MidweekDetails;
  effectiveSections: MeetingProgramSection[];
  cleaningSelectionMode: CleaningSelectionMode;
  selectedCleaningGroups: { id: string; name: string }[];
  resolvedMeetingDate: Date;
  savingIntent: SaveIntent | null;
  validateTopLevel: () => {
    errors: MeetingFormErrors;
    isValid: boolean;
    startDate?: Date;
    endDate?: Date;
  };
  setCurrentStep: (step: FormStepKey) => void;
  setSavingIntent: (intent: SaveIntent | null) => void;
  setSaveError: (message: string | null) => void;
  showPanelErrors: (messages: string[]) => void;
  clearPanelErrors: () => void;
  scrollToTop: () => void;
  replaceRoute: (href: string) => void;
};

export const useMeetingPublishFlow = ({
  mode,
  id,
  expectedUpdatedAt,
  onConflict,
  congregationId,
  uid,
  authUid,
  authEmail,
  appUserDisplayName,
  meetingType,
  title,
  description,
  selectedWeekLabel,
  location,
  meetingUrl,
  notes,
  midweekDetails,
  effectiveSections,
  cleaningSelectionMode,
  selectedCleaningGroups,
  resolvedMeetingDate,
  savingIntent,
  validateTopLevel,
  setCurrentStep,
  setSavingIntent,
  setSaveError,
  showPanelErrors,
  clearPanelErrors,
  scrollToTop,
  replaceRoute,
}: MeetingPublishFlowProps) => {
  const { t } = useI18n();
  const persistMeeting = async (intent: SaveIntent): Promise<string | null> => {
    if (!congregationId) {
      showPanelErrors([getErrorText('SES-004')]);
      return null;
    }

    const validation = validateTopLevel();
    if (!validation.isValid || !validation.startDate || !validation.endDate) {
      showPanelErrors([getErrorText('REU-017')]);
      setCurrentStep('basic');
      return null;
    }

    const actorUid = normalizeText(authUid ?? uid ?? '');
    if (!actorUid) {
      showPanelErrors([getErrorText('SES-001')]);
      return null;
    }

    const payload = buildMeetingPayload({
      mode,
      intent,
      startDate: validation.startDate,
      endDate: validation.endDate,
      actorUid,
      resolvedMeetingDate,
      title,
      description,
      meetingType,
      selectedWeekLabel,
      location,
      meetingUrl,
      notes,
      midweekDetails,
      effectiveSections,
      cleaningSelectionMode,
      selectedCleaningGroups,
    });

    if (mode === 'create') {
      return createMeeting(
        congregationId,
        payload,
        actorUid,
        appUserDisplayName ?? authEmail ?? 'Usuario'
      );
    }

    if (!id) return null;

    const updatePayload: UpdateMeetingDTO = { ...payload, updatedBy: actorUid };
    await updateMeeting(congregationId, id, updatePayload, expectedUpdatedAt);
    return id;
  };

  const handleSave = async (intent: SaveIntent) => {
    if (savingIntent !== null) return;

    setSavingIntent(intent);
    setSaveError(null);

    try {
      const meetingId = await persistMeeting(intent);
      if (!meetingId || !congregationId) {
        setSaveError(getErrorText('REU-010'));
        scrollToTop();
        return;
      }

      if (mode === 'edit' || cleaningSelectionMode !== 'none') {
        try {
          await retryMeetingCleaningSync(congregationId, meetingId);
        } catch {
          showAlert(t('meetings.cleaningSync.title'), t('meetings.cleaningSync.savedPending'));
        }
      }

      clearPanelErrors();
      replaceRoute('/(protected)/meetings/manage');
    } catch (requestError) {
      const conflict = isFirebaseErrorCode(requestError, 'aborted');
      if (conflict) onConflict();
      const message = conflict ? t('meetings.management.alert.conflict') : formatFirestoreError(requestError);
      setSaveError(message);
      showPanelErrors([message]);
    } finally {
      setSavingIntent(null);
    }
  };

  return { handleSave };
};
