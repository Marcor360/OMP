import { View } from 'react-native';

import { ALWAYS_MONTHLY_LIMIT } from '@/functions/src/shared/monthly-limits';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n';
import { ToggleChip } from '@/src/screens/users/user-form/components/form-controls';
import { createUserFormStyles } from '@/src/screens/users/user-form/components/user-form.styles';
import { monthlyLimitOptions } from '@/src/screens/users/user-form/monthly-limit';
import { useAppColors } from '@/src/styles';

export function MonthlyLimitPicker({ label, value = ALWAYS_MONTHLY_LIMIT, disabled, onChange }: {
  label: string;
  /** Sin valor guardado no hay tope. */
  value?: number;
  disabled: boolean;
  onChange: (limit: number) => void;
}) {
  const { t } = useI18n();
  const styles = createUserFormStyles(useAppColors());

  return (
    <>
      <ThemedText>{label}</ThemedText>
      <View style={styles.departmentRow}>
        {monthlyLimitOptions(value).map((limit) => (
          <ToggleChip
            key={limit}
            label={limit === ALWAYS_MONTHLY_LIMIT ? t('hospitality.frequencyAlways') : String(limit)}
            selected={value === limit}
            disabled={disabled}
            onPress={() => onChange(limit)}
          />
        ))}
      </View>
    </>
  );
}
