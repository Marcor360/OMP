import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { type AppTranslationKey } from '@/src/i18n/index';
import { translate } from '@/src/i18n/translate';

type FatalConfigurationScreenProps = {
  missingKeys: readonly string[];
};

// La preferencia guardada aún no se ha leído: se usa el idioma del dispositivo.
const t = (key: AppTranslationKey, vars?: Record<string, string>): string =>
  translate(Intl.DateTimeFormat().resolvedOptions().locale.startsWith('es') ? 'es' : 'en', key, vars);

// Pantalla de arranque puro: no puede depender de Firebase, contexto ni
// navegación porque se monta cuando ninguno de esos sistemas está inicializado.
export function FatalConfigurationScreen({ missingKeys }: FatalConfigurationScreenProps) {
  useEffect(() => {
    if (Platform.OS !== 'web') {
      // RootLayoutNav nunca se monta en este camino, así que nadie más oculta el splash.
      SplashScreen.hideAsync().catch(() => {});
    }
  }, []);

  return (
    <View style={styles.container} accessibilityRole="alert">
      <Text style={styles.title}>{t('app.boot.configurationTitle')}</Text>
      <Text style={styles.body}>
        {t('app.boot.configurationBody')}
      </Text>
      <Text style={styles.code}>{t('app.boot.errorCode', { code: 'APP-CFG-001' })}</Text>
      {__DEV__ && missingKeys.length > 0 ? (
        <View style={styles.devBox}>
          <Text style={styles.devTitle}>{t('app.boot.missingVariables')}</Text>
          {missingKeys.map((key) => (
            <Text key={key} style={styles.devKey}>
              • {key}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 12,
    backgroundColor: '#FFFFFF',
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
    textAlign: 'center',
  },
  body: {
    fontSize: 14,
    color: '#374151',
    textAlign: 'center',
  },
  code: {
    fontSize: 14,
    color: '#4B5563',
    textAlign: 'center',
  },
  devBox: {
    marginTop: 16,
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
    alignSelf: 'stretch',
  },
  devTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#991B1B',
    marginBottom: 4,
  },
  devKey: {
    fontSize: 14,
    color: '#991B1B',
  },
});
