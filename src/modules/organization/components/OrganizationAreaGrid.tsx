import { StyleSheet, View } from 'react-native';

import { OrganizationAreaCard } from '@/src/modules/organization/components/OrganizationAreaCard';
import type { OrganizationArea } from '@/src/modules/organization/types/organization.types';
import { AREA_GAP, splitInRows } from '@/src/modules/organization/utils/organizationLayout';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

type OrganizationAreaGridProps = {
  areas: OrganizationArea[];
  columns: number;
  currentUserId?: string;
  search: string;
  /** Une las tarjetas con el coordinador y el secretario. */
  connected: boolean;
};

export function OrganizationAreaGrid({ areas, columns, currentUserId, search, connected }: OrganizationAreaGridProps) {
  const styles = createStyles(useAppColors());
  // Del centro de la primera columna al centro de la última.
  const barInset = { left: `${50 / columns}%`, right: `${50 / columns}%` } as const;
  const barMargin = -((columns - 1) * AREA_GAP) / (2 * columns);

  return (
    <View>
      {connected ? (
        <View>
          <View style={styles.trunk} />
          {columns > 1 ? (
            <View style={styles.drops}>
              <View style={[styles.bar, barInset, { marginHorizontal: barMargin }]} />
              {Array.from({ length: columns }, (_, column) => (
                <View key={column} style={styles.dropCell}>
                  <View style={styles.drop} />
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={styles.rows}>
        {splitInRows(areas, columns).map((row) => (
          <View key={row[0].id} style={styles.row}>
            {row.map((area) => (
              <View key={area.id} style={styles.cell}>
                <OrganizationAreaCard area={area} currentUserId={currentUserId} search={search} />
              </View>
            ))}
            {Array.from({ length: columns - row.length }, (_, index) => <View key={index} style={styles.cell} />)}
          </View>
        ))}
      </View>
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    trunk: { alignSelf: 'center', width: 2, height: 16, backgroundColor: colors.primary },
    drops: { flexDirection: 'row', gap: AREA_GAP },
    bar: { position: 'absolute', top: 0, height: 2, backgroundColor: colors.primary },
    dropCell: { flex: 1, alignItems: 'center' },
    drop: { width: 2, height: 14, backgroundColor: colors.primary },
    rows: { gap: AREA_GAP },
    row: { flexDirection: 'row', alignItems: 'stretch', gap: AREA_GAP },
    cell: { flex: 1, minWidth: 0 },
  });
