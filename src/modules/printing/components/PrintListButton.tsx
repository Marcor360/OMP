import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { StyleSheet, TouchableOpacity } from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import { useUser } from '@/src/context/user-context';
import { useI18n } from '@/src/i18n/index';
import type { PrintListKey } from '@/src/modules/printing/types/printing.types';
import { getPrintableLists } from '@/src/modules/printing/utils/print-lists';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

/** Acceso a la impresión de una lista; no aparece si la persona no la administra. */
export function PrintListButton({ list }: { list: PrintListKey }) {
  const router = useRouter();
  const { t } = useI18n();
  const { appUser } = useUser();
  const styles = createStyles(useAppColors());

  if (!getPrintableLists(appUser).some(({ key }) => key === list)) return null;

  return (
    <TouchableOpacity
      style={styles.button}
      onPress={() => router.push({ pathname: '/(protected)/print', params: { list } })}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={t('printing.action')}
    >
      <Ionicons name="print-outline" size={16} color={styles.label.color} />
      <ThemedText style={styles.label}>{t('printing.action')}</ThemedText>
    </TouchableOpacity>
  );
}

const createStyles = (colors: AppColorSet) => StyleSheet.create({
  button: {
    minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 10,
    backgroundColor: colors.surface,
  },
  label: { color: colors.primary, fontSize: 13, fontWeight: '800' },
});
