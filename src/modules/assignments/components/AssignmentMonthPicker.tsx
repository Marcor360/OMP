import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { capitalizeFirst } from '@/src/utils/capitalize-first';
import { shiftMonth } from '@/src/utils/dates/month-range';

type Props = { month: Date; onChange: (month: Date) => void };

export function AssignmentMonthPicker({ month, onChange }: Props) {
  const { locale, t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);
  const label = month.toLocaleDateString(locale, { month: 'long', year: 'numeric' });

  return (
    <View style={styles.bar}>
      <TouchableOpacity
        style={styles.button}
        onPress={() => onChange(shiftMonth(month, -1))}
        accessibilityRole="button"
        accessibilityLabel={t('reportExport.previousMonth')}
      >
        <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
      </TouchableOpacity>
      <View style={styles.label} accessibilityLiveRegion="polite">
        <ThemedText style={styles.title}>{capitalizeFirst(label)}</ThemedText>
      </View>
      <TouchableOpacity
        style={styles.button}
        onPress={() => onChange(shiftMonth(month, 1))}
        accessibilityRole="button"
        accessibilityLabel={t('reportExport.nextMonth')}
      >
        <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
      </TouchableOpacity>
    </View>
  );
}

const createStyles = (colors: AppColorSet) => StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  button: {
    width: 44, height: 44, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surfaceRaised,
  },
  label: { flex: 1, alignItems: 'center' },
  title: { color: colors.textPrimary, fontSize: 16, fontWeight: '800' },
});
