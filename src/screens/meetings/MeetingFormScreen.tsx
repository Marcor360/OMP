import React, { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { getDocFromServer, Timestamp } from 'firebase/firestore';

import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { AssignmentCardEditorErrors } from '@/src/components/meetings/midweek/AssignmentCardEditor';
import { MidweekSectionEditor } from '@/src/components/meetings/midweek/MidweekSectionEditor';
import { WeekendSessionsEditor } from '@/src/components/meetings/weekend/WeekendSessionsEditor';
import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { LoadingState } from '@/src/components/common/LoadingState';
import { DatePickerModal } from '@/src/components/forms/DatePickerModal';
import { useContentColumn } from '@/src/components/layout/content-width';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { useAuth } from '@/src/context/auth-context';
import { useUser } from '@/src/context/user-context';
import { useMeetingsManagementPermission } from '@/src/hooks/use-meetings-management-permission';
import { useI18n } from '@/src/i18n/index';
import { translateActive } from '@/src/i18n/translate';
import { isFirebaseErrorCode } from '@/src/lib/firebase/errors';
import { meetingDocRef } from '@/src/lib/firebase/refs';
import { normalizeMeeting } from '@/src/services/meetings/meeting.mapper';
import { buildMeetingProgramFromMeeting } from '@/src/services/meetings/meeting-program-utils';
import { getCleaningGroups } from '@/src/modules/cleaning/services/cleaning-service';
import { CleaningGroup } from '@/src/modules/cleaning/types/cleaning-group.types';
import {
  WeekendMeetingSessionDraft,
  buildWeekendSectionsFromSessions,
  createEmptyWeekendMeetingSession,
  extractWeekendSessionsFromSections,
  withOtherWeekendSections,
} from '@/src/services/meetings/weekend-meeting-adapter';
import {
  getBlockedOutgoingTalkUserIds,
} from '@/src/modules/assignments/utils/outgoing-talks';
import { getScheduledOutgoingTalksForWeek } from '@/src/modules/assignments/services/outgoing-talks.service';
import { resolveMeetingTemplate } from '@/src/services/meetings/meeting-template';
import { getMeetingById, getMeetingsByWeek } from '@/src/services/meetings/meetings-service';
import { updateMeetingAssignmentsByManager } from '@/src/services/meetings/manager-meetings-service';
import {
  ActiveCongregationUser,
  getActiveCongregationUsers,
} from '@/src/services/users/active-users-service';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import {
} from '@/src/types/meeting';
import {
  MeetingProgramSection,
  MeetingProgramType,
  MeetingPublicationStatus,
  createDefaultSectionsForMeetingType,
  moveMeetingSection,
} from '@/src/types/meeting/program';
import { formatWeekLabel, getWeekStart, moveWeek } from '@/src/utils/dates/week-range';
import { formatDateKey, parseDateKey } from '@/src/utils/dates/date-key';
import { getOperationalDateBounds } from '@/src/utils/dates/operational-window';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { showAlert } from '@/src/utils/ui/alerts';
import { canAssignMeetingParts, canManageAssignments } from '@/src/utils/permissions/permissions';
import {
  CleaningSelectionMode,
  DEFAULT_TITLE_BY_TYPE,
  FORM_STEPS,
  FormStepKey,
  MIDWEEK_MEETING_DAY_OPTIONS,
  WEEKEND_MEETING_DAY_OPTIONS,
  buildMeetingDayChoices,
  resolveOpenMeetingDay,
  type MeetingDayChoice,
  MeetingConflictNotice,
  Mode,
  TYPE_OPTIONS,
  WeekendMeetingDay,
  MidweekMeetingDay,
  editorSectionToProgramSection,
  formatDateInput,
  formatHumanDate,
  getDateFromMeetingValue,
  getTodayStart,
  inferMidweekMeetingDay,
  inferProgramTypeFromMeeting,
  inferWeekendMeetingDay,
  meetingMatchesProgramType,
  normalizeText,
  programSectionToEditorSection,
  toDateFromDateLike,
  toMidweekDetails,
} from '@/src/screens/meetings/meeting-form/meeting-form.mapper';
import {
  MeetingFormErrors,
  PublishPanelItem,
  collectMissingAssignmentLabels,
  toPanelItems,
} from '@/src/screens/meetings/meeting-form/meeting-form.validators';
import { useMeetingFormState } from '@/src/screens/meetings/meeting-form/useMeetingFormState';
import { useMeetingPublishFlow } from '@/src/screens/meetings/meeting-form/useMeetingPublishFlow';
import { useMeetingValidation } from '@/src/screens/meetings/meeting-form/useMeetingValidation';
import { MeetingWorkReviewPanel } from '@/src/components/meetings/MeetingWorkReviewPanel';
import { MidweekDetailsFields } from '@/src/screens/meetings/meeting-form/MidweekDetailsFields';
import { MeetingPartsProposalPanel } from '@/src/screens/meetings/meeting-form/MeetingPartsProposalPanel';
import { useMeetingPartsProposal } from '@/src/screens/meetings/meeting-form/useMeetingPartsProposal';
import { MeetingConflictComparison } from '@/src/screens/meetings/meeting-form/MeetingConflictComparison';

/** La semana actual, o la siguiente si ya pasaron todos los días de este tipo de reunión. */
const getFirstOpenWeekStart = (meetingType: MeetingProgramType): Date => {
  const weekStart = getWeekStart(new Date());
  return resolveMeetingTemplate(meetingType).getMeetingDateRange(weekStart).endDate < getTodayStart()
    ? moveWeek(weekStart, 1)
    : weekStart;
};

export function MeetingFormScreen() {
  const { id, type: typeParam, source } = useLocalSearchParams<{
    id?: string;
    type?: string;
    source?: string;
  }>();
  const router = useRouter();
  const { t } = useI18n();
  const { user } = useAuth();
  const { appUser } = useUser();
  const {
    canManage: canManageMeetings,
    congregationId,
    uid,
    loading: loadingPermissions,
  } = useMeetingsManagementPermission();
  const colors = useAppColors();
  const column = useContentColumn('detail');
  const styles = createStyles(colors);
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);

  const mode: Mode = id ? 'edit' : 'create';
  const isAssignmentEditor = source === 'assignments' && mode === 'edit';
  const canManage = isAssignmentEditor
    ? canAssignMeetingParts(appUser)
    : canManageMeetings;
  const initialType: MeetingProgramType = typeParam === 'midweek' ? 'midweek' : 'weekend';
  const initialWeekStart = getFirstOpenWeekStart(initialType);
  const operationalBounds = useMemo(() => getOperationalDateBounds(), []);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState<Timestamp>();
  const [conflictCount, setConflictCount] = useState(0);
  const [chairmanUserId, setChairmanUserId] = useState<string>();
  const [baselineSections, setBaselineSections] = useState<MeetingProgramSection[]>([]);
  const [comparison, setComparison] = useState<{
    id: string; congregationId: string; count: number; updatedAt?: Timestamp;
    sections?: MeetingProgramSection[]; error?: string;
  }>();
  const showConflictHistory = () => setConflictCount((count) => count + 1);

  const {
    title,
    setTitle,
    description,
    setDescription,
    meetingType,
    setMeetingType,
    weekendMeetingDay: chosenWeekendDay,
    setWeekendMeetingDay,
    midweekMeetingDay: chosenMidweekDay,
    setMidweekMeetingDay,
    publicationStatus,
    setPublicationStatus,
    selectedWeekStart,
    setSelectedWeekStart,
    location,
    setLocation,
    meetingUrl,
    setMeetingUrl,
    notes,
    setNotes,
    midweekDetails,
    setMidweekDetails,
    sections,
    setSections,
    weekendSessions,
    setWeekendSessions,
    availableUsers,
    setAvailableUsers,
    outgoingTalks,
    setOutgoingTalks,
    cleaningGroups,
    setCleaningGroups,
    cleaningSelectionMode,
    setCleaningSelectionMode,
    selectedCleaningGroupIds,
    setSelectedCleaningGroupIds,
    errors,
    setErrors,
    midweekAssignmentErrors,
    setMidweekAssignmentErrors,
    publishErrors,
    setPublishErrors,
    saveError,
    setSaveError,
    currentStep,
    setCurrentStep,
    duplicateMeetingHint,
    setDuplicateMeetingHint,
    checkingDuplicate,
    setCheckingDuplicate,
    loading,
    setLoading,
    savingIntent,
    setSavingIntent,
  } = useMeetingFormState({ mode, initialType, initialWeekStart });

  useEffect(() => {
    if (loadingPermissions) return;
    if (!canManage || !congregationId) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    const load = async () => {
      try {
        setLoading(mode === 'edit');

        const usersPromise = isAssignmentEditor
          ? getActiveCongregationUsers(congregationId)
          : Promise.resolve<ActiveCongregationUser[]>([]);
        const cleaningGroupsPromise = isAssignmentEditor
          ? Promise.resolve<CleaningGroup[]>([])
          : getCleaningGroups(congregationId);
        const meetingPromise = mode === 'edit' && id ? getMeetingById(congregationId, id, true) : Promise.resolve(null);
        const [users, loadedCleaningGroups, meeting] = await Promise.all([
          usersPromise,
          cleaningGroupsPromise,
          meetingPromise,
        ]);

        if (cancelled) return;
        setAvailableUsers(users);
        setCleaningGroups(loadedCleaningGroups.filter((group) => group.isActive));

        if (meeting && mode === 'edit') {
          setExpectedUpdatedAt(meeting.updatedAt instanceof Timestamp ? meeting.updatedAt : undefined);
          setChairmanUserId(meeting.chairmanUserId);
          setTitle(meeting.title);
          setDescription(meeting.description ?? '');
          const inferredMeetingType = inferProgramTypeFromMeeting(meeting);
          setMeetingType(inferredMeetingType);
          setPublicationStatus(meeting.publicationStatus ?? 'draft');
          const parsedStart = toDateFromDateLike(meeting.startDate);
          const parsedWeekStart = getWeekStart(parsedStart);
          setSelectedWeekStart(parsedWeekStart);

          if (inferredMeetingType === 'weekend') {
            const weekendRange = resolveMeetingTemplate('weekend').getMeetingDateRange(parsedWeekStart);
            const parsedMeetingDate = toDateFromDateLike(meeting.meetingDate ?? meeting.startDate);
            setWeekendMeetingDay(inferWeekendMeetingDay(parsedMeetingDate, weekendRange));
          } else {
            const midweekRange = resolveMeetingTemplate('midweek').getMeetingDateRange(parsedWeekStart);
            const parsedMeetingDate = toDateFromDateLike(meeting.meetingDate ?? meeting.startDate);
            setMidweekMeetingDay(inferMidweekMeetingDay(parsedMeetingDate, midweekRange));
          }

          setLocation(meeting.location ?? '');
          setMeetingUrl(meeting.meetingUrl ?? '');
          setNotes(meeting.notes ?? '');
          setMidweekDetails(toMidweekDetails(meeting));
          setCleaningSelectionMode(meeting.cleaningAssignmentMode ?? 'none');
          setSelectedCleaningGroupIds(meeting.cleaningGroupIds ?? []);
          const normalizedSections = buildMeetingProgramFromMeeting(meeting);
          setBaselineSections(normalizedSections);
          setSections(normalizedSections);
          setWeekendSessions(extractWeekendSessionsFromSections(normalizedSections));
        }
      } catch (requestError) {
        if (!cancelled) {
          showAlert(translateActive('common.error'), formatFirestoreError(requestError));
          router.back();
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [
    canManage,
    congregationId,
    id,
    isAssignmentEditor,
    loadingPermissions,
    mode,
    router,
    setAvailableUsers,
    setCleaningGroups,
    setCleaningSelectionMode,
    setDescription,
    setLoading,
    setLocation,
    setMeetingType,
    setMeetingUrl,
    setMidweekMeetingDay,
    setNotes,
    setMidweekDetails,
    setSections,
    setSelectedCleaningGroupIds,
    setSelectedWeekStart,
    setPublicationStatus,
    setTitle,
    setWeekendMeetingDay,
    setWeekendSessions,
  ]);

  const missingTemplateSections = useMemo(() => {
    if (meetingType === 'weekend') return [];
    const defaults = createDefaultSectionsForMeetingType(meetingType);
    return defaults.filter((candidate) => !sections.some((current) => current.sectionKey === candidate.sectionKey));
  }, [meetingType, sections]);

  const selectedCleaningGroups = useMemo(() => {
    if (cleaningSelectionMode === 'none') return [];
    if (cleaningSelectionMode === 'all') return cleaningGroups;

    const selectedIds = new Set(selectedCleaningGroupIds);
    return cleaningGroups.filter((group) => selectedIds.has(group.id));
  }, [cleaningGroups, cleaningSelectionMode, selectedCleaningGroupIds]);

  const toggleCleaningGroup = (groupId: string) => {
    setSelectedCleaningGroupIds((current) =>
      current.includes(groupId)
        ? current.filter((item) => item !== groupId)
        : [...current, groupId]
    );
  };

  const effectiveSections = useMemo<MeetingProgramSection[]>(() => {
    if (isAssignmentEditor && meetingType === 'weekend') {
      return withOtherWeekendSections(buildWeekendSectionsFromSessions({
        sessions: weekendSessions,
        activeUsers: availableUsers,
      }), sections);
    }
    return sections
      .map((section, sectionIndex) => ({ ...section, order: sectionIndex }))
      .sort((left, right) => left.order - right.order);
  }, [availableUsers, isAssignmentEditor, meetingType, sections, weekendSessions]);

  useEffect(() => {
    if (!conflictCount || !id || !congregationId) return;
    let active = true;
    const scope = { id, congregationId, count: conflictCount };
    void getDocFromServer(meetingDocRef(congregationId, id)).then((snapshot) => {
      if (!snapshot.exists()) throw new Error(t('meetings.conflictReview.missingMeeting'));
      const meeting = normalizeMeeting(snapshot.id, snapshot.data());
      if (active) setComparison({
        ...scope, sections: buildMeetingProgramFromMeeting(meeting),
        updatedAt: snapshot.data().updatedAt instanceof Timestamp ? snapshot.data().updatedAt : undefined,
      });
    }).catch((cause: unknown) => {
      if (active) setComparison({ ...scope, error: formatFirestoreError(cause) });
    });
    return () => { active = false; };
  }, [conflictCount, id, congregationId, t]);

  const currentComparison = comparison && comparison.count === conflictCount &&
    comparison.id === id && comparison.congregationId === congregationId ? comparison : undefined;
  const normalizeForEditor = (value: MeetingProgramSection[]) =>
    isAssignmentEditor && meetingType === 'weekend' ? withOtherWeekendSections(buildWeekendSectionsFromSessions({
      sessions: extractWeekendSessionsFromSections(value), activeUsers: availableUsers,
    }), value) : value;

  const selectedWeekEnd = useMemo(() => {
    const next = new Date(selectedWeekStart);
    next.setDate(next.getDate() + 6);
    return next;
  }, [selectedWeekStart]);

  const activeMeetingTemplate = useMemo(
    () => resolveMeetingTemplate(meetingType),
    [meetingType]
  );

  const maxSelectableMeetingDate = useMemo(() => {
    const operationalEnd = parseDateKey(operationalBounds.maxDate);
    if (!operationalEnd) return operationalBounds.maxDate;

    let latestWeekStart = getWeekStart(operationalEnd);
    let latestRange = activeMeetingTemplate.getMeetingDateRange(latestWeekStart);
    if (formatDateKey(latestRange.endDate) > operationalBounds.maxDate) {
      latestWeekStart = moveWeek(latestWeekStart, -1);
      latestRange = activeMeetingTemplate.getMeetingDateRange(latestWeekStart);
    }

    return formatDateKey(latestRange.endDate);
  }, [activeMeetingTemplate, operationalBounds.maxDate]);

  const resolvedMeetingDateRange = useMemo(
    () => activeMeetingTemplate.getMeetingDateRange(selectedWeekStart),
    [activeMeetingTemplate, selectedWeekStart]
  );

  const weekendDayChoices = useMemo(
    () => buildMeetingDayChoices(WEEKEND_MEETING_DAY_OPTIONS, resolvedMeetingDateRange.startDate),
    [resolvedMeetingDateRange.startDate]
  );
  const midweekDayChoices = useMemo(
    () => buildMeetingDayChoices(MIDWEEK_MEETING_DAY_OPTIONS, resolvedMeetingDateRange.startDate),
    [resolvedMeetingDateRange.startDate]
  );
  // Al editar se respeta el día guardado, aunque ya haya pasado.
  const weekendMeetingDay = mode === 'create'
    ? resolveOpenMeetingDay(weekendDayChoices, chosenWeekendDay)
    : chosenWeekendDay;
  const midweekMeetingDay = mode === 'create'
    ? resolveOpenMeetingDay(midweekDayChoices, chosenMidweekDay)
    : chosenMidweekDay;

  const resolvedMeetingDate = useMemo(() => {
    const selected = meetingType === 'weekend'
      ? weekendDayChoices.find(({ value }) => value === weekendMeetingDay)
      : midweekDayChoices.find(({ value }) => value === midweekMeetingDay);
    return selected?.date ?? resolvedMeetingDateRange.startDate;
  }, [
    meetingType, midweekDayChoices, midweekMeetingDay, resolvedMeetingDateRange.startDate,
    weekendDayChoices, weekendMeetingDay,
  ]);

  useEffect(() => {
    if (!isAssignmentEditor || !congregationId || meetingType !== 'weekend') return;

    let cancelled = false;
    void getScheduledOutgoingTalksForWeek(congregationId, resolvedMeetingDate)
      .then((items) => {
        if (!cancelled) setOutgoingTalks(items);
      })
      .catch(() => {
        if (!cancelled) setOutgoingTalks([]);
      });

    return () => {
      cancelled = true;
    };
  }, [congregationId, isAssignmentEditor, meetingType, resolvedMeetingDate, setOutgoingTalks]);

  const blockedOutgoingTalkUserIds = useMemo(
    () => meetingType === 'weekend'
      ? getBlockedOutgoingTalkUserIds(resolvedMeetingDate, outgoingTalks)
      : new Set<string>(),
    [meetingType, outgoingTalks, resolvedMeetingDate]
  );

  const partsProposal = useMeetingPartsProposal({
    congregationId,
    meetingId: id,
    meetingDate: resolvedMeetingDate,
    sections: effectiveSections,
    storedSections: sections,
    chairmanUserId,
    users: availableUsers,
    blockedUserIds: blockedOutgoingTalkUserIds,
    onApply: (proposed) => {
      if (meetingType === 'weekend') setWeekendSessions(extractWeekendSessionsFromSections(proposed));
      else setSections(proposed);
    },
  });

  const selectedWeekLabel = useMemo(
    () => formatWeekLabel(selectedWeekStart, selectedWeekEnd),
    [selectedWeekEnd, selectedWeekStart]
  );

  useEffect(() => {
    if (!congregationId) {
      setDuplicateMeetingHint(null);
      return;
    }

    let cancelled = false;
    setCheckingDuplicate(true);

    void getMeetingsByWeek(congregationId, resolvedMeetingDateRange.startDate, resolvedMeetingDateRange.endDate, {
      includeMidweek: true,
      maxItems: 20,
      publicationStatus: 'all',
    })
      .then((meetings) => {
        if (cancelled) return;

        const conflict = meetings.find((meeting) => {
          if (id && meeting.id === id) return false;
          return meetingMatchesProgramType(meeting, meetingType);
        });

        if (!conflict) {
          setDuplicateMeetingHint(null);
          return;
        }

        const conflictDate =
          getDateFromMeetingValue(conflict.meetingDate) ??
          getDateFromMeetingValue(conflict.startDate) ??
          resolvedMeetingDate;

        setDuplicateMeetingHint({
          id: conflict.id,
          title: conflict.title,
          dateLabel: formatHumanDate(conflictDate),
        });
      })
      .catch(() => {
        if (!cancelled) setDuplicateMeetingHint(null);
      })
      .finally(() => {
        if (!cancelled) setCheckingDuplicate(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    congregationId,
    id,
    meetingType,
    resolvedMeetingDate,
    resolvedMeetingDateRange.endDate,
    resolvedMeetingDateRange.startDate,
    setCheckingDuplicate,
    setDuplicateMeetingHint,
  ]);

  const visibleSteps = useMemo(
    () =>
      isAssignmentEditor
        ? [{
            key: 'program' as const,
            title: t('meetings.form.programTitle'),
            subtitle: t('meetings.form.assignmentsSubtitle'),
          }]
        : FORM_STEPS.map((key) => ({
            key,
            title: t(`meetings.editor.step.${key}.title`),
            subtitle: t(`meetings.editor.step.${key}.subtitle`),
          })),
    [isAssignmentEditor, t]
  );

  useEffect(() => {
    if (isAssignmentEditor) setCurrentStep('program');
  }, [isAssignmentEditor, setCurrentStep]);

  const currentStepIndex = visibleSteps.findIndex((step) => step.key === currentStep);
  const canGoBackStep = currentStepIndex > 0;
  const canGoNextStep = currentStepIndex >= 0 && currentStepIndex < visibleSteps.length - 1;

  const {
    missingAssignmentLabels,
    blockedAssignedUserNames,
    controlledFieldLabels,
    canGoToPreviousWeek,
    validateTopLevel,
  } = useMeetingValidation({
    title,
    mode,
    selectedWeekStart,
    activeMeetingTemplate,
    resolvedMeetingDateRange,
    effectiveSections,
    blockedOutgoingTalkUserIds,
    availableUsers,
  });

  const shiftWeek = (offset: number) => {
    if (!canManage) return;
    setSelectedWeekStart((current) => {
      const next = moveWeek(current, offset);

      if (mode === 'create') {
        const nextRange = activeMeetingTemplate.getMeetingDateRange(next);
        if (nextRange.endDate < getTodayStart()) {
          return current;
        }
        if (formatDateKey(nextRange.endDate) > maxSelectableMeetingDate) {
          return current;
        }
      }

      return next;
    });
  };

  const showPanelErrors = (messages: string[]) => {
    setPublishErrors(toPanelItems(messages, t));
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
  };

  const clearPanelErrors = () => {
    setPublishErrors([]);
    setSaveError(null);
  };

  const setTypeForCreate = (nextType: MeetingProgramType) => {
    if (mode === 'edit') return;
    const defaults = createDefaultSectionsForMeetingType(nextType);
    setMeetingType(nextType);
    const firstOpenWeek = getFirstOpenWeekStart(nextType);
    setSelectedWeekStart((current) => current < firstOpenWeek ? firstOpenWeek : current);
    setWeekendMeetingDay('sunday');
    setMidweekMeetingDay('monday');
    setTitle(DEFAULT_TITLE_BY_TYPE[nextType]);
    setSections(defaults);
    setWeekendSessions(
      nextType === 'weekend'
        ? extractWeekendSessionsFromSections(defaults)
        : [createEmptyWeekendMeetingSession(0)]
    );
  };

  const updateSection = (
    sectionKey: string,
    updater: (section: MeetingProgramSection) => MeetingProgramSection
  ) => {
    setSections((current) => {
      const next = current.map((section) =>
        section.sectionKey === sectionKey ? updater(section) : section
      );

      return next
        .map((section, sectionIndex) => ({ ...section, order: sectionIndex }))
        .sort((left, right) => left.order - right.order);
    });
  };

  const { handleSave } = useMeetingPublishFlow({
    mode,
    id,
    expectedUpdatedAt,
    onConflict: showConflictHistory,
    congregationId,
    uid,
    authUid: user?.uid,
    authEmail: user?.email,
    appUserDisplayName: appUser?.displayName,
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
    validateTopLevel: () => {
      const validation = validateTopLevel();
      setErrors(validation.errors);
      return validation;
    },
    savingIntent,
    setCurrentStep,
    setSavingIntent,
    setSaveError,
    showPanelErrors,
    clearPanelErrors,
    scrollToTop: () => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    },
    replaceRoute: (href) => {
      router.replace(href as never);
    },
  });

  const handleAssignmentSave = async () => {
    if (savingIntent !== null || !congregationId || !id) return;
    setSavingIntent('published');
    setSaveError(null);
    try {
      await updateMeetingAssignmentsByManager({
        congregationId,
        meetingId: id,
        sections: effectiveSections,
        expectedUpdatedAt,
      });
      router.replace('/(protected)/(tabs)/assignments' as never);
    } catch (requestError) {
      const conflict = isFirebaseErrorCode(requestError, 'aborted');
      if (conflict) showConflictHistory();
      const message = conflict
        ? t('meetings.management.alert.conflict')
        : formatFirestoreError(requestError);
      setSaveError(message);
      showPanelErrors([message]);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    } finally {
      setSavingIntent(null);
    }
  };

  if (loading || loadingPermissions) {
    return <LoadingState message={t('meetings.editor.loading')} />;
  }
  if (isAssignmentEditor && !canManage) {
    return (
      <ErrorScreen
        denied
        title={t('meetings.form.assignmentEditorTitle')}
        message={t('meetings.form.assignmentsNoPermission')}
      />
    );
  }

  const goToStep = (step: FormStepKey) => {
    clearPanelErrors();
    setCurrentStep(step);
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
  };

  const goToPreviousStep = () => {
    if (!canGoBackStep) return;
    goToStep(visibleSteps[currentStepIndex - 1].key);
  };

  const goToNextStep = () => {
    if (!canGoNextStep) return;
    goToStep(visibleSteps[currentStepIndex + 1].key);
  };

  return (
    <ScreenContainer scrollable={false} padded={false} width="detail">
      <PageHeader
        title={
          isAssignmentEditor
            ? t('meetings.form.assignmentEditorTitle')
            : mode === 'create'
              ? t('meetings.editor.create')
              : t('meetings.editor.edit')
        }
        showBack
      />

      <ScrollView ref={scrollRef} contentContainerStyle={[styles.form, column]} keyboardShouldPersistTaps="handled">
        <MeetingStepIndicator currentStep={currentStep} steps={visibleSteps} />

        <MeetingPublishErrorsPanel errors={publishErrors} saveError={saveError} />

        {currentComparison?.error ? <ThemedText accessibilityRole="alert">{currentComparison.error}</ThemedText> : null}
        {currentComparison?.sections ? (
          <MeetingConflictComparison
            key={currentComparison.count}
            baseline={normalizeForEditor(baselineSections)}
            draft={effectiveSections}
            server={normalizeForEditor(currentComparison.sections)}
            onApply={isAssignmentEditor && currentComparison.updatedAt ? (merged) => {
              setSections(merged);
              setWeekendSessions(extractWeekendSessionsFromSections(merged));
              setBaselineSections(currentComparison.sections ?? []);
              setExpectedUpdatedAt(currentComparison.updatedAt);
              setComparison(undefined);
              clearPanelErrors();
            } : undefined}
          />
        ) : null}
        {id && congregationId && canManage ? (
          <MeetingWorkReviewPanel
            key={JSON.stringify([user?.uid, congregationId, id])}
            congregationId={congregationId}
            meetingId={id}
            canReviewAssignments={canManageAssignments(appUser)}
            conflictCount={conflictCount}
          />
        ) : null}

        {currentStep === 'date' ? (
          <MeetingDateStep
            mode={mode}
            meetingType={meetingType}
            selectedWeekLabel={selectedWeekLabel}
            resolvedMeetingDateRange={resolvedMeetingDateRange}
            weekendMeetingDay={weekendMeetingDay}
            midweekMeetingDay={midweekMeetingDay}
            weekendDayChoices={weekendDayChoices}
            midweekDayChoices={midweekDayChoices}
            selectedMeetingDate={resolvedMeetingDate}
            canManage={canManage}
            canGoToPreviousWeek={canGoToPreviousWeek}
            duplicateMeetingHint={duplicateMeetingHint}
            checkingDuplicate={checkingDuplicate}
            onTypeChange={setTypeForCreate}
            onShiftWeek={shiftWeek}
            onOpenDatePicker={() => setDatePickerVisible(true)}
            onWeekendDayChange={setWeekendMeetingDay}
            onMidweekDayChange={setMidweekMeetingDay}
          />
        ) : null}

        {currentStep === 'basic' ? (
          <MeetingBasicInfoStep
            title={title}
            description={description}
            location={location}
            meetingUrl={meetingUrl}
            publicationStatus={publicationStatus}
            notes={notes}
            errors={errors}
            canManage={canManage}
            onTitleChange={setTitle}
            onDescriptionChange={setDescription}
            onLocationChange={setLocation}
            onMeetingUrlChange={setMeetingUrl}
            onNotesChange={setNotes}
          />
        ) : null}

        {currentStep === 'basic' && meetingType === 'midweek' ? (
          <MidweekDetailsFields
            congregationId={congregationId}
            details={midweekDetails}
            disabled={!canManage}
            onChange={setMidweekDetails}
          />
        ) : null}

        {isAssignmentEditor && currentStep === 'program' ? (
          <MeetingPartsProposalPanel
            result={partsProposal.result}
            error={partsProposal.error}
            proposing={partsProposal.proposing}
            disabled={!canManage || savingIntent !== null}
            onPropose={() => void partsProposal.propose()}
          />
        ) : null}

        {currentStep === 'program' ? (
          <MeetingProgramStep
            meetingType={meetingType}
            sections={sections}
            weekendSessions={weekendSessions}
            availableUsers={availableUsers}
            missingTemplateSections={missingTemplateSections}
            midweekAssignmentErrors={midweekAssignmentErrors}
            blockedOutgoingTalkUserIds={blockedOutgoingTalkUserIds}
            canManage={canManage && !partsProposal.proposing}
            onSectionsChange={setSections}
            onWeekendSessionsChange={setWeekendSessions}
            onAssignmentErrorsChange={setMidweekAssignmentErrors}
            onUpdateSection={updateSection}
          />
        ) : null}

        {currentStep === 'cleaning' ? (
          <MeetingCleaningStep
            cleaningSelectionMode={cleaningSelectionMode}
            cleaningGroups={cleaningGroups}
            selectedCleaningGroupIds={selectedCleaningGroupIds}
            canManage={canManage}
            onSelectionModeChange={setCleaningSelectionMode}
            onToggleCleaningGroup={toggleCleaningGroup}
          />
        ) : null}

        {currentStep === 'review' ? (
          <MeetingReviewStep
            meetingType={meetingType}
            selectedWeekLabel={selectedWeekLabel}
            selectedMeetingDate={resolvedMeetingDate}
            location={location}
            meetingUrl={meetingUrl}
            selectedCleaningGroups={selectedCleaningGroups}
            cleaningSelectionMode={cleaningSelectionMode}
            effectiveSections={effectiveSections}
            missingAssignmentLabels={missingAssignmentLabels}
            blockedAssignedUserNames={blockedAssignedUserNames}
            controlledFieldLabels={controlledFieldLabels}
            duplicateMeetingHint={duplicateMeetingHint}
          />
        ) : null}

        <View style={styles.stepActions}>
          <TouchableOpacity
            style={[styles.navAction, !canGoBackStep && styles.dim]}
            onPress={goToPreviousStep}
            disabled={!canGoBackStep}
            accessibilityRole="button"
          >
            <Ionicons name="chevron-back-outline" size={16} color={colors.textPrimary} />
            <ThemedText style={styles.navActionText}>{t('meetings.editor.back')}</ThemedText>
          </TouchableOpacity>

          {canGoNextStep ? (
            <TouchableOpacity style={styles.navAction} onPress={goToNextStep} accessibilityRole="button">
              <ThemedText style={styles.navActionText}>{t('meetings.editor.next')}</ThemedText>
              <Ionicons name="chevron-forward-outline" size={16} color={colors.textPrimary} />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.row}>
          {!isAssignmentEditor ? (
            <TouchableOpacity style={[styles.secondaryAction, Boolean(savingIntent) && styles.dim]} onPress={() => handleSave('draft')} disabled={Boolean(savingIntent) || !canManage} accessibilityRole="button">
              {savingIntent === 'draft' ? <ActivityIndicator size="small" color={colors.primary} /> : <ThemedText style={styles.secondaryText}>{t('meetings.editor.saveDraft')}</ThemedText>}
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            style={[styles.primaryAction, Boolean(savingIntent) && styles.dim]}
            onPress={() => isAssignmentEditor ? void handleAssignmentSave() : handleSave('published')}
            disabled={Boolean(savingIntent) || partsProposal.proposing || !canManage}
            accessibilityRole="button"
          >
            {savingIntent === 'published' ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <ThemedText style={styles.primaryText}>
                {isAssignmentEditor
                  ? t('meetings.form.saveAssignments')
                  : t('meetings.form.saveAndContinue')}
              </ThemedText>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
      <DatePickerModal
        visible={datePickerVisible}
        selectedDate={formatDateKey(selectedWeekStart)}
        minDate={operationalBounds.minDate}
        maxDate={maxSelectableMeetingDate}
        onSelectDate={(date) => {
          const parsedDate = parseDateKey(date);
          if (parsedDate) setSelectedWeekStart(getWeekStart(parsedDate));
        }}
        onClose={() => setDatePickerVisible(false)}
      />
    </ScreenContainer>
  );
}

function MeetingStepIndicator({
  currentStep,
  steps,
}: {
  currentStep: FormStepKey;
  steps: { key: FormStepKey; title: string; subtitle: string }[];
}) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const currentIndex = steps.findIndex((step) => step.key === currentStep);

  return (
    <View style={styles.stepper}>
      {steps.map((step, index) => {
        const isActive = step.key === currentStep;
        const isDone = index < currentIndex;

        return (
          <View
            key={step.key}
            style={[
              styles.stepPill,
              isActive && styles.stepPillActive,
              isDone && styles.stepPillDone,
            ]}
          >
            <View style={[styles.stepBadge, (isActive || isDone) && styles.stepBadgeActive]}>
              <ThemedText style={[styles.stepBadgeText, (isActive || isDone) && styles.stepBadgeTextActive]}>
                {index + 1}
              </ThemedText>
            </View>
            <View style={styles.stepTextWrap}>
              <ThemedText style={[styles.stepTitle, isActive && styles.stepTitleActive]}>
                {step.title}
              </ThemedText>
              <ThemedText style={styles.stepSubtitle}>{step.subtitle}</ThemedText>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function MeetingPublishErrorsPanel({
  errors,
  saveError,
}: {
  errors: PublishPanelItem[];
  saveError?: string | null;
}) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);
  const hasErrors = errors.length > 0 || Boolean(saveError);

  if (!hasErrors) {
    return null;
  }

  return (
    <View style={styles.errorBox}>
      <View style={styles.panelTitleRow}>
        <Ionicons name="alert-circle-outline" size={17} color={colors.error} />
        <ThemedText style={styles.errorBoxTitle}>{t('meetings.editor.checkBeforeContinuing')}</ThemedText>
      </View>
      {saveError ? <ThemedText style={styles.errorBoxItem}>- {saveError}</ThemedText> : null}
      {errors.map((item) => (
        <ThemedText key={item.id} style={styles.errorBoxItem}>- {item.message}</ThemedText>
      ))}
    </View>
  );
}

function MeetingDateStep({
  mode,
  meetingType,
  selectedWeekLabel,
  resolvedMeetingDateRange,
  weekendMeetingDay,
  midweekMeetingDay,
  weekendDayChoices,
  midweekDayChoices,
  selectedMeetingDate,
  canManage,
  canGoToPreviousWeek,
  duplicateMeetingHint,
  checkingDuplicate,
  onTypeChange,
  onShiftWeek,
  onOpenDatePicker,
  onWeekendDayChange,
  onMidweekDayChange,
}: {
  mode: Mode;
  meetingType: MeetingProgramType;
  selectedWeekLabel: string;
  resolvedMeetingDateRange: { startDate: Date; endDate: Date };
  weekendMeetingDay: WeekendMeetingDay;
  midweekMeetingDay: MidweekMeetingDay;
  weekendDayChoices: MeetingDayChoice<WeekendMeetingDay>[];
  midweekDayChoices: MeetingDayChoice<MidweekMeetingDay>[];
  selectedMeetingDate: Date;
  canManage: boolean;
  canGoToPreviousWeek: boolean;
  duplicateMeetingHint: MeetingConflictNotice | null;
  checkingDuplicate: boolean;
  onTypeChange: (type: MeetingProgramType) => void;
  onShiftWeek: (offset: number) => void;
  onOpenDatePicker: () => void;
  onWeekendDayChange: (day: WeekendMeetingDay) => void;
  onMidweekDayChange: (day: MidweekMeetingDay) => void;
}) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);

  return (
    <View style={styles.block}>
      <StepHeading
        title={t('meetings.editor.dateTitle')}
        subtitle={t('meetings.editor.dateHelp')}
      />

      <Field label={t('meetings.editor.type')}>
        <View style={styles.chips}>
          {TYPE_OPTIONS.map((option) => (
            <TouchableOpacity
              key={option}
              style={[styles.chip, meetingType === option && styles.chipActive, mode === 'edit' && styles.dim]}
              onPress={() => onTypeChange(option)}
              disabled={!canManage || mode === 'edit'}
              accessibilityRole="button"
              {...accessibilityStateProps({ selected: meetingType === option })}
            >
              <ThemedText style={[styles.chipText, meetingType === option && styles.chipTextActive]}>
                {t(`meeting.type.${option}`)}
              </ThemedText>
            </TouchableOpacity>
          ))}
        </View>
      </Field>

      <Field label={t('meetings.editor.selectedWeek')}>
        <View style={styles.weekSelectorRow}>
          <TouchableOpacity
            style={[styles.weekNavButton, !canGoToPreviousWeek && styles.dim]}
            onPress={() => onShiftWeek(-1)}
            disabled={!canManage || !canGoToPreviousWeek}
            accessibilityRole="button"
            accessibilityLabel={t('meetings.editor.previousWeek')}
          >
            <Ionicons name="chevron-back-outline" size={16} color={colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.weekCurrentButton}
            onPress={onOpenDatePicker}
            disabled={!canManage}
            accessibilityRole="button"
          >
            <Ionicons name="calendar-outline" size={15} color={colors.primary} />
            <ThemedText style={styles.weekCurrentText}>{selectedWeekLabel}</ThemedText>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.weekNavButton}
            onPress={() => onShiftWeek(1)}
            accessibilityRole="button"
            accessibilityLabel={t('meetings.editor.nextWeek')}
            disabled={!canManage}
          >
            <Ionicons name="chevron-forward-outline" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        </View>
        <ThemedText style={styles.weekHint}>
          {t(`meetings.editor.weekHint.${meetingType}`)} {mode === 'create' ? t('meetings.editor.pastWeeksDisabled') : ''}
        </ThemedText>
      </Field>

      <Field label={t('meetings.editor.dateRange')}>
        <View style={styles.autoRangeBox}>
          <ThemedText style={styles.autoRangeText}>
            {t('meetings.editor.rangeValue', {
              start: formatDateInput(resolvedMeetingDateRange.startDate),
              end: formatDateInput(resolvedMeetingDateRange.endDate),
            })}
          </ThemedText>
        </View>
      </Field>

      <Field label={t('meetings.editor.exactDay')}>
        {meetingType === 'weekend' ? (
          <MeetingDayChips choices={weekendDayChoices} selected={weekendMeetingDay} canManage={canManage} onChange={onWeekendDayChange} />
        ) : (
          <MeetingDayChips choices={midweekDayChoices} selected={midweekMeetingDay} canManage={canManage} onChange={onMidweekDayChange} />
        )}
        <SelectedDateBanner text={formatHumanDate(selectedMeetingDate)} />
      </Field>

      {checkingDuplicate ? (
        <ThemedText style={styles.weekHint}>{t('meetings.editor.checkingDuplicate')}</ThemedText>
      ) : null}

      {duplicateMeetingHint ? (
        <View style={styles.warningBox}>
          <Ionicons name="information-circle-outline" size={18} color={colors.warningDark} />
          <ThemedText style={styles.warningText}>
            {t('meetings.editor.duplicateInRange', { title: duplicateMeetingHint.title, date: duplicateMeetingHint.dateLabel })}
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

function MeetingBasicInfoStep({
  title,
  description,
  location,
  meetingUrl,
  publicationStatus,
  notes,
  errors,
  canManage,
  onTitleChange,
  onDescriptionChange,
  onLocationChange,
  onMeetingUrlChange,
  onNotesChange,
}: {
  title: string;
  description: string;
  location: string;
  meetingUrl: string;
  publicationStatus: MeetingPublicationStatus;
  notes: string;
  errors: MeetingFormErrors;
  canManage: boolean;
  onTitleChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onLocationChange: (value: string) => void;
  onMeetingUrlChange: (value: string) => void;
  onNotesChange: (value: string) => void;
}) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);

  return (
    <View style={styles.block}>
      <StepHeading
        title={t('meetings.editor.basicTitle')}
        subtitle={t('meetings.editor.basicHelp')}
      />

      <Field label={t('meetings.editor.title')} error={errors.title}>
        <TextInput
          style={[styles.input, errors.title && styles.inputError]}
          value={title}
          onChangeText={onTitleChange}
          editable={canManage}
          placeholderTextColor={colors.textDisabled}
          accessibilityLabel={t('meetings.editor.title')}
        />
      </Field>

      <Field label={t('meetings.editor.description')}>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={description}
          onChangeText={onDescriptionChange}
          editable={canManage}
          multiline
          placeholderTextColor={colors.textDisabled}
          accessibilityLabel={t('meetings.editor.description')}
        />
      </Field>

      <View style={styles.row}>
        <View style={styles.col}>
          <Field label={t('meetings.editor.location')}>
            <TextInput style={styles.input} value={location} onChangeText={onLocationChange} editable={canManage} placeholderTextColor={colors.textDisabled} accessibilityLabel={t('meetings.editor.location')} />
          </Field>
        </View>
        <View style={styles.col}>
          <Field label={t('meetings.editor.link')}>
            <TextInput style={styles.input} value={meetingUrl} onChangeText={onMeetingUrlChange} editable={canManage} autoCapitalize="none" keyboardType="url" placeholderTextColor={colors.textDisabled} accessibilityLabel={t('meetings.editor.link')} />
          </Field>
        </View>
      </View>

      <Field label={t('meetings.editor.publication')}>
        <View style={styles.autoRangeBox}>
          <ThemedText style={styles.autoRangeText}>
            {t(`meeting.publication.${publicationStatus}`)}
          </ThemedText>
        </View>
      </Field>

      <Field label={t('meetings.editor.notes')}>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={notes}
          onChangeText={onNotesChange}
          editable={canManage}
          multiline
          placeholderTextColor={colors.textDisabled}
          accessibilityLabel={t('meetings.editor.notes')}
        />
      </Field>
    </View>
  );
}

function MeetingProgramStep({
  meetingType,
  sections,
  weekendSessions,
  availableUsers,
  missingTemplateSections,
  midweekAssignmentErrors,
  blockedOutgoingTalkUserIds,
  canManage,
  onSectionsChange,
  onWeekendSessionsChange,
  onAssignmentErrorsChange,
  onUpdateSection,
}: {
  meetingType: MeetingProgramType;
  sections: MeetingProgramSection[];
  weekendSessions: WeekendMeetingSessionDraft[];
  availableUsers: ActiveCongregationUser[];
  missingTemplateSections: MeetingProgramSection[];
  midweekAssignmentErrors: Record<string, AssignmentCardEditorErrors>;
  blockedOutgoingTalkUserIds: Set<string>;
  canManage: boolean;
  onSectionsChange: React.Dispatch<React.SetStateAction<MeetingProgramSection[]>>;
  onWeekendSessionsChange: (sessions: WeekendMeetingSessionDraft[]) => void;
  onAssignmentErrorsChange: React.Dispatch<React.SetStateAction<Record<string, AssignmentCardEditorErrors>>>;
  onUpdateSection: (sectionKey: string, updater: (section: MeetingProgramSection) => MeetingProgramSection) => void;
}) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);

  return (
    <View style={styles.block}>
      <StepHeading
        title={meetingType === 'weekend' ? t('meetings.editor.weekend') : t('meetings.editor.midweek')}
        subtitle={t('meetings.editor.programHelp')}
      />

      {meetingType === 'weekend' ? (
        <>
          <ModuleHelp text={t('meetings.editor.watchtowerHelp')} />
          <WeekendSessionsEditor
            sessions={weekendSessions}
            users={availableUsers}
            disabled={!canManage}
            blockedUserIds={blockedOutgoingTalkUserIds}
            lockWatchtowerReader
            onChange={onWeekendSessionsChange}
          />
        </>
      ) : (
        <>
          <ModuleHelp text={t('meetings.editor.readersHelp')} />
          <View style={styles.sectionHeaderRow}>
            <TouchableOpacity style={styles.addButton} onPress={() => {
              const key = `dynamic-${Date.now().toString(36)}`;
              const dynamicSection: MeetingProgramSection = {
                sectionKey: key,
                title: 'Sección dinámica',
                order: sections.length,
                sectionType: 'dynamic',
                isRequired: false,
                isEnabled: true,
                assignments: [],
              };
              onSectionsChange((current) => [...current, dynamicSection].map((section, index) => ({ ...section, order: index })));
            }} disabled={!canManage}
            accessibilityRole="button">
              <Ionicons name="add" size={14} color={colors.onPrimary} />
              <ThemedText style={styles.addButtonText}>{t('meetings.editor.dynamic')}</ThemedText>
            </TouchableOpacity>
          </View>

          {missingTemplateSections.length > 0 ? (
            <View style={styles.chips}>
              {missingTemplateSections.map((template) => (
                <TouchableOpacity
                  key={template.sectionKey}
                  style={styles.templateChip}
                  onPress={() => {
                    onSectionsChange((current) => [...current, { ...template, order: current.length }]);
                  }}
                  disabled={!canManage}
                  accessibilityRole="button"
                >
                  <ThemedText style={styles.templateChipText}>{template.title}</ThemedText>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          {sections.map((section, index) => {
            const editorSection = programSectionToEditorSection(section);

            return (
              <View key={section.sectionKey} style={styles.sectionWrap}>
                <View style={styles.sectionTopRow}>
                  <TextInput
                    accessibilityLabel={t('meetings.editor.sectionTitle')}
                    style={styles.sectionInput}
                    value={section.title}
                    onChangeText={(nextTitle) => onUpdateSection(section.sectionKey, (current) => ({ ...current, title: nextTitle }))}
                    editable={canManage}
                    placeholderTextColor={colors.textDisabled}
                  />

                  <View style={styles.iconRow}>
                    <TouchableOpacity style={[styles.iconBtn, index === 0 && styles.dim]} onPress={() => onSectionsChange((current) => moveMeetingSection(current, index, index - 1))} disabled={!canManage || index === 0} accessibilityRole="button" accessibilityLabel={t('common.moveUpA11y', { name: section.title })}>
                      <Ionicons name="arrow-up-outline" size={15} color={colors.textPrimary} />
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.iconBtn, index === sections.length - 1 && styles.dim]} onPress={() => onSectionsChange((current) => moveMeetingSection(current, index, index + 1))} disabled={!canManage || index === sections.length - 1} accessibilityRole="button" accessibilityLabel={t('common.moveDownA11y', { name: section.title })}>
                      <Ionicons name="arrow-down-outline" size={15} color={colors.textPrimary} />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.iconBtn} onPress={() => onUpdateSection(section.sectionKey, (current) => ({ ...current, isEnabled: !current.isEnabled }))} disabled={!canManage || section.isRequired === true} accessibilityRole="button" accessibilityLabel={t(section.isEnabled ? 'common.hideItemA11y' : 'common.showItemA11y', { name: section.title })}>
                      <Ionicons name={section.isEnabled ? 'eye-outline' : 'eye-off-outline'} size={15} color={section.isEnabled ? colors.primary : colors.textMuted} />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.iconBtn} onPress={() => onSectionsChange((current) => current.filter((item) => item.sectionKey !== section.sectionKey).map((item, itemIndex) => ({ ...item, order: itemIndex })))} disabled={!canManage || section.isRequired === true} accessibilityRole="button" accessibilityLabel={t('common.deleteItemA11y', { name: section.title })}>
                      <Ionicons name="trash-outline" size={15} color={section.isRequired ? colors.textDisabled : colors.error} />
                    </TouchableOpacity>
                  </View>
                </View>

                <MidweekSectionEditor
                  section={editorSection}
                  users={availableUsers}
                  disabled={!canManage || section.isEnabled === false}
                  errors={midweekAssignmentErrors}
                  blockedUserIds={blockedOutgoingTalkUserIds}
                  onChange={(nextEditorSection) => {
                    onAssignmentErrorsChange((current) => {
                      let changed = false;
                      const nextErrors = { ...current };

                      nextEditorSection.items.forEach((assignment) => {
                        if (normalizeText(assignment.title) && nextErrors[assignment.id]?.title) {
                          const rest = { ...nextErrors[assignment.id] };
                          delete rest.title;
                          changed = true;
                          if (Object.keys(rest).length > 0) {
                            nextErrors[assignment.id] = rest;
                          } else {
                            delete nextErrors[assignment.id];
                          }
                        }
                      });

                      return changed ? nextErrors : current;
                    });

                    onUpdateSection(section.sectionKey, (currentSection) =>
                      editorSectionToProgramSection(nextEditorSection, currentSection)
                    );
                  }}
                />
              </View>
            );
          })}
        </>
      )}
    </View>
  );
}

function MeetingCleaningStep({
  cleaningSelectionMode,
  cleaningGroups,
  selectedCleaningGroupIds,
  canManage,
  onSelectionModeChange,
  onToggleCleaningGroup,
}: {
  cleaningSelectionMode: CleaningSelectionMode;
  cleaningGroups: CleaningGroup[];
  selectedCleaningGroupIds: string[];
  canManage: boolean;
  onSelectionModeChange: (mode: CleaningSelectionMode) => void;
  onToggleCleaningGroup: (groupId: string) => void;
}) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);

  return (
    <View style={styles.block}>
      <StepHeading
        title={t('meetings.editor.cleaningTitle')}
        subtitle={t('meetings.editor.cleaningHelp')}
      />
      <ModuleHelp text={t('meetings.editor.cleaningPlanHelp')} />

      <Field label={t('meetings.editor.cleaningGroup')}>
        <View style={styles.chips}>
          {(['none', 'selected', 'all'] as const).map((option) => (
            <TouchableOpacity
              key={option}
              style={[styles.chip, cleaningSelectionMode === option && styles.chipActive]}
              onPress={() => onSelectionModeChange(option)}
              disabled={!canManage}
              accessibilityRole="button"
              {...accessibilityStateProps({ selected: cleaningSelectionMode === option })}
            >
              <ThemedText style={[styles.chipText, cleaningSelectionMode === option && styles.chipTextActive]}>
                {t(`meetings.editor.cleaningMode.${option}`)}
              </ThemedText>
            </TouchableOpacity>
          ))}
        </View>

        {cleaningGroups.length === 0 ? (
          <ThemedText style={styles.weekHint}>
            {t('meetings.editor.noCleaningGroups')}
          </ThemedText>
        ) : null}

        {cleaningSelectionMode === 'selected' ? (
          <View style={styles.cleaningGroupGrid}>
            {cleaningGroups.map((group) => {
              const isSelected = selectedCleaningGroupIds.includes(group.id);

              return (
                <TouchableOpacity
                  key={group.id}
                  style={[styles.cleaningGroupChip, isSelected && styles.cleaningGroupChipActive]}
                  onPress={() => onToggleCleaningGroup(group.id)}
                  disabled={!canManage}
                  accessibilityRole="button"
                  {...accessibilityStateProps({ selected: isSelected })}
                >
                  <Ionicons
                    name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                    size={16}
                    color={isSelected ? colors.onPrimary : colors.textMuted}
                  />
                  <ThemedText style={[styles.cleaningGroupText, isSelected && styles.cleaningGroupTextActive]}>
                    {group.name}
                  </ThemedText>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}

        {cleaningSelectionMode === 'all' && cleaningGroups.length > 0 ? (
          <ThemedText style={styles.weekHint}>
            {t('meetings.editor.allGroupsNotified')}
          </ThemedText>
        ) : null}
      </Field>
    </View>
  );
}

function MeetingReviewStep({
  meetingType,
  selectedWeekLabel,
  selectedMeetingDate,
  location,
  meetingUrl,
  selectedCleaningGroups,
  cleaningSelectionMode,
  effectiveSections,
  missingAssignmentLabels,
  blockedAssignedUserNames,
  controlledFieldLabels,
  duplicateMeetingHint,
}: {
  meetingType: MeetingProgramType;
  selectedWeekLabel: string;
  selectedMeetingDate: Date;
  location: string;
  meetingUrl: string;
  selectedCleaningGroups: CleaningGroup[];
  cleaningSelectionMode: CleaningSelectionMode;
  effectiveSections: MeetingProgramSection[];
  missingAssignmentLabels: string[];
  blockedAssignedUserNames: string[];
  controlledFieldLabels: string[];
  duplicateMeetingHint: MeetingConflictNotice | null;
}) {
  const { t } = useI18n();
  const styles = createStyles(useAppColors());
  const enabledSections = effectiveSections.filter((section) => section.isEnabled !== false);
  const completeSections = enabledSections.filter((section) =>
    !collectMissingAssignmentLabels([section], t).length
  );
  const cleaningLabel =
    cleaningSelectionMode === 'none'
      ? t('meetings.editor.noCleaning')
      : selectedCleaningGroups.length > 0
        ? selectedCleaningGroups.map((group) => group.name).join(', ')
        : t('meetings.editor.cleaningPending');

  return (
    <View style={styles.block}>
      <StepHeading
        title={t('meetings.editor.reviewTitle')}
        subtitle={t('meetings.editor.reviewHelp')}
      />

      <View style={styles.reviewGrid}>
        <ReviewItem label={t('meetings.editor.reviewType')} value={t(`meeting.type.${meetingType}`)} />
        <ReviewItem label={t('meetings.editor.reviewWeek')} value={selectedWeekLabel} />
        <ReviewItem label={t('meetings.editor.reviewDate')} value={formatHumanDate(selectedMeetingDate)} />
        <ReviewItem label={t('meetings.editor.location')} value={normalizeText(location) ?? t('meetings.editor.noLocation')} />
        <ReviewItem label={t('meetings.editor.link')} value={normalizeText(meetingUrl) ?? t('meetings.editor.noLink')} />
        <ReviewItem label={t('meetings.editor.reviewCleaning')} value={cleaningLabel} />
      </View>

      {duplicateMeetingHint ? (
        <ReviewList
          title={t('meetings.editor.duplicate')}
          items={[t('meetings.editor.duplicateItem', { title: duplicateMeetingHint.title, date: duplicateMeetingHint.dateLabel })]}
          tone="warning"
        />
      ) : null}

      <ReviewList
        title={t('meetings.editor.completeSections')}
        items={completeSections.map((section) => section.title)}
        emptyText={t('meetings.editor.noCompleteSections')}
      />

      <ReviewList
        title={t('meetings.editor.missingAssignments')}
        items={missingAssignmentLabels}
        emptyText={t('meetings.editor.noMissingAssignments')}
        tone={missingAssignmentLabels.length > 0 ? 'warning' : 'success'}
      />

      <ReviewList
        title={t('meetings.editor.outgoing')}
        items={blockedAssignedUserNames.map((name) => `${name}: ${t('assignments.outgoingTalkBlocked')}.`)}
        emptyText={t('meetings.editor.noBlockedUsers')}
        tone={blockedAssignedUserNames.length > 0 ? 'warning' : 'success'}
      />

      <ReviewList
        title={t('meetings.editor.controlled')}
        items={controlledFieldLabels}
        emptyText={t('meetings.editor.noControlledFields')}
      />
    </View>
  );
}

function StepHeading({ title, subtitle }: { title: string; subtitle: string }) {
  const styles = createStyles(useAppColors());
  return (
    <View style={styles.stepHeading}>
      <ThemedText style={styles.sectionTitle} heading={2}>{title}</ThemedText>
      <ThemedText style={styles.stepHeadingSubtitle}>{subtitle}</ThemedText>
    </View>
  );
}

function ModuleHelp({ text }: { text: string }) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  return (
    <View style={styles.moduleHelp}>
      <Ionicons name="lock-closed-outline" size={16} color={colors.infoDark} />
      <ThemedText style={styles.moduleHelpText}>{text}</ThemedText>
    </View>
  );
}

function MeetingDayChips<Day extends WeekendMeetingDay | MidweekMeetingDay>({
  choices,
  selected,
  canManage,
  onChange,
}: {
  choices: MeetingDayChoice<Day>[];
  selected: Day;
  canManage: boolean;
  onChange: (day: Day) => void;
}) {
  const { t } = useI18n();
  const styles = createStyles(useAppColors());
  return (
    <View style={styles.chips}>
      {choices.map(({ value, date, isPast }) => {
        const isSelected = selected === value;
        const blocked = isPast && !isSelected;
        return (
          <TouchableOpacity
            key={value}
            style={[styles.chip, isSelected && styles.chipActive, blocked && styles.chipPast]}
            onPress={() => onChange(value)}
            disabled={!canManage || blocked}
            accessibilityRole="button"
            {...accessibilityStateProps({ selected: isSelected, disabled: !canManage || blocked })}
          >
            <ThemedText style={[styles.chipText, isSelected && styles.chipTextActive, blocked && styles.chipTextPast]}>
              {t(`meetings.editor.day.${value}`)} {formatDateInput(date)}
            </ThemedText>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function SelectedDateBanner({ text }: { text: string }) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);
  return (
    <View style={styles.selectedDateBanner}>
      <Ionicons name="calendar-clear-outline" size={15} color={colors.primary} />
      <ThemedText style={styles.selectedDateText}>{t('meetings.editor.chosenDate', { date: text })}</ThemedText>
    </View>
  );
}

function ReviewItem({ label, value }: { label: string; value: string }) {
  const styles = createStyles(useAppColors());
  return (
    <View style={styles.reviewItem}>
      <ThemedText style={styles.reviewLabel}>{label}</ThemedText>
      <ThemedText style={styles.reviewValue}>{value}</ThemedText>
    </View>
  );
}

function ReviewList({
  title,
  items,
  emptyText,
  tone = 'neutral',
}: {
  title: string;
  items: string[];
  emptyText?: string;
  tone?: 'neutral' | 'success' | 'warning';
}) {
  const styles = createStyles(useAppColors());
  const { t } = useI18n();
  const content = items.length > 0 ? items : [emptyText ?? t('meetings.editor.noItems')];

  return (
    <View style={[styles.reviewList, tone === 'warning' && styles.reviewListWarning, tone === 'success' && styles.reviewListSuccess]}>
      <ThemedText style={styles.reviewListTitle}>{title}</ThemedText>
      {content.map((item) => (
        <ThemedText key={item} style={styles.reviewListItem}>- {item}</ThemedText>
      ))}
    </View>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  const colors = useAppColors();
  const styles = createStyles(colors);

  return (
    <View style={styles.field}>
      <ThemedText style={styles.label}>{label}</ThemedText>
      {children}
      {error ? <ThemedText style={styles.errorText}>{error}</ThemedText> : null}
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    form: { padding: 16, gap: 14, paddingBottom: 28 },
    block: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, gap: 10, backgroundColor: colors.surface },
    stepper: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    stepPill: { flexGrow: 1, minWidth: 128, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 9, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 8 },
    stepPillActive: { borderColor: colors.primary, backgroundColor: colors.primary + '12' },
    stepPillDone: { borderColor: colors.success, backgroundColor: colors.successLight },
    stepBadge: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.backgroundLight },
    stepBadgeActive: { borderColor: colors.primary, backgroundColor: colors.primary },
    stepBadgeText: { fontSize: 11, color: colors.textMuted, fontWeight: '800' },
    stepBadgeTextActive: { color: colors.onPrimary },
    stepTextWrap: { flex: 1, minWidth: 0 },
    stepTitle: { fontSize: 12, color: colors.textSecondary, fontWeight: '800' },
    stepTitleActive: { color: colors.primary },
    stepSubtitle: { fontSize: 10, color: colors.textMuted },
    stepHeading: { gap: 2 },
    stepHeadingSubtitle: { fontSize: 12, color: colors.textMuted },
    sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.textSecondary },
    sectionHeaderRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
    addButton: { flexDirection: 'row', gap: 5, alignItems: 'center', backgroundColor: colors.primary, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
    addButtonText: { color: colors.onPrimary, fontSize: 12, fontWeight: '700' },
    field: { gap: 6 },
    label: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
    input: { borderWidth: 1, borderColor: colors.border, borderRadius: 9, backgroundColor: colors.backgroundLight, color: colors.textPrimary, fontSize: 14, paddingHorizontal: 10, paddingVertical: 9 },
    autoRangeBox: { borderWidth: 1, borderColor: colors.border, borderRadius: 9, backgroundColor: colors.backgroundLight, paddingHorizontal: 10, paddingVertical: 9 },
    autoRangeText: { fontSize: 14, color: colors.textPrimary, fontWeight: '700' },
    selectedDateBanner: { borderWidth: 1, borderColor: colors.primary + '44', borderRadius: 9, backgroundColor: colors.primary + '10', paddingHorizontal: 10, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
    selectedDateText: { flex: 1, fontSize: 12, color: colors.primary, fontWeight: '800' },
    warningBox: { borderWidth: 1, borderColor: colors.warning + '55', borderRadius: 10, backgroundColor: colors.warningLight, padding: 10, gap: 8, flexDirection: 'row', alignItems: 'flex-start' },
    warningText: { flex: 1, color: colors.warning, fontSize: 12, fontWeight: '700' },
    moduleHelp: { borderWidth: 1, borderColor: colors.info + '44', borderRadius: 10, backgroundColor: colors.infoLight, padding: 10, gap: 8, flexDirection: 'row', alignItems: 'center' },
    moduleHelpText: { flex: 1, color: colors.infoDark, fontSize: 12, fontWeight: '700' },
    inputError: { borderColor: colors.error },
    multiline: { minHeight: 84, textAlignVertical: 'top' },
    row: { flexDirection: 'row', gap: 10 },
    col: { flex: 1 },
    weekSelectorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    weekNavButton: {
      width: 34,
      height: 34,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    weekCurrentButton: {
      flex: 1,
      minHeight: 34,
      borderWidth: 1,
      borderColor: colors.primary + '55',
      borderRadius: 8,
      backgroundColor: colors.primary + '12',
      paddingHorizontal: 10,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    weekCurrentText: { color: colors.primary, fontSize: 12, fontWeight: '800' },
    weekHint: { fontSize: 11, color: colors.textMuted },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: colors.surface },
    chipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
    chipText: { fontSize: 12, color: colors.textMuted, fontWeight: '700' },
    chipTextActive: { color: colors.onPrimary },
    cleaningGroupGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    cleaningGroupChip: { minHeight: 34, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 6 },
    cleaningGroupChipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
    cleaningGroupText: { fontSize: 12, color: colors.textPrimary, fontWeight: '700' },
    cleaningGroupTextActive: { color: colors.onPrimary },
    sectionWrap: { gap: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 8, backgroundColor: colors.backgroundLight },
    sectionTopRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
    sectionInput: { flexGrow: 1, flexShrink: 1, flexBasis: 180, minWidth: 0, borderWidth: 1, borderColor: colors.border, borderRadius: 8, backgroundColor: colors.surface, color: colors.textPrimary, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 7, fontSize: 13 },
    iconRow: { flexDirection: 'row', gap: 4, marginLeft: 'auto' },
    iconBtn: { width: 30, height: 30, borderWidth: 1, borderColor: colors.border, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
    templateChip: { borderWidth: 1, borderColor: colors.info + '66', borderRadius: 999, backgroundColor: colors.infoLight, paddingHorizontal: 10, paddingVertical: 6 },
    templateChipText: { color: colors.infoDark, fontSize: 12, fontWeight: '700' },
    errorText: { color: colors.error, fontSize: 12 },
    errorBox: { borderWidth: 1, borderColor: colors.error + '55', borderRadius: 10, backgroundColor: colors.error + '15', padding: 10, gap: 4 },
    panelTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    errorBoxTitle: { color: colors.error, fontSize: 12, fontWeight: '800' },
    errorBoxItem: { color: colors.error, fontSize: 12 },
    stepActions: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
    navAction: { minHeight: 40, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    navActionText: { color: colors.textPrimary, fontWeight: '800', fontSize: 12 },
    reviewGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    reviewItem: { flexGrow: 1, flexBasis: 160, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.backgroundLight, padding: 10, gap: 4 },
    reviewLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '800' },
    reviewValue: { color: colors.textPrimary, fontSize: 13, fontWeight: '700' },
    reviewList: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.backgroundLight, padding: 10, gap: 5 },
    reviewListWarning: { borderColor: colors.warning + '55', backgroundColor: colors.warningLight },
    reviewListSuccess: { borderColor: colors.success + '55', backgroundColor: colors.successLight },
    reviewListTitle: { color: colors.textSecondary, fontSize: 12, fontWeight: '800' },
    reviewListItem: { color: colors.textPrimary, fontSize: 12 },
    secondaryAction: { flex: 1, borderWidth: 1, borderColor: colors.primary, borderRadius: 10, padding: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary + '12', minHeight: 44 },
    secondaryText: { color: colors.primary, fontWeight: '800', fontSize: 13 },
    primaryAction: { flex: 1, borderRadius: 10, padding: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, minHeight: 44 },
    primaryText: { color: colors.onPrimary, fontWeight: '800', fontSize: 13 },
    dim: { opacity: 0.55 },
    chipPast: { borderStyle: 'dashed', backgroundColor: colors.backgroundLight, opacity: 0.6 },
    chipTextPast: { color: colors.textDisabled, textDecorationLine: 'line-through' },
  });
