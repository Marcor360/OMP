import { FlatList, StyleSheet, View } from 'react-native';

import type { UserImportResult } from '@/functions/src/shared/user-import';
import { useContentColumn } from '@/src/components/layout/content-width';
import { ThemedText } from '@/src/components/themed-text';
import { ImportButton } from '@/src/features/user-import/components/ImportButton';
import { ImportItemCard } from '@/src/features/user-import/components/ImportItemCard';
import { useI18n } from '@/src/i18n/index';
import { type AppColors, useAppColors } from '@/src/styles';
import { formatFirestoreError } from '@/src/utils/errors/errors';

interface ImportResultsProps {
  results: UserImportResult[];
  pendingCount: number;
  error?: string;
  onReviewPending: () => void;
  onFinish: () => void;
}

export function ImportResults({ results, pendingCount, error, onReviewPending, onFinish }: ImportResultsProps) {
  const { t } = useI18n();
  const styles = createStyles(useAppColors());
  const column = useContentColumn('detail');
  const applied = results.filter(({ ok }) => ok);
  const failed = results.filter(({ ok }) => !ok);

  const note = ({ ok, email, errors, message }: UserImportResult): string | undefined => {
    if (ok) return email ? t('users.import.result.email', { email }) : undefined;
    // El servidor manda el mensaje original; el catálogo lo traduce. Sin mensaje fue un fallo interno.
    return errors ? undefined : formatFirestoreError(message ? { message } : { code: 'internal' });
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={[...failed, ...applied]}
        keyExtractor={({ line }) => String(line)}
        renderItem={({ item }) => <ImportItemCard item={item} note={note(item)} noteIsError={!item.ok} />}
        contentContainerStyle={[styles.list, column]}
        ListHeaderComponent={
          <View style={styles.header} accessibilityLiveRegion="polite">
            {error ? <ThemedText style={styles.error}>{t('users.import.result.interrupted', { error })}</ThemedText> : null}
            <ThemedText style={styles.title}>{t('users.import.result.ok', { count: applied.length })}</ThemedText>
            {failed.length > 0 ? (
              <ThemedText style={styles.error}>{t('users.import.result.failed', { count: failed.length })}</ThemedText>
            ) : null}
          </View>
        }
      />
      <View style={styles.footer}>
        {pendingCount > 0 ? (
          <ImportButton label={t('users.import.result.retry')} variant="secondary" onPress={onReviewPending} />
        ) : null}
        <ImportButton label={t('users.import.result.finish')} onPress={onFinish} />
      </View>
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    container: { flex: 1 },
    list: { padding: 16, gap: 10 },
    header: { gap: 6, marginBottom: 4 },
    title: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
    error: { fontSize: 13, color: colors.error },
    footer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'flex-end',
      gap: 10,
      padding: 16,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
  });
