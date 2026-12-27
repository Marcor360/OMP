import { StyleSheet } from 'react-native';

import { type AppColors as AppColorSet } from '@/src/styles';

/** Estilos comunes de los bloques del editor de fin de semana. */
export const createWeekendBlockStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    block: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      backgroundColor: colors.backgroundLight,
      padding: 10,
      gap: 10,
    },
    blockTitle: { fontSize: 13, fontWeight: '800', color: colors.textSecondary },
    fieldWrap: { gap: 6 },
    label: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      borderRadius: 10,
      color: colors.textPrimary,
      fontSize: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
  });
