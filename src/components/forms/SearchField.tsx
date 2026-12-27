import { StyleSheet, TextInput, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useI18n } from '@/src/i18n/index';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

type SearchFieldProps = {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Campo de busqueda comun de OMP: lupa, boton para borrar, area tactil de 44 px y etiqueta accesible. */
export function SearchField({ value, onChangeText, placeholder, autoFocus, style }: SearchFieldProps) {
  const colors = useAppColors();
  const { t } = useI18n();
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
      />
      {value ? (
        <TouchableOpacity
          style={styles.clear}
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel={t('users.search.clear')}
        >
          <Ionicons name="close-circle" size={18} color={colors.textMuted} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const createStyles = (colors: AppColorSet) => StyleSheet.create({
  wrap: {
    minHeight: 44, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8,
    borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.backgroundLight,
  },
  clear: { width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, color: colors.textPrimary, fontSize: 14, paddingVertical: 10, outlineStyle: 'none' } as never,
});
