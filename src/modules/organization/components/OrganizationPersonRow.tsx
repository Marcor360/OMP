import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import type { OrganizationPerson } from '@/src/modules/organization/types/organization.types';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

type OrganizationPersonRowProps = {
  person: OrganizationPerson;
  isCurrentUser: boolean;
  isMatch: boolean;
  /** Los auxiliares se dibujan colgados de la línea del encargado. */
  branch?: 'middle' | 'last';
};

export function OrganizationPersonRow({ person, isCurrentUser, isMatch, branch }: OrganizationPersonRowProps) {
  const { t } = useI18n();
  const styles = createStyles(useAppColors());

  return (
    <View style={styles.row}>
      {branch ? (
        <View style={styles.rail}>
          <View style={[styles.railStem, branch === 'last' && styles.railStemLast]} />
          <View style={styles.railArm} />
        </View>
      ) : null}
      <View style={[styles.person, isMatch && styles.personMatch]}>
        <View style={styles.text}>
          <ThemedText style={[styles.name, !branch && styles.managerName]}>{person.displayName}</ThemedText>
          <ThemedText style={styles.position}>{t(`servicePosition.${person.position}`)}</ThemedText>
        </View>
        {isCurrentUser ? <ThemedText style={styles.you}>{t('organizationChart.you')}</ThemedText> : null}
      </View>
    </View>
  );
}

const RAIL_WIDTH = 20;

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'stretch' },
    rail: { width: RAIL_WIDTH, marginLeft: 8 },
    railStem: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 2, backgroundColor: colors.border },
    railStemLast: { bottom: '50%' },
    railArm: {
      position: 'absolute', left: 0, top: '50%', width: RAIL_WIDTH - 6, height: 2, marginTop: -1,
      backgroundColor: colors.border,
    },
    person: {
      flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8,
      paddingVertical: 5, paddingHorizontal: 8, borderRadius: 8,
    },
    personMatch: { backgroundColor: colors.primary + '1F' },
    text: { flex: 1, minWidth: 0 },
    name: { color: colors.textPrimary, fontSize: 14, lineHeight: 19, fontWeight: '500' },
    managerName: { fontSize: 16, lineHeight: 21, fontWeight: '700' },
    position: { color: colors.textMuted, fontSize: 12, lineHeight: 16 },
    you: {
      color: colors.onPrimary, backgroundColor: colors.primary, borderRadius: 999, overflow: 'hidden',
      paddingHorizontal: 9, paddingVertical: 2, fontSize: 12, lineHeight: 17, fontWeight: '700',
    },
  });
