import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { LoadingState } from '@/src/components/common/LoadingState';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { useUser } from '@/src/context/user-context';
import { useI18n } from '@/src/i18n/index';
import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { EventText } from '@/src/modules/events/components/EventPlanningFields';
import { AssignmentMonthPicker } from '@/src/modules/assignments/components/AssignmentMonthPicker';
import { printHtml } from '@/src/modules/printing/services/print-html';
import { buildPrintableList } from '@/src/modules/printing/services/print-list-service';
import type { PrintListKey } from '@/src/modules/printing/types/printing.types';
import { parseStartTime } from '@/src/modules/printing/utils/midweek-rows';
import { getPrintableLists } from '@/src/modules/printing/utils/print-lists';
import { getPrintPeriod, PRINT_MONTH_COUNTS, type PrintMonthCount } from '@/src/modules/printing/utils/print-period';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { formatFirestoreError } from '@/src/utils/errors/errors';

export function PrintListsScreen() {
  const { list: requestedList } = useLocalSearchParams<{ list?: string }>();
  const { appUser, congregationId, loadingProfile } = useUser();
  const { language, locale, t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);
  const [chosenList, setChosenList] = useState<PrintListKey | null>(null);
  const [firstMonth, setFirstMonth] = useState(() => new Date());
  const [months, setMonths] = useState<PrintMonthCount>(1);
  const [startTime, setStartTime] = useState('');
  const [preparing, setPreparing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (loadingProfile) return <LoadingState message={t('common.loading')} />;

  const lists = getPrintableLists(appUser);
  const selected = lists.find(({ key }) => key === (chosenList ?? requestedList)) ?? lists[0];
  if (!congregationId || !selected) {
    return <ErrorScreen denied title={t('printing.title')} message={t('printing.noPermission')} />;
  }

  const change = (apply: () => void) => {
    setNotice(null);
    apply();
  };

  const handlePrint = async () => {
    const usesStartTime = selected.key === 'midweek' && startTime.trim() !== '';
    const startMinutes = usesStartTime ? parseStartTime(startTime) : undefined;
    if (usesStartTime && startMinutes === undefined) {
      setNotice(t('printing.invalidStartTime'));
      return;
    }
    setNotice(null);
    setPreparing(true);
    try {
      const document = await buildPrintableList({
        list: selected.key,
        congregationId,
        period: getPrintPeriod(firstMonth, months),
        startMinutes,
        i18n: { language, locale, t },
      });
      if (document) await printHtml(document);
      else setNotice(t('printing.empty'));
    } catch (error) {
      setNotice(formatFirestoreError(error));
    } finally {
      setPreparing(false);
    }
  };

  return (
    <ScreenContainer width="form">
      <PageHeader title={t('printing.title')} subtitle={t('printing.subtitle')} showBack />

      <View style={styles.section}>
        <ThemedText style={styles.sectionTitle} heading={2}>{t('printing.chooseList')}</ThemedText>
        {lists.map(({ key, dated }) => {
          const isSelected = key === selected.key;
          return (
            <TouchableOpacity
              key={key}
              style={[styles.option, isSelected && styles.optionSelected]}
              onPress={() => change(() => setChosenList(key))}
              disabled={preparing}
              accessibilityRole="button"
              {...accessibilityStateProps({ selected: isSelected })}
            >
              <Ionicons name={dated ? 'calendar-outline' : 'people-outline'} size={20} color={colors.primary} />
              <View style={styles.optionText}>
                <ThemedText style={styles.optionTitle}>{t(`printing.lists.${key}.title`)}</ThemedText>
                <ThemedText style={styles.hint}>{t(`printing.lists.${key}.description`)}</ThemedText>
              </View>
              {isSelected ? <Ionicons name="checkmark-circle" size={20} color={colors.primary} /> : null}
            </TouchableOpacity>
          );
        })}
      </View>

      {selected.dated ? (
        <View style={styles.section}>
          <ThemedText style={styles.sectionTitle} heading={2}>{t('printing.firstMonth')}</ThemedText>
          <AssignmentMonthPicker month={firstMonth} onChange={(month) => change(() => setFirstMonth(month))} />
          <ThemedText style={styles.sectionTitle} heading={2}>{t('printing.monthCount')}</ThemedText>
          <View style={styles.monthRow}>
            {PRINT_MONTH_COUNTS.map((count) => (
              <TouchableOpacity
                key={count}
                style={[styles.monthOption, count === months && styles.optionSelected]}
                onPress={() => change(() => setMonths(count))}
                disabled={preparing}
                accessibilityRole="button"
                {...accessibilityStateProps({ selected: count === months })}
              >
                <ThemedText style={styles.optionTitle}>{t('printing.months', { count })}</ThemedText>
              </TouchableOpacity>
            ))}
          </View>
          {selected.key === 'midweek' ? (
            <>
              <EventText
                label={t('printing.startTime')}
                value={startTime}
                onChangeText={(value) => change(() => setStartTime(value))}
                placeholder="19:00"
                maxLength={5}
                editable={!preparing}
              />
              <ThemedText style={styles.hint}>{t('printing.startTimeHint')}</ThemedText>
            </>
          ) : null}
          <ThemedText style={styles.hint}>{t('printing.publishedOnly')}</ThemedText>
        </View>
      ) : (
        <ThemedText style={[styles.hint, styles.section]}>{t('printing.byPeople')}</ThemedText>
      )}

      {notice ? <ThemedText style={styles.notice} accessibilityRole="alert">{notice}</ThemedText> : null}

      <TouchableOpacity
        style={[styles.printButton, preparing && styles.disabled]}
        onPress={() => void handlePrint()}
        disabled={preparing}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={t(preparing ? 'printing.preparing' : 'printing.action')}
      >
        <Ionicons name="print-outline" size={20} color={colors.onPrimary} />
        <ThemedText style={styles.printButtonText}>{t(preparing ? 'printing.preparing' : 'printing.action')}</ThemedText>
      </TouchableOpacity>
      <ThemedText style={[styles.hint, styles.centered]}>{t('printing.pdfHint')}</ThemedText>
    </ScreenContainer>
  );
}

const createStyles = (colors: AppColorSet) => StyleSheet.create({
  section: { marginTop: 20, gap: 10 },
  sectionTitle: { color: colors.textPrimary, fontSize: 15, fontWeight: '800' },
  option: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12,
    borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surface,
  },
  optionSelected: { borderColor: colors.primary, backgroundColor: colors.primary + '14' },
  optionText: { flex: 1, gap: 2 },
  optionTitle: { color: colors.textPrimary, fontSize: 14, fontWeight: '700' },
  hint: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  centered: { textAlign: 'center', marginTop: 8 },
  monthRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  monthOption: {
    flexGrow: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12,
    borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surface,
  },
  notice: {
    marginTop: 16, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.warning + '55',
    backgroundColor: colors.warning + '18', color: colors.warning, fontSize: 13, fontWeight: '700',
  },
  printButton: {
    marginTop: 20, minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderRadius: 12, backgroundColor: colors.primary,
  },
  printButtonText: { color: colors.onPrimary, fontSize: 16, fontWeight: '800' },
  disabled: { opacity: 0.6 },
});
