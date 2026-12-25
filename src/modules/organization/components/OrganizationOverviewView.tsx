import { useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { EmptyState } from '@/src/components/common/EmptyState';
import { SearchField } from '@/src/components/forms/SearchField';
import { CONTENT_PADDING, getContentMaxWidth } from '@/src/components/layout/content-width';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { OrganizationAreaGrid } from '@/src/modules/organization/components/OrganizationAreaGrid';
import { OrganizationLeadership } from '@/src/modules/organization/components/OrganizationLeadership';
import type { OrganizationOverview } from '@/src/modules/organization/types/organization.types';
import { getAreaName } from '@/src/modules/organization/utils/organizationLabels';
import { getAreaColumns, getAreaGridMaxWidth } from '@/src/modules/organization/utils/organizationLayout';
import {
  filterOrganizationOverview,
  getUserOrganizationRoles,
} from '@/src/modules/organization/utils/organizationOverview';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

type OrganizationOverviewViewProps = {
  overview: OrganizationOverview;
  currentUserId?: string;
};

export function OrganizationOverviewView({ overview, currentUserId }: OrganizationOverviewViewProps) {
  const { t } = useI18n();
  const styles = createStyles(useAppColors());
  const { width, fontScale } = useWindowDimensions();
  const [search, setSearch] = useState('');

  const visible = useMemo(
    () => filterOrganizationOverview(overview, search, (area) => getAreaName(area, t)),
    [overview, search, t]
  );
  const ownRoles = getUserOrganizationRoles(overview, currentUserId);
  // Se calcula con todas las áreas: al buscar, las tarjetas no cambian de tamaño.
  const availableWidth = Math.min(width, getContentMaxWidth('list', width)) - CONTENT_PADDING * 2;
  const columns = getAreaColumns(availableWidth, overview.areas.length, fontScale);
  const isSearching = search.trim().length > 0;
  const hasResults = visible.leaders.length + visible.areas.length + visible.vacantAreas.length > 0;

  return (
    <View style={[styles.content, { maxWidth: getAreaGridMaxWidth(Math.max(columns, 2)) }]}>
      <SearchField
        value={search}
        onChangeText={setSearch}
        placeholder={t('organizationChart.search')}
        style={styles.search}
      />

      {ownRoles.length > 0 && !isSearching ? (
        <ThemedText style={styles.ownRoles}>
          <ThemedText style={styles.ownRolesLabel}>{t('organizationChart.yourRoles')}: </ThemedText>
          {ownRoles
            .map(({ position, area }) => {
              const label = t(`servicePosition.${position}`);
              return area
                ? t('servicePosition.withDepartment', { position: label, department: getAreaName(area, t) })
                : label;
            })
            .join(', ')}
        </ThemedText>
      ) : null}

      {hasResults ? (
        <View>
          {visible.leaders.length > 0 ? (
            <OrganizationLeadership leaders={visible.leaders} currentUserId={currentUserId} stacked={width < 600} />
          ) : null}
          {visible.areas.length > 0 ? (
            <View style={isSearching && visible.leaders.length > 0 && styles.searchAreas}>
              <OrganizationAreaGrid
                areas={visible.areas}
                columns={columns}
                currentUserId={currentUserId}
                search={search}
                connected={!isSearching && visible.leaders.length > 0}
              />
            </View>
          ) : null}
        </View>
      ) : (
        <EmptyState
          icon="search-outline"
          title={t('organizationChart.noResults', { query: search.trim() })}
          description={t('organizationChart.noResultsHint')}
        />
      )}

      {visible.vacantAreas.length > 0 ? (
        <View style={styles.vacant}>
          <ThemedText style={styles.vacantTitle} heading={2}>{t('organizationChart.vacantAreas')}</ThemedText>
          <ThemedText style={styles.vacantNames}>
            {visible.vacantAreas.map((area) => getAreaName(area, t)).join(', ')}
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    content: { width: '100%', alignSelf: 'center', gap: 16 },
    search: { width: '100%', maxWidth: 560, alignSelf: 'center' },
    ownRoles: { color: colors.textPrimary, fontSize: 14, lineHeight: 20, textAlign: 'center' },
    ownRolesLabel: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
    searchAreas: { marginTop: 16 },
    vacant: { gap: 4, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
    vacantTitle: { color: colors.textPrimary, fontSize: 14, lineHeight: 20, fontWeight: '700' },
    vacantNames: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  });
