import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import { useTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import { useI18n } from '@/src/i18n/index';
import { updateOwnPhone } from '@/src/services/users/users-service';
import { type AppColors, useAppColors } from '@/src/styles';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { isValidPhone, MAX_PHONE_LENGTH, normalizePhone } from '@/src/utils/users/phone';

/** Teléfono de contacto: el único dato personal que la persona corrige por su cuenta. */
export function PhoneRow({ uid, phone = '' }: { uid: string; phone?: string }) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);
  const target = useTourTarget('profile.phone');
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const close = () => {
    setDraft(null);
    setError(null);
  };

  const save = async () => {
    const next = normalizePhone(draft ?? '');
    if (next === phone) return close();
    if (next && !isValidPhone(next)) return setError(t('profile.phone.invalid'));

    setIsSaving(true);
    setError(null);
    try {
      await updateOwnPhone(uid, next);
      close();
    } catch (saveError) {
      setError(formatFirestoreError(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  const label = (
    <>
      <Ionicons name="call-outline" size={16} color={colors.textMuted} />
      <ThemedText style={styles.label}>{t('profile.field.phone')}</ThemedText>
    </>
  );

  if (draft === null) {
    return (
      <View {...target} style={[styles.container, styles.row]}>
        {label}
        <ThemedText style={styles.value}>{phone || '--'}</ThemedText>
        <TouchableOpacity
          style={styles.edit}
          onPress={() => setDraft(phone)}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={t('profile.phone.edit')}
        >
          <Ionicons name="pencil-outline" size={16} color={colors.primary} />
          <ThemedText style={styles.editText}>{t('common.edit')}</ThemedText>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View {...target} style={[styles.container, styles.form]}>
      <View style={styles.row}>{label}</View>
      <TextInput
        style={[styles.input, error && styles.inputError]}
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={() => void save()}
        editable={!isSaving}
        autoFocus
        maxLength={MAX_PHONE_LENGTH}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        accessibilityLabel={t('profile.field.phone')}
      />
      {error ? <ThemedText style={styles.error} accessibilityRole="alert">{error}</ThemedText> : null}
      <ThemedText style={styles.hint}>{t('profile.phone.hint')}</ThemedText>
      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.button}
          onPress={close}
          disabled={isSaving}
          activeOpacity={0.8}
          accessibilityRole="button"
        >
          <ThemedText style={styles.buttonText}>{t('common.cancel')}</ThemedText>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.button, styles.save, isSaving && styles.saving]}
          onPress={() => void save()}
          disabled={isSaving}
          activeOpacity={0.8}
          accessibilityRole="button"
        >
          <ThemedText style={styles.saveText}>{t(isSaving ? 'profile.phone.saving' : 'common.save')}</ThemedText>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    container: {
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    label: { fontSize: 13, color: colors.textMuted, width: '40%', maxWidth: 150, flexShrink: 1 },
    value: { flex: 1, fontSize: 14, color: colors.textPrimary, fontWeight: '500' },
    edit: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: 6 },
    editText: { color: colors.primary, fontSize: 14, fontWeight: '600' },
    form: { gap: 10 },
    input: {
      minHeight: 44,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      backgroundColor: colors.backgroundLight,
      color: colors.textPrimary,
      fontSize: 16,
    },
    inputError: { borderColor: colors.error },
    error: { color: colors.error, fontSize: 13 },
    hint: { color: colors.textMuted, fontSize: 12 },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
    button: {
      minHeight: 44,
      minWidth: 96,
      paddingHorizontal: 16,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonText: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
    save: { borderColor: colors.primary, backgroundColor: colors.primary },
    saving: { opacity: 0.6 },
    saveText: { color: colors.onPrimary, fontSize: 14, fontWeight: '700' },
  });
