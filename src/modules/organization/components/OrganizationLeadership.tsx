import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import type { OrganizationPerson } from '@/src/modules/organization/types/organization.types';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

type OrganizationLeadershipProps = {
  leaders: OrganizationPerson[];
  currentUserId?: string;
  /** En teléfono se apilan; con más ancho van en una misma línea. */
  stacked: boolean;
};

export function OrganizationLeadership({ leaders, currentUserId, stacked }: OrganizationLeadershipProps) {
  const { t } = useI18n();
  const styles = createStyles(useAppColors());

  return (
    <View style={[styles.leaders, !stacked && styles.leadersInline]}>
      {leaders.map((person, index) => {
        const isCoordinator = person.position === 'coordinador';
        const textColor = isCoordinator && styles.coordinatorText;
        return (
          <Fragment key={person.id}>
            {index > 0 && stacked ? <View style={styles.linkDown} /> : null}
            {index > 0 && !stacked ? (
              <View style={styles.linkAcross}>
                <View style={styles.linkAcrossLine} />
                {leaders.length === 2 ? <View style={styles.linkToAreas} /> : null}
              </View>
            ) : null}
            <View style={[styles.card, !stacked && styles.cardInline, isCoordinator && styles.coordinatorCard]}>
              <ThemedText style={[styles.position, textColor]}>
                {t(`servicePosition.${person.position}`)}
                {person.userId === currentUserId ? ` (${t('organizationChart.you')})` : ''}
              </ThemedText>
              <ThemedText style={[styles.name, textColor]}>{person.displayName}</ThemedText>
            </View>
          </Fragment>
        );
      })}
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    leaders: { alignItems: 'stretch' },
    leadersInline: { flexDirection: 'row', justifyContent: 'center' },
    linkDown: { alignSelf: 'center', width: 2, height: 12, backgroundColor: colors.primary },
    linkAcross: { width: 32 },
    linkAcrossLine: { position: 'absolute', left: 0, right: 0, top: '50%', height: 2, marginTop: -1, backgroundColor: colors.primary },
    // Con dos personas, la línea hacia las áreas sale del punto medio entre ambas.
    linkToAreas: { position: 'absolute', left: 15, top: '50%', bottom: 0, width: 2, backgroundColor: colors.primary },
    card: {
      paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1, borderRadius: 14,
      borderColor: colors.primary, backgroundColor: colors.surface, alignItems: 'center',
    },
    cardInline: { flexShrink: 1, width: 320, justifyContent: 'center' },
    coordinatorCard: { backgroundColor: colors.primary },
    position: { color: colors.textMuted, fontSize: 13, lineHeight: 18, textAlign: 'center' },
    name: { color: colors.textPrimary, fontSize: 17, lineHeight: 23, fontWeight: '700', textAlign: 'center' },
    coordinatorText: { color: colors.onPrimary },
  });
