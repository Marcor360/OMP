import React, { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, findNodeHandle, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { capitalizeFirst } from '@/src/utils/capitalize-first';
import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { LoadingState } from '@/src/components/common/LoadingState';
import { useContentColumn } from '@/src/components/layout/content-width';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { useUser } from '@/src/context/user-context';
import { useI18n } from '@/src/i18n';
import { isFirebaseErrorCode } from '@/src/lib/firebase/errors';
import {
  buildMeetingProgramFromMeeting,
  getZoomFieldsFromSections,
} from '@/src/services/meetings/meeting-program-utils';
import {
  extractWeekendSessionsFromSections,
  getWeekendRegisteredDisplayName,
  getWeekendSpeakerDisplayName,
} from '@/src/services/meetings/weekend-meeting-adapter';
import { deleteMeeting, getMeetingById } from '@/src/services/meetings/meetings-service';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { Meeting } from '@/src/types/meeting';
import { MeetingColorToken, MeetingProgramSection } from '@/src/types/meeting/program';
import { copyToClipboard } from '@/src/utils/clipboard/clipboard';
import { formatDate } from '@/src/utils/dates/dates';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { canManageMeetings } from '@/src/utils/permissions/permissions';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';
import { getErrorText } from '@/src/utils/errors/error-text';

const SECTION_COLOR_MAP: Record<MeetingColorToken, string> = {
  blue: '#3E7FA3',
  indigo: '#5A70B7',
  orange: '#D29A00',
  red: '#C52D11',
  green: '#2B7F00',
  teal: '#3E9C86',
  dark: '#3C3E41',
};

const normalizeText = (value: string | undefined): string | undefined => {
  if (!value) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

export function MeetingDetailScreen() {
  const { id, assignmentKey } = useLocalSearchParams<{ id: string; assignmentKey?: string }>();
  const router = useRouter();
  const { appUser, congregationId, loadingProfile, profileError } = useUser();
  const { t } = useI18n();
  const colors = useAppColors();
  const column = useContentColumn('detail');
  const styles = createStyles(colors);

  const unassignedLabel = t('assignments.detailSection.unassigned');

  const [deleting, setDeleting] = useState(false);
  const canManage = canManageMeetings(appUser);
  const requestKey = congregationId && id ? `${congregationId}:${id}:${canManage}` : null;
  const [meetingState, setMeetingState] = useState<{
    requestKey: string | null;
    meeting: Meeting | null;
    error: string | null;
  }>({ requestKey: null, meeting: null, error: null });
  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const highlightedRef = useRef<ComponentRef<typeof View>>(null);

  useEffect(() => {
    if (loadingProfile || !congregationId || !id || !requestKey) return;

    let active = true;

    void getMeetingById(congregationId, id)
      .then((doc) => {
        if (!active) return;
        if (!doc) {
          setMeetingState({ requestKey, meeting: null, error: getErrorText('REU-001') });
          return;
        }

        if (!canManage && doc.publicationStatus !== 'published') {
          setMeetingState({ requestKey, meeting: null, error: getErrorText('PER-007') });
          return;
        }

        setMeetingState({ requestKey, meeting: doc, error: null });
      })
      .catch((requestError) => {
        if (!active) return;
        // Las reglas niegan a los miembros una reunión sin publicar.
        const unpublished = !canManage && isFirebaseErrorCode(requestError, 'permission-denied');
        setMeetingState({
          requestKey,
          meeting: null,
          error: unpublished ? getErrorText('PER-007') : formatFirestoreError(requestError),
        });
      });

    return () => {
      active = false;
    };
  }, [canManage, congregationId, id, loadingProfile, requestKey]);

  const hasCurrentMeeting = meetingState.requestKey === requestKey;
  const loading = loadingProfile || Boolean(requestKey && !hasCurrentMeeting);
  const meeting = hasCurrentMeeting ? meetingState.meeting : null;
  const error = !requestKey && !loadingProfile
    ? profileError ?? getErrorText('SES-004')
    : hasCurrentMeeting ? meetingState.error : null;

  const sections = useMemo(() => (meeting ? buildMeetingProgramFromMeeting(meeting) : []), [meeting]);
  const weekendSessions = useMemo(
    () => extractWeekendSessionsFromSections(sections),
    [sections]
  );

  useEffect(() => {
    if (!assignmentKey || !meeting) return;

    const timer = setTimeout(() => {
      const scrollNode = findNodeHandle(scrollViewRef.current);
      if (!scrollNode || !highlightedRef.current) return;
      highlightedRef.current.measureLayout(
        scrollNode,
        (_x, y) => scrollViewRef.current?.scrollTo({ y: Math.max(y - 16, 0), animated: true }),
        () => undefined
      );
    }, 300);

    return () => clearTimeout(timer);
  }, [assignmentKey, meeting]);

  const zoomFields = useMemo(() => getZoomFieldsFromSections(sections), [sections]);

  const zoomSummary = useMemo(() => {
    const values = [
      zoomFields.zoomMeetingId ? `ID: ${zoomFields.zoomMeetingId}` : undefined,
      zoomFields.zoomPasscode ? t('meetings.detail.zoomCode', { code: zoomFields.zoomPasscode }) : undefined,
      zoomFields.zoomLink ? t('meetings.detail.zoomLink', { link: zoomFields.zoomLink }) : undefined,
    ].filter((item): item is string => Boolean(item));

    return values.join('\n');
  }, [t, zoomFields.zoomLink, zoomFields.zoomMeetingId, zoomFields.zoomPasscode]);

  const copyZoomData = async () => {
    if (!zoomSummary) {
      showAlert('Zoom', t('meetings.detail.noZoom'));
      return;
    }

    try {
      await copyToClipboard(zoomSummary);
      showAlert('Zoom', t('meetings.detail.zoomCopied'));
    } catch (requestError) {
      showAlert(t('common.error'), formatFirestoreError(requestError));
    }
  };

  const requestDeleteMeeting = async () => {
    if (!meeting || !congregationId || deleting) return;

    const confirmed = await confirmAlert({
      title: t('meetings.management.alert.deleteTitle'),
      message: t('meetings.management.alert.deleteMessage'),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!confirmed) return;

    await executeDeleteMeeting();
  };

  const executeDeleteMeeting = async () => {
    if (!meeting || !congregationId) return;

    setDeleting(true);

    try {
      await deleteMeeting(congregationId, meeting.id);
      router.replace('/(protected)/meetings/manage' as never);
    } catch (requestError) {
      showAlert(t('common.error'), formatFirestoreError(requestError));
    } finally {
      setDeleting(false);
    }
  };

  if (loading || loadingProfile) return <LoadingState message={t('meetings.detail.loading')} />;
  if (error || !meeting) return <ErrorScreen title={t('tabs.meetings')} message={error ?? getErrorText('REU-001')} />;

  return (
    <ScreenContainer scrollable={false} padded={false} width="detail">
      <PageHeader
        title={t(meeting.type === 'midweek' ? 'meetings.detail.midweekTitle' : 'meetings.detail.weekendTitle')}
        showBack
        actions={
          canManage ? (
            <View style={styles.headerActions}>
              <TouchableOpacity style={styles.editBtn} onPress={() => router.push(`/(protected)/meetings/edit/${meeting.id}` as never)} accessibilityRole="button" accessibilityLabel={t('common.edit')}>
                <Ionicons name="pencil-outline" size={18} color={colors.primary} />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.deleteBtn, deleting && styles.dim]}
                onPress={requestDeleteMeeting}
                disabled={deleting}
                accessibilityRole="button"
                accessibilityLabel={t('common.delete')}
              >
                {deleting ? (
                  <ActivityIndicator size="small" color={colors.error} />
                ) : (
                  <Ionicons name="trash-outline" size={18} color={colors.error} />
                )}
              </TouchableOpacity>
            </View>
          ) : undefined
        }
      />

      <ScrollView ref={scrollViewRef} contentContainerStyle={[styles.content, column]} showsVerticalScrollIndicator={false}>
        <View style={styles.headerWrap}>
          <ThemedText style={styles.headerDate}>{capitalizeFirst(formatDate(meeting.meetingDate ?? meeting.startDate))}</ThemedText>
          <ThemedText style={styles.headerType}>{t(meeting.type === 'midweek' ? 'meeting.type.midweek' : 'meeting.type.weekend')}</ThemedText>
        </View>

        {(meeting.type === 'midweek' || meeting.meetingCategory === 'midweek') ? (
          sections.filter((section) => section.isEnabled !== false).map((section) => (
            <SectionCard
              key={section.sectionKey}
              section={section}
              colors={colors}
              styles={styles}
              highlightedAssignmentKey={assignmentKey}
              highlightedRef={highlightedRef}
              yourAssignmentLabel={t('meetingDetail.yourAssignment')}
            />
          ))
        ) : (
          <>
            {weekendSessions.map((session, index) => (
              <View key={session.id} style={styles.sectionCard}>
                <View style={[styles.sectionBanner, { backgroundColor: colors.primary }]}>
                  <ThemedText style={styles.sectionBannerText}>{t('meetings.weekend.session', { number: index + 1 })}</ThemedText>
                </View>

                <View style={styles.sectionBody}>
                  <View style={styles.assignmentWrap}>
                    <ThemedText style={styles.assignmentTitle}>{t('meetings.weekend.publicTalk')}</ThemedText>
                    <ThemedText style={styles.assignmentName}>
                      {normalizeText(session.publicTalk.discourseTitle) ?? t('meetings.detail.noTheme')}
                    </ThemedText>
                    <ThemedText style={styles.assignmentMeta}>
                      {t('meetings.detail.assigned', { name: getWeekendSpeakerDisplayName(session.publicTalk.speaker, unassignedLabel) })}
                    </ThemedText>
                  </View>

                  <View style={styles.assignmentWrap}>
                    <ThemedText style={styles.assignmentTitle}>{t('meetings.weekend.watchtowerStudy')}</ThemedText>
                    <ThemedText style={styles.assignmentName}>
                      {normalizeText(session.watchtowerStudy.theme) ?? t('meetings.detail.noTheme')}
                    </ThemedText>
                    <ThemedText style={styles.assignmentMeta}>
                      {t('meetings.detail.conductor', { name: getWeekendRegisteredDisplayName(session.watchtowerStudy.conductor, unassignedLabel) })}
                    </ThemedText>
                    <ThemedText style={styles.assignmentMeta}>
                      {t('meetings.detail.reader', { name: getWeekendRegisteredDisplayName(session.watchtowerStudy.reader, unassignedLabel) })}
                    </ThemedText>
                  </View>
                </View>
              </View>
            ))}

            {sections
              .filter((section) => section.sectionType === 'dynamic' && section.isEnabled !== false)
              .map((section) => (
                <SectionCard
                  key={section.sectionKey}
                  section={section}
                  colors={colors}
                  styles={styles}
                  highlightedAssignmentKey={assignmentKey}
                  highlightedRef={highlightedRef}
                  yourAssignmentLabel={t('meetingDetail.yourAssignment')}
                />
              ))}
          </>
        )}

        {(zoomFields.zoomLink || zoomFields.zoomMeetingId || zoomFields.zoomPasscode) ? (
          <TouchableOpacity style={styles.zoomCopyBtn} onPress={copyZoomData} activeOpacity={0.8} accessibilityRole="button">
            <Ionicons name="copy-outline" size={16} color={colors.infoDark} />
            <ThemedText style={styles.zoomCopyText}>{t('meetings.detail.copyZoom')}</ThemedText>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </ScreenContainer>
  );
}

function SectionCard({
  section,
  colors,
  styles,
  highlightedAssignmentKey,
  highlightedRef,
  yourAssignmentLabel,
}: {
  section: MeetingProgramSection;
  colors: AppColorSet;
  styles: ReturnType<typeof createStyles>;
  highlightedAssignmentKey?: string;
  highlightedRef: React.RefObject<ComponentRef<typeof View> | null>;
  yourAssignmentLabel: string;
}) {
  const { t } = useI18n();
  const sectionColor = section.colorToken ? SECTION_COLOR_MAP[section.colorToken] : colors.secondary;

  return (
    <View style={styles.sectionCard}>
      <View style={[styles.sectionBanner, { backgroundColor: sectionColor }]}>
        <ThemedText style={styles.sectionBannerText}>{section.title}</ThemedText>
      </View>

      <View style={styles.sectionBody}>
        {section.assignments.length === 0 ? (
          <ThemedText style={styles.emptyLine}>{t('meetings.detail.unavailable')}</ThemedText>
        ) : (
          section.assignments.map((assignment) => {
            const names = assignment.assignees
              .map((assignee) => normalizeText(assignee.assigneeNameSnapshot))
              .filter((name): name is string => Boolean(name));

            const themeLabel = normalizeText(assignment.roleLabel);
            const durationLabel =
              typeof assignment.durationMinutes === 'number' && Number.isFinite(assignment.durationMinutes)
                ? t('meetings.detail.duration', { minutes: assignment.durationMinutes })
                : undefined;
            const isHighlighted = Boolean(highlightedAssignmentKey) && assignment.assignmentKey === highlightedAssignmentKey;

            return (
              <View
                key={assignment.assignmentKey}
                ref={isHighlighted ? highlightedRef : undefined}
                style={[styles.assignmentWrap, isHighlighted && styles.assignmentWrapHighlighted]}
              >
                {isHighlighted ? <ThemedText style={styles.yourAssignmentTag}>{yourAssignmentLabel}</ThemedText> : null}
                <ThemedText style={styles.assignmentTitle}>{assignment.title}</ThemedText>
                {themeLabel ? <ThemedText style={styles.assignmentMeta}>{t('meetings.detail.theme', { theme: themeLabel })}</ThemedText> : null}
                {durationLabel ? <ThemedText style={styles.assignmentMeta}>{durationLabel}</ThemedText> : null}
                <ThemedText style={styles.assignmentName}>
                  {names.length > 0
                    ? names.join(', ')
                    : assignment.assignmentScope === 'internal'
                      ? t('meetings.detail.nobody')
                      : t('meetings.detail.unavailable')}
                </ThemedText>
              </View>
            );
          })
        )}
      </View>
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    content: { padding: 14, paddingBottom: 28, gap: 12 },
    headerWrap: { paddingHorizontal: 4, gap: 2, alignItems: 'center' },
    headerDate: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
    headerType: { fontSize: 13, color: colors.textMuted, fontWeight: '600' },
    sectionCard: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.surface, overflow: 'hidden' },
    sectionBanner: { paddingVertical: 8, paddingHorizontal: 10, alignItems: 'center' },
    sectionBannerText: { color: colors.onPrimary, fontSize: 13, fontWeight: '800', textTransform: 'uppercase' },
    sectionBody: { padding: 12, gap: 10 },
    assignmentWrap: { gap: 2 },
    assignmentWrapHighlighted: {
      borderWidth: 1,
      borderColor: colors.primary,
      backgroundColor: colors.primary + '12',
      borderRadius: 8,
      padding: 8,
      marginHorizontal: -8,
    },
    yourAssignmentTag: { color: colors.primary, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
    assignmentTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
    assignmentMeta: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
    assignmentName: { fontSize: 14, color: colors.textPrimary },
    emptyLine: { fontSize: 14, color: colors.textMuted },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    editBtn: { padding: 8, borderRadius: 8, backgroundColor: colors.primary + '18' },
    deleteBtn: { padding: 8, borderRadius: 8, backgroundColor: colors.error + '16' },
    zoomCopyBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: colors.info + '66', borderRadius: 10, backgroundColor: colors.infoLight, paddingVertical: 10, marginTop: 4 },
    zoomCopyText: { color: colors.infoDark, fontWeight: '700', fontSize: 13 },
    dim: { opacity: 0.55 },
  });
