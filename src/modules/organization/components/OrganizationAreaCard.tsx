import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { OrganizationPersonRow } from '@/src/modules/organization/components/OrganizationPersonRow';
import type { OrganizationArea } from '@/src/modules/organization/types/organization.types';
import { getAreaIcon, getAreaName } from '@/src/modules/organization/utils/organizationLabels';
import { matchesOrganizationSearch } from '@/src/modules/organization/utils/organizationOverview';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

type OrganizationAreaCardProps = {
  area: OrganizationArea;
  currentUserId?: string;
  search: string;
};

export function OrganizationAreaCard({ area, currentUserId, search }: OrganizationAreaCardProps) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);
  const isOwnArea = [...area.managers, ...area.helpers].some(({ userId }) => userId === currentUserId);

  return (
    <View style={[styles.card, isOwnArea && styles.ownCard]}>
      <View style={styles.header}>
        <View style={styles.icon}>
          <Ionicons name={getAreaIcon(area.id)} size={20} color={colors.primary} />
        </View>
        <View style={styles.headerText}>
          <ThemedText style={styles.name} heading={2}>{getAreaName(area, t)}</ThemedText>
          {area.description ? <ThemedText style={styles.description}>{area.description}</ThemedText> : null}
        </View>
      </View>

      <View>
        {area.managers.length === 0 ? (
          <ThemedText style={styles.noManager}>{t('organizationChart.noManager')}</ThemedText>
        ) : null}
        {area.managers.map((person) => (
          <OrganizationPersonRow
            key={person.id}
            person={person}
            isCurrentUser={person.userId === currentUserId}
            isMatch={matchesOrganizationSearch(person.displayName, search)}
          />
        ))}
        {area.helpers.map((person, index) => (
          <OrganizationPersonRow
            key={person.id}
            person={person}
            isCurrentUser={person.userId === currentUserId}
            isMatch={matchesOrganizationSearch(person.displayName, search)}
            branch={index === area.helpers.length - 1 ? 'last' : 'middle'}
          />
        ))}
      </View>
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    card: {
      flex: 1, minWidth: 0, gap: 8, padding: 12, borderWidth: 1, borderRadius: 14,
      borderColor: colors.border, backgroundColor: colors.surface,
    },
    ownCard: { borderColor: colors.primary },
    header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    icon: {
      width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
      backgroundColor: colors.primary + '18',
    },
    headerText: { flex: 1, minWidth: 0 },
    name: { color: colors.primary, fontSize: 15, lineHeight: 20, fontWeight: '700' },
    description: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
    noManager: { color: colors.textMuted, fontSize: 14, lineHeight: 19, paddingHorizontal: 8, paddingVertical: 5 },
  });
