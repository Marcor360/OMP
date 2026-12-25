import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ActionErrorBanner } from '@/src/components/common/ActionErrorBanner';
import { ErrorState } from '@/src/components/common/ErrorState';
import { LoadingState } from '@/src/components/common/LoadingState';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { useUser } from '@/src/context/user-context';
import { ImportButton } from '@/src/features/user-import/components/ImportButton';
import { ImportResults } from '@/src/features/user-import/components/ImportResults';
import { ImportReview } from '@/src/features/user-import/components/ImportReview';
import { useTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import { pickExcelFile } from '@/src/features/user-import/file-picker';
import { useTemplateDownload } from '@/src/features/user-import/use-template-download';
import { useUserImport } from '@/src/features/user-import/use-user-import';
import { useI18n } from '@/src/i18n/index';
import { type AppColors, useAppColors } from '@/src/styles';

const USERS_ROUTE = '/(protected)/(tabs)/users';

export function UserImportScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { appUser, congregationId } = useUser();
  const { state, chooseFile, reviewPending, apply, restart } = useUserImport(congregationId ?? '');
  const template = useTemplateDownload();
  const startTarget = useTourTarget('userImport.start');
  const styles = createStyles(useAppColors());

  const chooseExcel = () => pickExcelFile((file) => void chooseFile(file));

  const renderStep = () => {
    switch (state.step) {
      case 'reading':
        return <LoadingState message={t('users.import.reading')} />;
      case 'applying':
        return <LoadingState message={t('users.import.applying', { done: state.done, total: state.total })} />;
      case 'review':
        return (
          <ImportReview
            items={state.items}
            seats={state.seats}
            onApply={(confirmDeletes) => void apply(state.entries, state.items, confirmDeletes)}
            onChooseAnother={chooseExcel}
          />
        );
      case 'results':
        return (
          <ImportResults
            results={state.results}
            pendingCount={state.pending.length}
            error={state.error}
            onReviewPending={() => void reviewPending(state.pending)}
            onFinish={() => (router.canGoBack() ? router.back() : router.replace(USERS_ROUTE))}
          />
        );
      default:
        return (
          <View style={styles.choose}>
            <ThemedText style={styles.title}>{t('users.import.choose.title')}</ThemedText>
            <ThemedText style={styles.description}>{t('users.import.choose.description')}</ThemedText>
            {state.error ? <ActionErrorBanner message={state.error} dismissLabel={t('common.close')} onDismiss={restart} /> : null}
            {template.error ? (
              <ActionErrorBanner message={template.error} dismissLabel={t('common.close')} onDismiss={template.clearError} />
            ) : null}
            <View {...startTarget} style={styles.actions}>
              <ImportButton
                label={t(template.isDownloading ? 'users.import.downloading' : 'users.import.download')}
                variant="secondary"
                disabled={template.isDownloading}
                onPress={() => void template.download()}
              />
              <ImportButton label={t('users.import.choose.action')} onPress={chooseExcel} />
            </View>
          </View>
        );
    }
  };

  return (
    <ScreenContainer width="detail" scrollable={false} padded={false}>
      <PageHeader title={t('users.import.title')} showBack fallbackRoute={USERS_ROUTE} />
      {appUser?.role === 'admin' ? renderStep() : <ErrorState denied message={t('users.permission.adminOnlyList')} />}
    </ScreenContainer>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    choose: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: 14, padding: 24 },
    title: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: colors.textPrimary },
    description: { fontSize: 14, color: colors.textSecondary },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  });
