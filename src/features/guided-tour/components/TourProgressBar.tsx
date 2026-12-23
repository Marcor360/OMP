import { StyleSheet, View } from 'react-native';

import { useAppColors } from '@/src/styles';

/** Decorativa: el avance siempre va escrito junto a la barra. */
export function TourProgressBar({ percent }: { percent: number }) {
  const colors = useAppColors();

  return (
    <View aria-hidden style={[styles.track, { backgroundColor: colors.surfaceRaised }]}>
      <View style={[styles.fill, { width: `${percent}%`, backgroundColor: colors.primary }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
});
