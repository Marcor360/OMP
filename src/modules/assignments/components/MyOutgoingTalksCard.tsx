import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { capitalizeFirst } from '@/src/utils/capitalize-first';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n';
import { getActiveLocale } from '@/src/i18n/active-locale';
import { getMyUpcomingOutgoingTalks } from '@/src/modules/assignments/services/outgoing-talks.service';
import type { OutgoingTalk } from '@/src/modules/assignments/types/outgoing-talks.types';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { parseDateKey } from '@/src/utils/dates/date-key';

const MIN_RELOAD_INTERVAL_MS = 5_000;

type Props = {
  congregationId: string;
  uid: string;
  /** Cambia para volver a consultar (foco de pantalla o pull to refresh). */
  reloadToken: number;
};

const formatTalkDate = (dateKey: string): string =>
  parseDateKey(dateKey)?.toLocaleDateString(getActiveLocale(), { weekday: 'long', day: '2-digit', month: 'short' })
    ?? dateKey;

/** Salidas a discursar del propio hermano. No se muestra si no tiene ninguna. */
export function MyOutgoingTalksCard({ congregationId, uid, reloadToken }: Props) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const { t } = useI18n();
  const [talks, setTalks] = useState<OutgoingTalk[]>([]);
  const [failed, setFailed] = useState(false);

  const lastRequestAt = useRef(0);
  const latestRequest = useRef(0);

  useEffect(() => {
    // Montaje y foco llegan juntos: una sola consulta cada 5 s, y solo la más reciente pinta.
    const now = Date.now();
    if (now - lastRequestAt.current < MIN_RELOAD_INTERVAL_MS) return;
    lastRequestAt.current = now;
    const requestId = latestRequest.current + 1;
    latestRequest.current = requestId;
    getMyUpcomingOutgoingTalks(congregationId, uid).then(
      (result) => { if (latestRequest.current === requestId) { setTalks(result); setFailed(false); } },
      () => { if (latestRequest.current === requestId) setFailed(true); },
    );
  }, [congregationId, uid, reloadToken]);

  if (talks.length === 0 && !failed) return null;

  return (
    <View style={styles.card}>
      <View style={styles.heading}>
        <Ionicons name="mic-outline" size={20} color={colors.primary} />
        <ThemedText style={styles.title}>{t('dashboard.myOutgoingTalks.title')}</ThemedText>
      </View>
      {failed ? (
        <ThemedText style={styles.muted}>{t('dashboard.myOutgoingTalks.loadFailed')}</ThemedText>
      ) : (
        talks.map((talk) => (
          <View key={talk.id} style={styles.row} accessible accessibilityLabel={t('dashboard.myOutgoingTalks.item', {
            date: formatTalkDate(talk.talkDate),
            time: talk.talkTime,
            congregation: talk.destinationCongregationName,
          })}>
            <ThemedText style={styles.date}>{capitalizeFirst(formatTalkDate(talk.talkDate))} · {talk.talkTime}</ThemedText>
            <ThemedText style={styles.muted}>{talk.destinationCongregationName}</ThemedText>
          </View>
        ))
      )}
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: 18,
      padding: 16,
      marginBottom: 16,
      gap: 10,
    },
    heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
    row: { gap: 2 },
    date: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
    muted: { fontSize: 13, color: colors.textMuted },
  });
