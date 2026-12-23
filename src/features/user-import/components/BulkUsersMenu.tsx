import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { ThemedText } from '@/src/components/themed-text';
import { useTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import { useI18n } from '@/src/i18n/index';
import { type AppColors, useAppColors } from '@/src/styles';

interface BulkUsersMenuProps {
  isDownloading: boolean;
  onDownload: () => void;
  onUpload: () => void;
}

/** Botón de carga masiva: abre sus opciones al pasar el cursor, y con clic en pantallas táctiles o teclado. */
export function BulkUsersMenu({ isDownloading, onDownload, onUpload }: BulkUsersMenuProps) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);
  const target = useTourTarget('users.import');
  const [isOpen, setIsOpen] = useState(false);

  const options = [
    { icon: 'download-outline', label: t('users.import.download'), onPress: onDownload },
    { icon: 'cloud-upload-outline', label: t('users.import.upload'), onPress: onUpload },
  ] as const;

  return (
    <View
      {...target}
      style={styles.container}
      // En pantallas táctiles el toque ya llega como clic; abrir aquí lo cerraría enseguida.
      onPointerEnter={(event) => event.nativeEvent.pointerType === 'mouse' && setIsOpen(true)}
      onPointerLeave={(event) => event.nativeEvent.pointerType === 'mouse' && setIsOpen(false)}
    >
      <Pressable
        style={styles.button}
        onPress={() => setIsOpen((current) => !current)}
        disabled={isDownloading}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen, busy: isDownloading }}
      >
        {isDownloading
          ? <ActivityIndicator size="small" color={colors.primary} />
          : <Ionicons name="people-outline" size={18} color={colors.primary} />}
        <ThemedText style={styles.buttonText}>
          {t(isDownloading ? 'users.import.downloading' : 'users.import.button')}
        </ThemedText>
        <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.primary} />
      </Pressable>
      {isOpen && !isDownloading ? (
        <View style={styles.menuArea}>
          <View style={styles.menu} accessibilityRole="menu">
            {options.map(({ icon, label, onPress }) => (
              <Pressable
                key={label}
                style={({ pressed }) => [styles.option, pressed && styles.optionPressed]}
                onPress={() => { setIsOpen(false); onPress(); }}
                accessibilityRole="menuitem"
              >
                <Ionicons name={icon} size={18} color={colors.textPrimary} />
                <ThemedText style={styles.optionText}>{label}</ThemedText>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    container: { zIndex: 10 },
    button: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    buttonText: { color: colors.primary, fontWeight: '600', fontSize: 14 },
    // El margen es relleno para que el cursor no salga del menú al bajar.
    menuArea: { position: 'absolute', top: '100%', right: 0, paddingTop: 6 },
    menu: {
      minWidth: 210,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      paddingVertical: 4,
      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.18)',
    },
    option: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
    optionPressed: { opacity: 0.6 },
    optionText: { color: colors.textPrimary, fontSize: 14 },
  });
