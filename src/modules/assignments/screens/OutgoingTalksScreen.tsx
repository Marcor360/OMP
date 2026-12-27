import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { reachesMonthlyLimit } from '@/functions/src/shared/monthly-limits';
import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { useTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import { type I18nContextType, useI18n } from '@/src/i18n/index';

import { unavailableUserIdsOn } from '@/functions/src/shared/unavailability';
import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { DatePickerModal } from '@/src/components/forms/DatePickerModal';
import { UserSelectField } from '@/src/components/forms/UserSelectField';
import { LoadingState } from '@/src/components/common/LoadingState';
import { useContentColumn } from '@/src/components/layout/content-width';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { showAlert } from '@/src/utils/ui/alerts';
import { useUser } from '@/src/context/user-context';
import {
  cancelOutgoingTalkByManager,
  completeOutgoingTalkByManager,
  createOutgoingTalkByManager,
  subscribeToOutgoingTalks,
  updateOutgoingTalkByManager,
} from '@/src/modules/assignments/services/outgoing-talks.service';
import {
  OutgoingTalk,
  OutgoingTalkStatus,
} from '@/src/modules/assignments/types/outgoing-talks.types';
import {
  canBeOutgoingSpeaker,
  isWeekendDateKey,
  resolveOutgoingTalkWeekRange,
} from '@/src/modules/assignments/utils/outgoing-talks';
import { getAllUsers } from '@/src/services/users/users-service';
import { getPlanningAvailability } from '@/src/services/hospitality-microphones/planning-availability';
import { parseDateKey } from '@/src/utils/dates/date-key';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { assertUserIsFreeForOutgoingTalk, getWeekendAssignedUserIdsForWeek } from '@/src/services/meetings/weekend-assignment-conflict-service';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { AppUser } from '@/src/types/user';
import { canManageOutgoingTalks } from '@/src/utils/permissions/permissions';

type FormErrors = {
  speakerUserId?: string;
  destinationCongregationName?: string;
  talkDate?: string;
  talkTime?: string;
  duplicate?: string;
};

const TALK_LINKS = [
  { route: 'meeting-talks', icon: 'calendar-outline', textKey: 'meetingTalks' },
  { route: 'talk-topics', icon: 'list-outline', textKey: 'talkTopics' },
] as const;

const getStatusLabel = (status: OutgoingTalkStatus, t: I18nContextType['t']): string => {
  if (status === 'scheduled') return t('assignments.statusScheduled');
  if (status === 'cancelled') return t('assignments.statusCancelled');
  return t('assignments.statusCompleted');
};

// También se registran salidas que ya pasaron.
const EARLIEST_TALK_DATE = '2000-01-01';

const initialDate = (): string => {
  const next = new Date();
  const day = next.getDay();
  const offset = day === 0 ? 0 : day < 6 ? 6 - day : 0;
  next.setDate(next.getDate() + offset);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
};

export function OutgoingTalksScreen() {
  const router = useRouter();
  const colors = useAppColors();
  const column = useContentColumn('detail');
  const formTarget = useTourTarget('outgoingTalks.form');
  const styles = createStyles(colors);
  const { appUser, congregationId, loadingProfile, profileError } = useUser();
  const { t, formatDate } = useI18n();

  const [talks, setTalks] = useState<OutgoingTalk[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [talksError, setTalksError] = useState<string | null>(null);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingTalk, setEditingTalk] = useState<OutgoingTalk | null>(null);
  const [speakerUserId, setSpeakerUserId] = useState('');
  const [destinationCongregationName, setDestinationCongregationName] = useState('');
  const [talkDate, setTalkDate] = useState(initialDate);
  const [talkTime, setTalkTime] = useState('10:00');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<OutgoingTalkStatus>('scheduled');
  const [errors, setErrors] = useState<FormErrors>({});

  const editingSpeakerId = editingTalk?.speakerUserId;
  const eligibleSpeakers = useMemo(
    () =>
      users.filter((user) => {
        const normalizedUser = {
          ...user,
          isElder: user.isElder === true || user.privileges?.isElder === true,
          isMinisterialServant:
            user.isMinisterialServant === true ||
            user.privileges?.isMinisterialServant === true,
        };
        return canBeOutgoingSpeaker(normalizedUser, congregationId ?? '') && (user.uid === editingSpeakerId || !user.participation || !user.participation.exhausted && user.participation.roles.includes('speaker'));
      }),
    [congregationId, editingSpeakerId, users]
  );

  const [suggesting, setSuggesting] = useState(false);
  const suggestionRequest = useRef(0);
  useEffect(() => {
    setSuggesting(false);
    return () => { suggestionRequest.current += 1; };
  }, [congregationId, talkDate, editingTalk, speakerUserId]);

  const suggestSpeaker = async () => {
    if (!congregationId || speakerUserId) return;
    const request = ++suggestionRequest.current;
    setSuggesting(true);
    try {
      const [availability, busy] = await Promise.all([
        getPlanningAvailability(congregationId, talkDate, talkDate),
        getWeekendAssignedUserIdsForWeek({ congregationId, weekDate: talkDate }),
      ]);
      if (request !== suggestionRequest.current) return;
      const week = resolveOutgoingTalkWeekRange(talkDate);
      const counts = new Map<string, number>();
      const lastDate = new Map<string, string>();
      for (const entry of availability.history) {
        if (entry.weekend && entry.date >= week.weekStartDate && entry.date <= week.weekEndDate) busy.add(entry.uid);
        if (entry.talk && entry.date.slice(0, 7) === talkDate.slice(0, 7)) counts.set(entry.uid, (counts.get(entry.uid) ?? 0) + 1);
        if (entry.date > (lastDate.get(entry.uid) ?? '')) lastDate.set(entry.uid, entry.date);
      }
      unavailableUserIdsOn(availability.unavailable, talkDate).forEach((uid) => busy.add(uid));
      const candidates = eligibleSpeakers.filter(user => user.participation && !busy.has(user.uid)
        && !reachesMonthlyLimit(user.monthlyLimits, 'outgoingTalks', counts.get(user.uid) ?? 0));
      candidates.sort((a, b) => (counts.get(a.uid) ?? 0) - (counts.get(b.uid) ?? 0)
        || (lastDate.get(a.uid) ?? '').localeCompare(lastDate.get(b.uid) ?? '') || a.uid.localeCompare(b.uid));
      if (candidates.length) setSpeakerUserId(current => current || candidates[0].uid);
      else showAlert(t('hospitality.noEligibleUsers'), t('hospitality.fillHelp'));
    } catch (error) {
      if (request === suggestionRequest.current) showAlert(t('hospitality.noEligibleUsers'), formatFirestoreError(error));
    } finally {
      if (request === suggestionRequest.current) setSuggesting(false);
    }
  };

  const canManage = canManageOutgoingTalks(appUser);

  useEffect(() => {
    if (loadingProfile) return;
    if (!congregationId || !canManage) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const unsubscribe = subscribeToOutgoingTalks(
      congregationId,
      (items) => {
        if (!cancelled) {
          setTalks(items);
          setTalksError(null);
          setLoading(false);
        }
      },
      (error) => {
        if (!cancelled) {
          setTalksError(formatFirestoreError(error));
          setLoading(false);
        }
      }
    );

    void getAllUsers(congregationId, { forceServer: true })
      .then((items) => {
        if (!cancelled) {
          setUsers(items);
          setUsersError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUsers([]);
          setUsersError(t('assignments.errorLoadUsers'));
        }
      });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [canManage, congregationId, loadingProfile, t]);

  const resetForm = () => {
    setEditingTalk(null);
    setSpeakerUserId('');
    setDestinationCongregationName('');
    setTalkDate(initialDate());
    setTalkTime('10:00');
    setNotes('');
    setStatus('scheduled');
    setErrors({});
  };

  const startEdit = (talk: OutgoingTalk) => {
    setEditingTalk(talk);
    setSpeakerUserId(talk.speakerUserId);
    setDestinationCongregationName(talk.destinationCongregationName);
    setTalkDate(talk.talkDate);
    setTalkTime(talk.talkTime);
    setNotes(talk.notes ?? '');
    setStatus(talk.status);
    setErrors({});
  };

  const formatDay = (dateKey: string): string => {
    const date = parseDateKey(dateKey);
    return date ? formatDate(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : dateKey;
  };

  const selectTalkDate = (date: string) => {
    setTalkDate(date);
    setErrors((current) => ({
      ...current,
      talkDate: isWeekendDateKey(date) ? undefined : t('assignments.errorDateWeekend'),
    }));
  };

  const validate = (): boolean => {
    const selectedSpeaker = eligibleSpeakers.find((user) => user.uid === speakerUserId);
    const week = resolveOutgoingTalkWeekRange(talkDate);
    const duplicate = talks.some((talk) => (
      talk.id !== editingTalk?.id &&
      talk.status === 'scheduled' &&
      status === 'scheduled' &&
      talk.speakerUserId === speakerUserId &&
      talk.weekStartDate === week.weekStartDate
    ));

    const nextErrors: FormErrors = {
      speakerUserId: !speakerUserId
        ? t('assignments.errorSpeakerRequired')
        : !selectedSpeaker
          ? t('assignments.errorSpeakerRole')
          : undefined,
      destinationCongregationName:
        destinationCongregationName.trim().length === 0
          ? t('assignments.errorDestCongRequired')
          : undefined,
      talkDate:
        talkDate.trim().length === 0
          ? t('assignments.errorDateRequired')
          : !isWeekendDateKey(talkDate)
            ? t('assignments.errorDateWeekend')
            : undefined,
      talkTime: talkTime.trim().length === 0 ? t('assignments.errorTimeRequired') : undefined,
      duplicate: duplicate
        ? t('assignments.errorDuplicate')
        : undefined,
    };

    setErrors(nextErrors);
    return !Object.values(nextErrors).some(Boolean);
  };

  const handleSave = async () => {
    if (!congregationId || !canManage) return;
    if (!validate()) return;

    setSaving(true);
    try {
      await assertUserIsFreeForOutgoingTalk({
        congregationId,
        speakerUserId,
        talkDate,
        excludeOutgoingTalkId: editingTalk?.id,
      });

      const payload = {
        congregationId,
        outgoingTalkId: editingTalk?.id,
        speakerUserId,
        destinationCongregationName: destinationCongregationName.trim(),
        talkDate,
        talkTime: talkTime.trim(),
        notes: notes.trim() || undefined,
        status,
      };

      if (editingTalk) {
        await updateOutgoingTalkByManager(payload);
        showAlert(t('common.success'), t('assignments.successUpdate'));
      } else {
        await createOutgoingTalkByManager(payload);
        showAlert(t('common.success'), t('assignments.successRegister'));
      }
      resetForm();
    } catch (error) {
      showAlert(t('common.error'), formatFirestoreError(error));
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (talk: OutgoingTalk, nextStatus: 'cancelled' | 'completed') => {
    if (!congregationId || !canManage) return;
    try {
      const payload = {
        congregationId,
        outgoingTalkId: talk.id,
        speakerUserId: talk.speakerUserId,
        destinationCongregationName: talk.destinationCongregationName,
        talkDate: talk.talkDate,
        talkTime: talk.talkTime,
      };

      if (nextStatus === 'cancelled') {
        await cancelOutgoingTalkByManager(payload);
      } else {
        await completeOutgoingTalkByManager(payload);
      }
    } catch (error) {
      showAlert(t('common.error'), formatFirestoreError(error));
    }
  };

  if (loadingProfile || loading) {
    return <LoadingState message={t('assignments.loadingOutgoing')} />;
  }

  if (!congregationId) {
    return <ErrorScreen title={t('assignments.outgoingTalksTitle')} message={profileError ?? t('assignments.noActiveCongregation')} />;
  }

  if (!canManage) {
    return (
      <ScreenContainer scrollable={false} padded={false} width="detail">
        <PageHeader title={t('assignments.outgoingTalksTitle')} showBack />
        <View style={styles.form}>
          <View style={styles.notice}>
            <ThemedText style={styles.noticeText}>
              {t('assignments.noPermissionManage')}
            </ThemedText>
          </View>
        </View>
      </ScreenContainer>
    );
  }

  const renderTalk = ({ item: talk }: { item: OutgoingTalk }) => (
    <View style={styles.talkCard}>
      <View style={styles.cardHeader}>
        <View style={styles.cardText}>
          <ThemedText style={styles.cardTitle}>{talk.speakerName}</ThemedText>
          <ThemedText style={styles.cardSubtitle}>
            {talk.destinationCongregationName} - {talk.talkDate} {talk.talkTime}
          </ThemedText>
        </View>
        <ThemedText style={styles.statusText}>{getStatusLabel(talk.status, t)}</ThemedText>
      </View>
      {talk.notes ? <ThemedText style={styles.hintText}>{talk.notes}</ThemedText> : null}
      <View style={styles.actions}>
        <TouchableOpacity style={styles.secondaryButton} onPress={() => startEdit(talk)} accessibilityRole="button">
          <ThemedText style={styles.secondaryText}>{t('assignments.editBtn')}</ThemedText>
        </TouchableOpacity>
        {talk.status === 'scheduled' ? (
          <>
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => void updateStatus(talk, 'cancelled')}
              accessibilityRole="button"
            >
              <ThemedText style={styles.secondaryText}>{t('assignments.cancelBtn')}</ThemedText>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => void updateStatus(talk, 'completed')}
              accessibilityRole="button"
            >
              <ThemedText style={styles.secondaryText}>{t('assignments.completeBtn')}</ThemedText>
            </TouchableOpacity>
          </>
        ) : null}
      </View>
    </View>
  );

  return (
    <ScreenContainer scrollable={false} padded={false} width="detail">
      <PageHeader title={t('assignments.outgoingTalksTitle')} subtitle={t('assignments.assignmentsSubtitle')} showBack />
      <FlatList
        data={talks}
        keyExtractor={(talk) => talk.id}
        renderItem={renderTalk}
        contentContainerStyle={[styles.listContent, column]}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.listHeader}>
            {TALK_LINKS.map(({ route, icon, textKey }) => (
              <TouchableOpacity
                key={route}
                style={styles.topicsLink}
                onPress={() => router.push(`/(protected)/assignments/${route}` as never)}
                accessibilityRole="link"
              >
                <Ionicons name={icon} size={18} color={colors.primary} />
                <View style={styles.cardText}>
                  <ThemedText style={styles.cardTitle}>{t(`${textKey}.title`)}</ThemedText>
                  <ThemedText style={styles.hintText}>{t(`${textKey}.subtitle`)}</ThemedText>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </TouchableOpacity>
            ))}
            <View {...formTarget} style={styles.section}>
              <View style={styles.sectionHeader}>
                <ThemedText style={styles.sectionTitle} heading={2}>
                  {editingTalk ? t('assignments.editOutgoingTalk') : t('assignments.registerOutgoingTalk')}
                </ThemedText>
                {editingTalk ? (
                  <TouchableOpacity style={styles.iconButton} onPress={resetForm} accessibilityRole="button" accessibilityLabel={t('common.cancel')}>
                    <Ionicons name="close-outline" size={18} color={colors.textPrimary} />
                  </TouchableOpacity>
                ) : null}
              </View>

              <Field label={t('assignments.speakerLabel')} error={errors.speakerUserId}>
                <UserSelectField
                  title={t('assignments.speakerLabel')}
                  users={eligibleSpeakers}
                  selectedUserId={speakerUserId}
                  placeholder={t('assignments.selectElderMs')}
                  emptyLabel={t('assignments.noActiveEldersMs')}
                  noSearchResultsLabel={t('assignments.noActiveEldersMs')}
                  hasError={Boolean(errors.speakerUserId)}
                  describeUser={(user) => [t(user.isElder ? 'assignments.elder' : 'assignments.ms'), user.email].filter(Boolean).join(' · ')}
                  onSelect={(user) => {
                    setSpeakerUserId(user.uid);
                    setErrors((current) => ({ ...current, speakerUserId: undefined }));
                  }}
                />

                {!speakerUserId && eligibleSpeakers.length > 0 && isWeekendDateKey(talkDate) && (
                  <TouchableOpacity accessibilityRole="button" style={styles.chip} disabled={suggesting || saving}
                    onPress={() => void suggestSpeaker()}>
                    <ThemedText>{t('assignments.suggestSpeaker')}</ThemedText>
                  </TouchableOpacity>
                )}
                {usersError ? <ThemedText style={styles.errorText}>{usersError}</ThemedText> : null}
                {eligibleSpeakers.length === 0 && !usersError ? (
                  <ThemedText style={styles.hintText}>
                    {t('assignments.noEldersMsHint')}
                  </ThemedText>
                ) : null}
                <ThemedText style={styles.hintText}>
                  {t('assignments.adminRoleHint')}
                </ThemedText>
              </Field>

              <Field label={t('assignments.destCongLabel')} error={errors.destinationCongregationName}>
                <TextInput
                  style={[styles.input, errors.destinationCongregationName && styles.inputError]}
                  value={destinationCongregationName}
                  onChangeText={setDestinationCongregationName}
                  placeholder={t('assignments.destCongPlaceholder')}
                  placeholderTextColor={colors.textDisabled}
                  accessibilityLabel={t('assignments.destCongLabel')}
                />
              </Field>

              <View style={styles.row}>
                <View style={styles.col}>
                  <Field label={t('assignments.dateLabel')} error={errors.talkDate}>
                    <TouchableOpacity
                      style={[styles.input, errors.talkDate && styles.inputError]}
                      onPress={() => setDatePickerVisible(true)}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('assignments.dateLabel')} ${formatDay(talkDate)}`}
                      accessibilityHint={t('common.datePickerDefaultTitle')}
                    >
                      <ThemedText style={styles.dateText}>{formatDay(talkDate)}</ThemedText>
                    </TouchableOpacity>
                  </Field>
                </View>
                <View style={styles.col}>
                  <Field label={t('assignments.timeLabel')} error={errors.talkTime}>
                    <TextInput
                      style={[styles.input, errors.talkTime && styles.inputError]}
                      value={talkTime}
                      onChangeText={setTalkTime}
                      placeholder="10:00"
                      placeholderTextColor={colors.textDisabled}
                      accessibilityLabel={t('assignments.timeLabel')}
                    />
                  </Field>
                </View>
              </View>

              <Field label={t('assignments.notesLabel')}>
                <TextInput
                  style={[styles.input, styles.textarea]}
                  value={notes}
                  onChangeText={setNotes}
                  multiline
                  placeholder={t('assignments.optional')}
                  placeholderTextColor={colors.textDisabled}
                  accessibilityLabel={t('assignments.notesLabel')}
                />
              </Field>

              {editingTalk ? (
                <Field label={t('assignments.statusLabel')}>
                  <View style={styles.chips}>
                    {(['scheduled', 'cancelled', 'completed'] as OutgoingTalkStatus[]).map((option) => {
                      const selected = status === option;
                      return (
                        <TouchableOpacity
                          key={option}
                          style={[styles.chip, selected && styles.chipActive]}
                          onPress={() => setStatus(option)}
                          accessibilityRole="button"
                          {...accessibilityStateProps({ selected: selected })}
                        >
                          <ThemedText style={[styles.chipText, selected && styles.chipTextActive]}>
                            {getStatusLabel(option, t)}
                          </ThemedText>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </Field>
              ) : null}

              {errors.duplicate ? <ThemedText style={styles.errorText}>{errors.duplicate}</ThemedText> : null}

              <TouchableOpacity
                style={[styles.primaryButton, saving && styles.disabled]}
                onPress={handleSave}
                disabled={saving}
                accessibilityRole="button"
              >
                {saving ? (
                  <ActivityIndicator color={colors.onPrimary} />
                ) : (
                  <ThemedText style={styles.primaryText}>
                    {editingTalk ? t('assignments.saveChanges') : t('assignments.registerOutgoingTalk')}
                  </ThemedText>
                )}
              </TouchableOpacity>
            </View>
            <ThemedText style={styles.sectionTitle} heading={2}>{t('assignments.scheduledTalks')}</ThemedText>
          </View>
        }
        ListEmptyComponent={talksError
          ? <ThemedText style={styles.errorText} accessibilityRole="alert">{talksError}</ThemedText>
          : <ThemedText style={styles.hintText}>{t('assignments.noTalks')}</ThemedText>}
      />
      <DatePickerModal
        visible={datePickerVisible}
        selectedDate={talkDate}
        minDate={EARLIEST_TALK_DATE}
        onSelectDate={selectTalkDate}
        onClose={() => setDatePickerVisible(false)}
      />
    </ScreenContainer>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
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
    form: { padding: 16, gap: 14, paddingBottom: 32 },
    section: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      backgroundColor: colors.surface,
      padding: 12,
      gap: 12,
    },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    sectionTitle: { color: colors.textSecondary, fontSize: 16, fontWeight: '800' },
    field: { gap: 6 },
    label: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.backgroundLight,
      color: colors.textPrimary,
      borderRadius: 9,
      paddingHorizontal: 10,
      paddingVertical: 9,
      fontSize: 14,
    },
    inputError: { borderColor: colors.error },
    textarea: { minHeight: 84, textAlignVertical: 'top' },
    row: { flexDirection: 'row', gap: 10 },
    col: { flex: 1 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      backgroundColor: colors.backgroundLight,
      paddingHorizontal: 10,
      paddingVertical: 7,
    },
    chipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
    chipText: { color: colors.textPrimary, fontSize: 12, fontWeight: '700' },
    chipTextActive: { color: colors.onPrimary },
    primaryButton: {
      backgroundColor: colors.primary,
      borderRadius: 10,
      padding: 13,
      alignItems: 'center',
    },
    primaryText: { color: colors.onPrimary, fontSize: 14, fontWeight: '800' },
    secondaryButton: {
      borderWidth: 1,
      borderColor: colors.primary + '66',
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 7,
      backgroundColor: colors.primary + '10',
    },
    secondaryText: { color: colors.primary, fontSize: 12, fontWeight: '800' },
    iconButton: {
      width: 32,
      height: 32,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    disabled: { opacity: 0.6 },
    dateText: { color: colors.textPrimary, fontSize: 14, lineHeight: 20 },
    hintText: { color: colors.textMuted, fontSize: 12 },
    errorText: { color: colors.error, fontSize: 12 },
    notice: {
      borderWidth: 1,
      borderColor: colors.warning + '66',
      backgroundColor: colors.warning + '20',
      borderRadius: 10,
      padding: 12,
    },
    noticeText: { color: colors.warning, fontSize: 13, fontWeight: '700' },
    listContent: { padding: 16, paddingBottom: 32 },
    listHeader: { gap: 14, marginBottom: 10 },
    topicsLink: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 44,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      backgroundColor: colors.surface,
      padding: 12,
    },
    talkCard: {
      marginBottom: 10,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      backgroundColor: colors.backgroundLight,
      padding: 10,
      gap: 10,
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    cardText: { flex: 1, gap: 2 },
    cardTitle: { color: colors.textPrimary, fontSize: 14, fontWeight: '800' },
    cardSubtitle: { color: colors.textMuted, fontSize: 12 },
    statusText: { color: colors.primary, fontSize: 12, fontWeight: '800' },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  });
