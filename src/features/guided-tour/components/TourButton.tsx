import { StyleSheet, TouchableOpacity } from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import { useAppColors } from '@/src/styles';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'link';
  accessibilityLabel?: string;
  testID?: string;
};

export function TourButton({ label, onPress, variant = 'primary', accessibilityLabel = label, testID }: Props) {
  const colors = useAppColors();
  const variants = {
    primary: { backgroundColor: colors.primary, borderColor: colors.primary },
    secondary: { backgroundColor: colors.surfaceRaised, borderColor: colors.border },
    link: { backgroundColor: 'transparent', borderColor: 'transparent' },
  };

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      activeOpacity={0.8}
      onPress={onPress}
      style={[styles.button, variants[variant]]}
      testID={testID}
    >
      <ThemedText style={[styles.label, { color: variant === 'primary' ? colors.onPrimary : colors.textSecondary }]}>
        {label}
      </ThemedText>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  label: { fontSize: 14, fontWeight: '700', textAlign: 'center' },
});
