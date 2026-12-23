import { StyleSheet, View } from 'react-native';

import type { UserImportItem, UserImportIssue } from '@/functions/src/shared/user-import';
import { ThemedText } from '@/src/components/themed-text';
import { fieldLabel, formatImportValue, type Translate } from '@/src/features/user-import/template-columns';
import { useI18n } from '@/src/i18n/index';
import { type AppColors, useAppColors } from '@/src/styles';

const issueText = ({ code, field, value = '' }: UserImportIssue, t: Translate): string =>
  t(`users.import.issue.${code}`, { field: field ? fieldLabel(field, t) : '', value });

const actionColor = (action: UserImportItem['action'], colors: AppColors): string =>
  ({ create: colors.success, update: colors.primary, delete: colors.error, unchanged: colors.textMuted })[action];

interface ImportItemCardProps {
  item: Pick<UserImportItem, 'line' | 'name' | 'action' | 'similarTo'> & Partial<Pick<UserImportItem, 'changes' | 'errors'>>;
  /** Texto adicional, como el correo generado o el motivo de un fallo. */
  note?: string;
  noteIsError?: boolean;
}

export function ImportItemCard({ item, note, noteIsError = false }: ImportItemCardProps) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);
  const { line, name, action, similarTo, changes = [], errors = [] } = item;
  const color = actionColor(action, colors);

  return (
    <View style={[styles.card, (errors.length > 0 || noteIsError) && styles.cardError]}>
      <View style={styles.header}>
        <ThemedText style={styles.name}>{name || t('users.import.row', { line })}</ThemedText>
        <ThemedText style={styles.line}>{t('users.import.row', { line })}</ThemedText>
        {action !== 'unchanged' ? (
          <ThemedText style={[styles.badge, { color, borderColor: color }]}>{t(`users.import.action.${action}`)}</ThemedText>
        ) : null}
      </View>
      {changes.map(({ field, from, to }) => (
        <ThemedText key={field} style={styles.change}>
          {t('users.import.change', {
            field: fieldLabel(field, t), from: formatImportValue(field, from, t), to: formatImportValue(field, to, t),
          })}
        </ThemedText>
      ))}
      {similarTo ? <ThemedText style={styles.warning}>{t('users.import.similar', { name: similarTo })}</ThemedText> : null}
      {errors.map((issue, index) => (
        <ThemedText key={`${issue.code}-${index}`} style={styles.error}>{issueText(issue, t)}</ThemedText>
      ))}
      {note ? <ThemedText selectable style={noteIsError ? styles.error : styles.change}>{note}</ThemedText> : null}
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    card: {
      gap: 4,
      padding: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    cardError: { borderColor: colors.error },
    header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    name: { flexShrink: 1, fontSize: 15, fontWeight: '600', color: colors.textPrimary },
    line: { fontSize: 12, color: colors.textMuted },
    badge: { marginLeft: 'auto', fontSize: 12, fontWeight: '700', borderWidth: 1, borderRadius: 999, paddingHorizontal: 8 },
    change: { fontSize: 13, color: colors.textSecondary },
    warning: { fontSize: 13, color: colors.warning },
    error: { fontSize: 13, color: colors.error },
  });
