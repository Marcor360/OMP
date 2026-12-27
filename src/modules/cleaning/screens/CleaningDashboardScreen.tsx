import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { useTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import { useI18n } from '@/src/i18n/index';

import { useAppColors } from '@/src/styles';
import { useCleaningPermission } from '@/src/modules/cleaning/hooks/use-cleaning-permission';
import { useCleaningGroups } from '@/src/modules/cleaning/hooks/use-cleaning-groups';
import { CleaningGroupCard } from '@/src/modules/cleaning/components/CleaningGroupCard';
import { CleaningStatsCard } from '@/src/modules/cleaning/components/CleaningStatsCard';
import { CleaningGroup } from '@/src/modules/cleaning/types/cleaning-group.types';
import { LoadingState } from '@/src/components/common/LoadingState';
import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { EmptyState } from '@/src/components/common/EmptyState';
import { CardGridList } from '@/src/components/layout/CardGridList';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { useRefreshOnFocus } from '@/src/hooks/use-refresh-on-focus';
import { PrintListButton } from '@/src/modules/printing/components/PrintListButton';

type FilterType = 'all' | 'active' | 'family' | 'inactive';

/** Pantalla principal del módulo de limpieza. */
export function CleaningDashboardScreen() {
  const colors = useAppColors();
  const filtersTarget = useTourTarget('cleaning.filters');
  const scheduleTarget = useTourTarget('cleaning.schedule');
  const createTarget = useTourTarget('cleaning.create');
  const router = useRouter();
  const { canManage, congregationId, loading: permLoading } = useCleaningPermission();
  const { groups, loading, error, refresh } = useCleaningGroups(congregationId);
  const { t } = useI18n();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleFocusRefresh = React.useCallback(() => {
    void refresh();
  }, [refresh]);

  useRefreshOnFocus(handleFocusRefresh, Boolean(congregationId) && !permLoading, {
    refreshOnAppActive: false,
    skipInitialFocus: false,
  });

  // Estadísticas calculadas localmente
  const stats = useMemo(() => {
    const activeGroups = groups.filter((g) => g.isActive);
    const totalAssigned = activeGroups.reduce((sum, g) => sum + g.memberCount, 0);
    return {
      totalGroups: groups.length,
      activeGroups: activeGroups.length,
      totalAssigned,
    };
  }, [groups]);

  // Filtrado y búsqueda
  const filtered = useMemo(() => {
    let result = groups;
    if (filter === 'active') result = result.filter((g) => g.isActive);
    if (filter === 'family') result = result.filter((g) => g.groupType === 'family');
    if (filter === 'inactive') result = result.filter((g) => !g.isActive);

    const q = search.toLowerCase().trim();
    if (q) {
      result = result.filter(
        (g) =>
          g.name.toLowerCase().includes(q) ||
          g.description.toLowerCase().includes(q)
      );
    }

    return result;
  }, [groups, filter, search]);

  const handleGroupPress = (group: CleaningGroup) => {
    router.push(`/(protected)/cleaning/${group.id}`);
  };

  const handleCreate = () => {
    router.push('/(protected)/cleaning/create');
  };

  const handleSchedule = () => {
    router.push('/(protected)/cleaning/schedule' as never);
  };

  const styles = StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.backgroundDark,
    },
    keyboardContainer: {
      flex: 1,
    },
    header: {
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 16,
    },
    headerTextBlock: {
      flex: 1,
      minWidth: 0,
    },
    headerTitle: {
      fontSize: 24,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    headerSub: {
      fontSize: 13,
      color: colors.textMuted,
      marginTop: 2,
    },
    headerActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
    },
    createBtn: {
      height: 40,
      borderRadius: 10,
      paddingHorizontal: 12,
      flexDirection: 'row',
      gap: 6,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 4,
    },
    secondaryHeaderBtn: {
      height: 40,
      borderRadius: 10,
      paddingHorizontal: 12,
      flexDirection: 'row',
      gap: 6,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.primary + '66',
      backgroundColor: colors.primary + '14',
    },
    headerBtnText: {
      fontSize: 12,
      fontWeight: '800',
      color: colors.onPrimary,
    },
    secondaryHeaderBtnText: {
      fontSize: 12,
      fontWeight: '800',
      color: colors.primary,
    },
    statsRow: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 16,
      marginBottom: 18,
    },
    searchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 12,
      paddingHorizontal: 12,
      gap: 8,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 10,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      color: colors.textPrimary,
      paddingVertical: 11,
    },
    filterRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 16,
    },
    filterChip: {
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: 20,
      borderWidth: 1,
    },
    filterChipText: {
      fontSize: 13,
      fontWeight: '600',
    },
    sectionLabel: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginBottom: 8,
    },
    listContent: {
      paddingHorizontal: 16,
      paddingBottom: 32,
    },
    separator: {
      height: 10,
    },
    emptyWrapper: {
      paddingTop: 40,
    },
  });

  const filterOptions: { label: string; value: FilterType }[] = [
    { label: t('cleaning.filterAll'), value: 'all' },
    { label: t('cleaning.filterActive'), value: 'active' },
    { label: t('cleaning.filterFamily'), value: 'family' },
    { label: t('cleaning.filterInactive'), value: 'inactive' },
  ];

  if (permLoading || loading) return <LoadingState message={t('cleaning.loading')} />;
  if (error) return <ErrorScreen title={t('cleaning.title')} message={error} onRetry={refresh} />;

  const listHeader = (
    <>
      <View style={styles.statsRow}>
        <CleaningStatsCard
          icon="layers-outline"
          label={t('cleaning.statsTotal')}
          value={stats.totalGroups}
          color={colors.primary}
        />
        <CleaningStatsCard
          icon="checkmark-circle-outline"
          label={t('cleaning.statsActive')}
          value={stats.activeGroups}
          color={colors.success}
        />
        <CleaningStatsCard
          icon="people-outline"
          label={t('cleaning.statsAssigned')}
          value={stats.totalAssigned}
          color={colors.info}
        />
      </View>

      {/* Buscador */}
      <View style={styles.searchRow}>
        <Ionicons name="search-outline" size={16} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder={t('cleaning.searchPlaceholder')}
          placeholderTextColor={colors.textDisabled}
          returnKeyType="search"
          clearButtonMode="while-editing"
          accessibilityLabel={t('cleaning.a11y.searchGroup')}
        />
      </View>

      {/* Filtros */}
      <View {...filtersTarget} style={styles.filterRow}>
        {filterOptions.map((opt) => {
          const active = filter === opt.value;
          return (
            <TouchableOpacity
              key={opt.value}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active ? `${colors.primary}15` : 'transparent',
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
              onPress={() => setFilter(opt.value)}
              accessibilityRole="radio"
              {...accessibilityStateProps({ checked: active })}
            >
              <Text
                style={[
                  styles.filterChipText,
                  { color: active ? colors.primary : colors.textMuted },
                ]}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.sectionLabel}>{t('cleaning.groupsListTitle')}</Text>
    </>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
      <PageHeader
        title={t('cleaning.title')}
        subtitle={t(
          stats.totalGroups === 1
            ? 'cleaning.groupsRegistered'
            : 'cleaning.groupsRegistered_plural',
          { count: stats.totalGroups }
        )}
        showBack
        stackActionsBelow={480}
        actions={
          canManage ? (
            <View style={styles.headerActions}>
              <PrintListButton list="cleaning" />
              <TouchableOpacity
                {...scheduleTarget}
                style={styles.secondaryHeaderBtn}
                onPress={handleSchedule}
                accessibilityRole="button"
                accessibilityLabel={t('cleaning.a11y.openSchedule')}
              >
                <Ionicons name="calendar-outline" size={16} color={colors.primary} />
                <Text style={styles.secondaryHeaderBtnText}>{t('cleaning.action.schedule')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                {...createTarget}
                style={styles.createBtn}
                onPress={handleCreate}
                accessibilityRole="button"
                accessibilityLabel={t('cleaning.a11y.createGroup')}
              >
                <Ionicons name="add" size={18} color={colors.onPrimary} />
                <Text style={styles.headerBtnText}>{t('cleaning.action.newGroup')}</Text>
              </TouchableOpacity>
            </View>
          ) : null
        }
      />

      <CardGridList
        minCardWidth={360}
        ListHeaderComponent={listHeader}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <CleaningGroupCard group={item} onPress={handleGroupPress} />
        )}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyWrapper}>
            <EmptyState
              title={
                search || filter !== 'all'
                  ? t('cleaning.emptySearchTitle')
                  : t('cleaning.emptyGroupsTitle')
              }
              description={
                search || filter !== 'all'
                  ? t('cleaning.emptySearchDesc')
                  : t(canManage ? 'cleaning.emptyGroupsDesc' : 'cleaning.emptyGroupsReadOnlyDesc')
              }
              icon="sparkles-outline"
            />
          </View>
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
