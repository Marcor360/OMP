import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import type { UserUnavailablePeriod } from '@/functions/src/shared/unavailability';
import { useTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import { EmptyState } from '@/src/components/common/EmptyState';
import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { LoadingState } from '@/src/components/common/LoadingState';
import { DatePickerModal } from '@/src/components/forms/DatePickerModal';
import { UserSelectField } from '@/src/components/forms/UserSelectField';
import { useContentColumn } from '@/src/components/layout/content-width';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { useUnavailability } from '@/src/modules/assignments/hooks/useUnavailability';
import {
  deleteUnavailablePeriod,
  saveUnavailablePeriod,
} from '@/src/modules/assignments/services/unavailability.service';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { formatDateKey, parseDateKey } from '@/src/utils/dates/date-key';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';

export function UnavailabilityScreen() {
  const colors = useAppColors();
  const column = useContentColumn('form');
  const formTarget = useTourTarget('availability.form');
  const styles = createStyles(colors);
  const { t, locale } = useI18n();
  const { appUser, canManage, congregationId, error, loading, periods, reload, uid, users } = useUnavailability();
  const [selectedUserId, setSelectedUserId] = useState<string>();
  const [startDate, setStartDate] = useState(() => formatDateKey(new Date()));
  const [endDate, setEndDate] = useState(startDate);
  const [pickerTarget, setPickerTarget] = useState<'start' | 'end' | null>(null);
  const [busy, setBusy] = useState(false);
  const usersById = useMemo(() => new Map(users.map((user) => [user.uid, user.displayName])), [users]);

  if (loading) return <LoadingState message={t('unavailability.loading')} />;
  if (!congregationId || !uid) return <ErrorScreen title={t('unavailability.title')} message={t('dashboard.noCongregation')} />;
  if (error) return <ErrorScreen title={t('unavailability.title')} message={error} onRetry={() => void reload()} />;

  const targetUid = selectedUserId ?? uid;
  const personName = (userId: string) =>
    usersById.get(userId) ?? (userId === uid ? appUser?.displayName : undefined) ?? t('unavailability.unknownPerson');
  const formatDay = (dateKey: string) =>
    parseDateKey(dateKey)?.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
      ?? dateKey;
  const formatPeriod = ({ startDate: start, endDate: end }: Pick<UserUnavailablePeriod, 'startDate' | 'endDate'>) =>
    start === end ? formatDay(start) : t('unavailability.range', { start: formatDay(start), end: formatDay(end) });

  const selectDate = (date: string) => {
    if (pickerTarget === 'start') {
      setStartDate(date);
      if (date > endDate) setEndDate(date);
    } else {
      setEndDate(date);
    }
    setPickerTarget(null);
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
      await reload();
    } catch (requestError) {
      showAlert(t('common.error'), formatFirestoreError(requestError));
    } finally {
      setBusy(false);
    }
  };

  const handleSave = () => run(async () => {
    const { assignedDates } = await saveUnavailablePeriod({
      startDate, endDate, ...(targetUid === uid ? {} : { userId: targetUid }),
    });
    if (assignedDates.length) {
      showAlert(t('unavailability.assignedTitle'), t(
        canManage ? 'unavailability.assignedManager' : 'unavailability.assignedOwn',
        { name: personName(targetUid), dates: assignedDates.map(formatDay).join(', ') }
      ));
    } else {
      showAlert(t('common.success'), t('unavailability.saved'));
    }
  });

  const handleDelete = async (period: UserUnavailablePeriod) => {
    const confirmed = await confirmAlert({
      title: t('unavailability.deleteTitle'),
      message: t('unavailability.deleteMessage', { name: personName(period.uid), period: formatPeriod(period) }),
      confirmLabel: t('unavailability.deleteAction'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!confirmed) return;
    await run(() => deleteUnavailablePeriod({
      startDate: period.startDate, endDate: period.endDate, ...(period.uid === uid ? {} : { userId: period.uid }),
    }));
  };

  const dateButton = (target: 'start' | 'end', label: string, value: string) => (
    <TouchableOpacity
      style={styles.dateButton}
      disabled={busy}
      onPress={() => setPickerTarget(target)}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${formatDay(value)}`}
    >
      <ThemedText style={styles.label}>{label}</ThemedText>
      <ThemedText style={styles.dateValue}>{formatDay(value)}</ThemedText>
    </TouchableOpacity>
  );

  const renderPeriod = ({ item }: { item: UserUnavailablePeriod }) => (
    <View style={styles.periodCard}>
      <View style={styles.periodText}>
        {canManage ? <ThemedText style={styles.periodName}>{personName(item.uid)}</ThemedText> : null}
        <ThemedText style={canManage ? styles.hint : styles.periodName}>{formatPeriod(item)}</ThemedText>
      </View>
      <TouchableOpacity
        style={styles.deleteButton}
        disabled={busy}
        onPress={() => void handleDelete(item)}
        accessibilityRole="button"
        accessibilityLabel={t('unavailability.deleteLabel', { name: personName(item.uid), period: formatPeriod(item) })}
      >
        <Ionicons name="trash-outline" size={18} color={colors.error} />
      </TouchableOpacity>
    </View>
  );

  return (
    <ScreenContainer scrollable={false} padded={false} width="form">
      <PageHeader title={t('unavailability.title')} subtitle={t('unavailability.subtitle')} showBack />
      <FlatList
        data={periods}
        keyExtractor={(period) => `${period.uid}:${period.startDate}`}
        renderItem={renderPeriod}
        contentContainerStyle={[styles.content, column]}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.header}>
            <View {...formTarget} style={styles.form}>
              {canManage ? (
                <View style={styles.field}>
                  <ThemedText style={styles.label}>{t('unavailability.person')}</ThemedText>
                  <UserSelectField
                    title={t('unavailability.person')}
                    users={users}
                    selectedUserId={targetUid}
                    selectedName={personName(targetUid)}
                    placeholder={t('unavailability.person')}
                    disabled={busy}
                    onSelect={(user) => setSelectedUserId(user.uid)}
                  />
                </View>
              ) : null}
              <View style={styles.dates}>
                {dateButton('start', t('unavailability.from'), startDate)}
                {dateButton('end', t('unavailability.to'), endDate)}
              </View>
              <ThemedText style={styles.hint}>{t('unavailability.privacy')}</ThemedText>
              <TouchableOpacity
                style={[styles.primaryButton, busy && styles.disabled]}
                disabled={busy}
                onPress={() => void handleSave()}
                accessibilityRole="button"
              >
                {busy
                  ? <ActivityIndicator color={colors.onPrimary} />
                  : <ThemedText style={styles.primaryText}>{t('unavailability.save')}</ThemedText>}
              </TouchableOpacity>
            </View>
            <ThemedText style={styles.sectionTitle} heading={2}>
              {t(canManage ? 'unavailability.listManager' : 'unavailability.listOwn')}
            </ThemedText>
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon="calendar-clear-outline"
            title={t('unavailability.emptyTitle')}
            description={t('unavailability.emptyDescription')}
          />
        }
      />
      {pickerTarget ? (
        <DatePickerModal
          visible
          title={t(pickerTarget === 'start' ? 'unavailability.from' : 'unavailability.to')}
          selectedDate={pickerTarget === 'start' ? startDate : endDate}
          minDate={pickerTarget === 'end' ? startDate : undefined}
          onSelectDate={selectDate}
          onClose={() => setPickerTarget(null)}
        />
      ) : null}
    </ScreenContainer>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    content: { padding: 16, paddingBottom: 32 },
    header: { gap: 14, marginBottom: 10 },
    form: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      backgroundColor: colors.surface,
      padding: 12,
      gap: 12,
    },
    field: { gap: 6 },
    label: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
    dates: { flexDirection: 'row', gap: 10 },
    dateButton: {
      flex: 1,
      minHeight: 48,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 9,
      backgroundColor: colors.backgroundLight,
      paddingHorizontal: 10,
      paddingVertical: 8,
      gap: 2,
    },
    dateValue: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
    hint: { color: colors.textMuted, fontSize: 12 },
    primaryButton: { backgroundColor: colors.primary, borderRadius: 10, padding: 13, alignItems: 'center' },
    primaryText: { color: colors.onPrimary, fontSize: 14, fontWeight: '800' },
    disabled: { opacity: 0.6 },
    sectionTitle: { color: colors.textSecondary, fontSize: 16, fontWeight: '800' },
    periodCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      backgroundColor: colors.surface,
      padding: 12,
    },
    periodText: { flex: 1, gap: 2 },
    periodName: { color: colors.textPrimary, fontSize: 14, fontWeight: '700' },
    deleteButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  });
