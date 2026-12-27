import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { UserSelectField } from '@/src/components/forms/UserSelectField';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { type ActiveCongregationUser, getActiveCongregationUsers } from '@/src/services/users/active-users-service';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { formatFirestoreError } from '@/src/utils/errors/errors';

import { MIDWEEK_DETAIL_KEYS, type MidweekDetails } from './meeting-form.mapper';

const MAX_LENGTH = 120;

type MidweekDetailsFieldsProps = {
  congregationId: string | null;
  details: MidweekDetails;
  disabled: boolean;
  onChange: (details: MidweekDetails) => void;
};

/** Lectura, canciones y oraciones del programa, en el orden en que se presentan. */
export function MidweekDetailsFields({ congregationId, details, disabled, onChange }: MidweekDetailsFieldsProps) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);
  const [users, setUsers] = useState<ActiveCongregationUser[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!congregationId) return;
    let active = true;
    getActiveCongregationUsers(congregationId)
      .then((people) => { if (active) setUsers(people); })
      .catch((cause: unknown) => { if (active) setError(formatFirestoreError(cause)); });
    return () => { active = false; };
  }, [congregationId]);

  return (
    <View style={styles.block}>
      <ThemedText style={styles.title} heading={2}>{t('meetings.editor.midweekDetails')}</ThemedText>
      <ThemedText style={styles.help}>{t('meetings.editor.midweekDetailsHelp')}</ThemedText>
      <View style={styles.fields}>
        {MIDWEEK_DETAIL_KEYS.map((key) => {
          const label = t(`meetings.editor.${key}`);
          const change = (value: string) => onChange({ ...details, [key]: value });
          return (
            <View key={key} style={styles.field}>
              <ThemedText style={styles.label}>{label}</ThemedText>
              {key === 'openingPrayer' || key === 'closingPrayer' ? (
                <UserSelectField
                  title={label}
                  users={users}
                  selectedUserId={users.find(({ displayName }) => displayName === details[key])?.uid}
                  selectedName={details[key]}
                  placeholder={t('meetings.editor.choosePerson')}
                  clearLabel={t('meetings.editor.noPerson')}
                  disabled={disabled}
                  onSelect={({ displayName }) => change(displayName)}
                  onClear={() => change('')}
                />
              ) : (
                <TextInput
                  style={styles.input}
                  value={details[key]}
                  onChangeText={change}
                  editable={!disabled}
                  maxLength={MAX_LENGTH}
                  placeholder={t(key === 'bibleReading' ? 'meetings.editor.readingExample' : 'meetings.editor.songExample')}
                  placeholderTextColor={colors.textDisabled}
                  accessibilityLabel={label}
                />
              )}
            </View>
          );
        })}
      </View>
      {error ? <ThemedText style={styles.error} accessibilityRole="alert">{error}</ThemedText> : null}
    </View>
  );
}

const createStyles = (colors: AppColorSet) => StyleSheet.create({
  block: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, gap: 10, backgroundColor: colors.surface },
  title: { color: colors.textPrimary, fontSize: 16, fontWeight: '800' },
  help: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  field: { flexGrow: 1, flexBasis: 240, gap: 6 },
  label: { color: colors.textPrimary, fontSize: 13, fontWeight: '700' },
  input: {
    minHeight: 44, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: colors.border,
    borderRadius: 10, backgroundColor: colors.surface, color: colors.textPrimary, fontSize: 14,
  },
  error: { color: colors.error, fontSize: 13 },
});
