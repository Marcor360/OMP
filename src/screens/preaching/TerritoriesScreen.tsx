import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { useTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import { EmptyState } from '@/src/components/common/EmptyState';
import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { LoadingState } from '@/src/components/common/LoadingState';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { useUser } from '@/src/context/user-context';
import { useVisibleMonthlyTerritories } from '@/src/hooks/use-territories';
import { useI18n } from '@/src/i18n/index';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import {
  getCurrentMonthId,
  type Territory,
  type TerritoryAssignmentTarget,
} from '@/src/types/territory';
import { canManageTerritories } from '@/src/utils/permissions/permissions';

const getLocalizedMonthLabel = (monthId: string, locale: string): string => {
  const [year, month] = monthId.split('-').map(Number);
  if (!year || !month) return monthId;

  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1)
  );
};

export function TerritoriesScreen() {
  const router = useRouter();
  const { language, t } = useI18n();
  const colors = useAppColors();
  const monthTarget = useTourTarget('territories.month');
  const styles = createStyles(colors);
  const { appUser, uid, congregationId, loadingProfile, profileError } = useUser();
  const monthId = getCurrentMonthId();
  const { data, loading, error } = useVisibleMonthlyTerritories(congregationId, uid, monthId);
  const canManage = canManageTerritories(appUser);
  const congregationCount = data?.congregationTargets.reduce((total, target) => total + target.territoryIds.length, 0) ?? 0;
  const groupCount = data?.groupTargets.reduce((total, target) => total + target.territoryIds.length, 0) ?? 0;

  if (loadingProfile || loading) return <LoadingState message={t('territories.loading')} />;

  if (!appUser || !appUser.isActive || !congregationId) {
    return <ErrorScreen title={t('territories.title')} message={profileError ?? t('territories.activeAccountRequired')} />;
  }

  if (error) return <ErrorScreen title={t('territories.title')} message={error} />;

  return (
    <ScreenContainer width="detail">
      <PageHeader
        title={t('territories.title')}
        subtitle={t('territories.monthSubtitle', {
          month: getLocalizedMonthLabel(monthId, language),
        })}
        showBack
        stackActionsBelow={400}
        style={styles.header}
        actions={
          canManage ? (
            <TouchableOpacity
              style={styles.manageButton}
              onPress={() => router.push('/(protected)/preaching/territories/manage' as never)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={t('preachingHub.manageTitle')}
            >
              <Ionicons name="settings-outline" size={16} color={colors.onPrimary} />
              <ThemedText style={styles.manageButtonText}>
                {t('preachingHub.manageShort')}
              </ThemedText>
            </TouchableOpacity>
          ) : null
        }
      />

      <View {...monthTarget}>
        {congregationCount + groupCount === 0 ? (
          <EmptyState
            icon="map-outline"
            title={t('territories.emptyDay')}
            description={t('territories.monthlyEmptyDescription')}
          />
        ) : (
          <View style={styles.sectionList}>
            <TerritorySection
              title={t('territories.wholeCongregation')}
              subtitle={`${congregationCount} ${t(
                congregationCount === 1 ? 'territories.countOne' : 'territories.countMany'
              )}`}
              targets={data?.congregationTargets ?? []}
              territoriesById={data?.territoriesById ?? new Map()}
            />

            {data?.userGroup ? (
              <TerritorySection
                title={t('territories.myPreachingGroup')}
                subtitle={`${data.userGroup.name} · ${groupCount} ${t(
                  groupCount === 1 ? 'territories.countOne' : 'territories.countMany'
                )}`}
                targets={data.groupTargets}
                territoriesById={data.territoriesById}
              />
            ) : null}
          </View>
        )}
      </View>
    </ScreenContainer>
  );
}

function TerritorySection({
  title,
  subtitle,
  targets,
  territoriesById,
}: {
  title: string;
  subtitle: string;
  targets: TerritoryAssignmentTarget[];
  territoriesById: Map<string, Territory>;
}) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);
  const territories = targets.flatMap((target) =>
    target.territoryIds
      .map((territoryId) => territoriesById.get(territoryId))
      .filter((territory): territory is Territory => Boolean(territory))
  );

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleWrap}>
          <ThemedText style={styles.sectionTitle} heading={2}>{title}</ThemedText>
          <ThemedText style={styles.sectionSubtitle}>{subtitle}</ThemedText>
        </View>
        <Ionicons name="map-outline" size={20} color={colors.primary} />
      </View>

      {territories.length === 0 ? (
        <ThemedText style={styles.emptyText}>{t('territories.emptySection')}</ThemedText>
      ) : (
        <View style={styles.territoryList}>
          {territories.map((territory) => (
            <View key={territory.id} style={styles.territoryRow}>
              <View style={styles.territoryIcon}>
                <ThemedText style={styles.territoryNumber}>{territory.number}</ThemedText>
              </View>
              <ThemedText style={styles.territoryDescription}>{territory.description}</ThemedText>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    header: {
      marginBottom: 16,
    },
    manageButton: {
      minHeight: 36,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderRadius: 999,
      backgroundColor: colors.primary,
      paddingHorizontal: 12,
    },
    manageButtonText: {
      color: colors.onPrimary,
      fontSize: 13,
      fontWeight: '800',
    },
    sectionList: {
      gap: 14,
    },
    section: {
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 14,
      gap: 12,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    sectionTitleWrap: {
      flex: 1,
      minWidth: 0,
    },
    sectionTitle: {
      color: colors.textPrimary,
      fontSize: 17,
      fontWeight: '800',
    },
    sectionSubtitle: {
      color: colors.textMuted,
      fontSize: 12,
      fontWeight: '700',
      marginTop: 2,
    },
    territoryList: {
      gap: 8,
    },
    territoryRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 10,
      borderRadius: 10,
      backgroundColor: colors.surfaceRaised,
    },
    territoryIcon: {
      minWidth: 36,
      height: 36,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.infoLight,
    },
    territoryNumber: {
      color: colors.primary,
      fontSize: 14,
      fontWeight: '900',
    },
    territoryDescription: {
      flex: 1,
      color: colors.textSecondary,
      fontSize: 14,
      lineHeight: 19,
    },
    emptyText: {
      color: colors.textMuted,
      fontSize: 13,
      fontStyle: 'italic',
    },
  });
