import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { buildEventShifts, EVENT_TIME_ZONE } from '@/functions/src/shared/event-planning';
import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { LoadingState } from '@/src/components/common/LoadingState';
import { EventCard } from '@/src/components/cards/EventCard';
import { useContentColumn } from '@/src/components/layout/content-width';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { useUser } from '@/src/context/user-context';
import { useI18n } from '@/src/i18n';
import { getEventById } from '@/src/services/events/events-service';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { CongregationEvent } from '@/src/types/event';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { canManageEvents } from '@/src/utils/permissions/permissions';

export function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { uid, appUser, congregationId, loadingProfile, profileError } = useUser();
  const { formatDate, t } = useI18n();
  const colors = useAppColors();
  const column = useContentColumn('form');
  const styles = createStyles(colors);
  const canManage = appUser?.isActive && canManageEvents(appUser);

  const requestKey = uid && congregationId && id ? JSON.stringify([uid, congregationId, id]) : null;
  const [eventState, setEventState] = useState<{
    requestKey: string | null;
    event: CongregationEvent | null;
    error: string | null;
  }>({ requestKey: null, event: null, error: null });

  useFocusEffect(useCallback(() => {
    if (loadingProfile || !congregationId || !id || !requestKey) return;

    let active = true;

    void getEventById(id)
      .then((doc) => {
        if (!active) return;
        // getEventById no filtra por congregacion: la coleccion 'events' es raiz,
        // asi que la pertenencia se verifica aqui antes de mostrar cualquier dato.
        if (!doc || doc.congregationId !== congregationId) {
          setEventState({ requestKey, event: null, error: t('eventDetail.notFound') });
          return;
        }

        setEventState({ requestKey, event: doc, error: null });
      })
      .catch((requestError) => {
        if (active) setEventState({ requestKey, event: null, error: formatFirestoreError(requestError) });
      });

    return () => {
      active = false;
    };
  }, [congregationId, id, loadingProfile, requestKey, t]));

  const hasCurrentEvent = eventState.requestKey === requestKey;
  const loading = loadingProfile || Boolean(requestKey && !hasCurrentEvent);
  const event = hasCurrentEvent ? eventState.event : null;
  const error = !requestKey && !loadingProfile
    ? profileError ?? t('eventDetail.notFound')
    : hasCurrentEvent ? eventState.error : null;

  if (loading) return <LoadingState message={t('eventDetail.loading')} />;
  if (error || !event) return <ErrorScreen title={t('eventDetail.title')} message={error ?? t('eventDetail.notFound')} />;

  const formatEventDate = (date: Date): string =>
    formatDate(date, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: EVENT_TIME_ZONE,
    });
  const dateRangeLabel = event.startDate.toMillis() === event.endDate.toMillis()
    || formatEventDate(event.startDate.toDate()) === formatEventDate(event.endDate.toDate())
    ? formatEventDate(event.startDate.toDate())
    : `${formatEventDate(event.startDate.toDate())} - ${formatEventDate(event.endDate.toDate())}`;

  return (
    <ScreenContainer scrollable={false} padded={false} width="form">
      <PageHeader
        title={t('eventDetail.title')}
        showBack
        actions={
          canManage ? (
            <TouchableOpacity
              accessibilityRole="button" accessibilityLabel={t('events.edit')} style={styles.editBtn}
              onPress={() => router.push(`/(protected)/events/edit/${event.id}` as never)}
            >
              <Ionicons name="pencil-outline" size={18} color={colors.primary} />
            </TouchableOpacity>
          ) : undefined
        }
      />

      <ScrollView contentContainerStyle={[styles.content, column]} showsVerticalScrollIndicator={false}>
        <EventCard event={event} />

        <View style={styles.detailCard}>
          <DetailRow icon="calendar-outline" label={t('eventDetail.date')} value={dateRangeLabel} colors={colors} />
          {event.type !== 'anuncio' && <DetailRow
            icon="location-outline"
            label={t('eventDetail.location')}
            value={event.location ?? t('eventDetail.noLocation')}
            colors={colors}
          />}
          {event.audience && <DetailRow icon="people-outline" label={t('events.audience')}
            value={event.audience.name ?? t(`events.audience.${event.audience.kind}`)} colors={colors} />}
          {event.superintendentName ? (
            <DetailRow
              icon="person-outline"
              label={t('eventDetail.superintendent')}
              value={event.superintendentName}
              colors={colors}
            />
          ) : null}
          {event.superintendentWifeName ? (
            <DetailRow
              icon="people-outline"
              label={t('eventDetail.superintendentWife')}
              value={event.superintendentWifeName}
              colors={colors}
            />
          ) : null}
        </View>
        {[...event.schedules ?? []].sort((first, second) =>
          first.date.localeCompare(second.date) || first.startTime.localeCompare(second.startTime)
        ).map((schedule, index) => {
          const names = new Map(schedule.people.map((person) => [person.uid, person.name]));
          return (
            <View key={`${schedule.date}/${index}`} style={styles.detailCard}>
              <ThemedText style={styles.detailValue}>{schedule.name}</ThemedText>
              <ThemedText style={styles.detailLabel}>{formatEventDate(new Date(`${schedule.date}T12:00:00Z`))}</ThemedText>
              {buildEventShifts(schedule).map((shift, position) => {
                const members = schedule.teams[position]?.memberIds ?? [];
                const myShift = uid && members.includes(uid);
                return <DetailRow key={shift.start} icon={myShift ? 'checkmark-circle-outline' : 'time-outline'}
                  label={`${shift.start} – ${shift.end}${myShift ? ' · ' + t('events.myShift') : ''}`}
                  value={members.map((member) => names.get(member) ?? t('events.member')).join(', ')} colors={colors} />;
              })}
            </View>
          );
        })}
      </ScrollView>
    </ScreenContainer>
  );
}

function DetailRow({
  icon,
  label,
  value,
  colors,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  colors: AppColorSet;
}) {
  const styles = createStyles(colors);
  return (
    <View style={styles.detailRow}>
      <Ionicons name={icon} size={18} color={colors.textMuted} />
      <View style={styles.detailText}>
        <ThemedText style={styles.detailLabel}>{label}</ThemedText>
        <ThemedText style={styles.detailValue}>{value}</ThemedText>
      </View>
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    content: { padding: 14, paddingBottom: 28, gap: 12 },
    editBtn: { padding: 8, borderRadius: 8, backgroundColor: colors.primary + '18' },
    detailCard: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      backgroundColor: colors.surface,
      padding: 14,
      gap: 14,
    },
    detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    detailText: { flex: 1, gap: 2 },
    detailLabel: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
    detailValue: { fontSize: 15, color: colors.textPrimary, fontWeight: '700' },
  });
