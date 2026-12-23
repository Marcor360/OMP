import { StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

type SearchFieldProps = {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Campo de busqueda comun de OMP: icono, area tactil de 44 px y etiqueta accesible. */
export function SearchField({ value, onChangeText, placeholder, autoFocus, style }: SearchFieldProps) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  return (
    <View style={[styles.wrap, style]}>
      <Ionicons name="search-outline" size={18} color={colors.textMuted} accessibilityElementsHidden importantForAccessibility="no" />
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textDisabled}
        accessibilityLabel={placeholder}
        accessibilityRole="search"
        autoFocus={autoFocus}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="while-editing"
      />
    </View>
  );
}

const createStyles = (colors: AppColorSet) => StyleSheet.create({
  wrap: {
    minHeight: 44, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8,
    borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.backgroundLight,
  },
  input: { flex: 1, color: colors.textPrimary, fontSize: 14, paddingVertical: 10, outlineStyle: 'none' } as never,
});
