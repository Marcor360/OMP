import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import type { UserImportItem, UserImportPreview } from '@/functions/src/shared/user-import';
import { useContentColumn } from '@/src/components/layout/content-width';
import { ThemedText } from '@/src/components/themed-text';
import { ImportButton } from '@/src/features/user-import/components/ImportButton';
import { ImportItemCard } from '@/src/features/user-import/components/ImportItemCard';
import { useI18n } from '@/src/i18n/index';
import { type AppColors, useAppColors } from '@/src/styles';

interface ImportReviewProps {
  items: UserImportItem[];
  /** Ausente si el archivo tiene celdas que no se entienden y aun no se comparo. */
  seats?: UserImportPreview['seats'];
  onApply: (confirmDeletes: boolean) => void;
  onChooseAnother: () => void;
}

export function ImportReview({ items, seats, onApply, onChooseAnother }: ImportReviewProps) {
  const { t } = useI18n();
  const colors = useAppColors();
  const column = useContentColumn('detail');
  const styles = createStyles(colors);
  const [confirmsDeletes, setConfirmsDeletes] = useState(false);

  const count = (action: UserImportItem['action']) =>
    items.filter((item) => item.action === action && item.errors.length === 0).length;
  const failing = items.filter(({ errors }) => errors.length > 0);
  const changing = items.filter(({ action, errors }) => action !== 'unchanged' && errors.length === 0);
  const deletes = count('delete');
  const exceedsSeats = seats !== undefined && seats.after > seats.limit && seats.after > seats.active;
  const canApply = failing.length === 0 && changing.length > 0 && !exceedsSeats && (deletes === 0 || confirmsDeletes);
  const summary = [
    { label: t('users.import.summary.errors'), value: failing.length, color: colors.error },
    ...(seats ? [
      { label: t('users.import.summary.create'), value: count('create'), color: colors.success },
      { label: t('users.import.summary.update'), value: count('update'), color: colors.primary },
      { label: t('users.import.summary.delete'), value: deletes, color: colors.error },
      { label: t('users.import.summary.unchanged'), value: count('unchanged'), color: colors.textMuted },
    ] : []),
  ];

  return (
    <View style={styles.container}>
      <FlatList
        data={[...failing, ...changing]}
        keyExtractor={({ line }) => String(line)}
        renderItem={({ item }) => <ImportItemCard item={item} />}
        contentContainerStyle={[styles.list, column]}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.summary}>
              {summary.map(({ label, value, color }) => (
                <View key={label} style={styles.stat}>
                  <ThemedText style={[styles.statValue, { color: value > 0 ? color : colors.textMuted }]}>{value}</ThemedText>
                  <ThemedText style={styles.statLabel}>{label}</ThemedText>
                </View>
              ))}
            </View>
            {failing.length > 0 ? <ThemedText style={styles.error}>{t('users.import.fixErrors')}</ThemedText> : null}
            {failing.length + changing.length === 0 ? <ThemedText style={styles.text}>{t('users.import.nothing')}</ThemedText> : null}
            {seats ? (
              <ThemedText style={exceedsSeats ? styles.error : styles.text}>
                {t(exceedsSeats ? 'users.import.seatsExceeded' : 'users.import.seats', { after: seats.after, limit: seats.limit })}
              </ThemedText>
            ) : null}
          </View>
        }
      />
      <View style={styles.footer}>
        {deletes > 0 && failing.length === 0 ? (
          <Pressable
            style={styles.confirm}
            onPress={() => setConfirmsDeletes((current) => !current)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: confirmsDeletes }}
          >
            <Ionicons name={confirmsDeletes ? 'checkbox' : 'square-outline'} size={22} color={colors.error} />
            <ThemedText style={styles.confirmText}>{t('users.import.confirmDelete', { count: deletes })}</ThemedText>
          </Pressable>
        ) : null}
        <View style={styles.actions}>
          <ImportButton label={t('users.import.choose.another')} variant="secondary" onPress={onChooseAnother} />
          {changing.length > 0 ? (
            <ImportButton
              label={t('users.import.apply', { count: changing.length })}
              disabled={!canApply}
              onPress={() => onApply(confirmsDeletes)}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    container: { flex: 1 },
    list: { padding: 16, gap: 10 },
    header: { gap: 10, marginBottom: 4 },
    summary: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    stat: {
      flexGrow: 1,
      minWidth: 90,
      alignItems: 'center',
      paddingVertical: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    statValue: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
    statLabel: { fontSize: 12, color: colors.textMuted },
    text: { fontSize: 13, color: colors.textSecondary },
    error: { fontSize: 13, color: colors.error },
    footer: { gap: 12, padding: 16, borderTopWidth: 1, borderTopColor: colors.border },
    confirm: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    confirmText: { flex: 1, fontSize: 13, color: colors.textPrimary },
    actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10 },
  });
