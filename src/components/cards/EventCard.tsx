import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { ThemedText } from '@/src/components/themed-text';
import {
  CongregationEvent,
  EVENT_TYPE_LABELS,
} from '@/src/types/event';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { type I18nContextType, useOptionalI18n } from '@/src/i18n/index';
import { getActiveLocale } from '@/src/i18n/active-locale';
import { interpolate } from '@/src/i18n/interpolate';

interface EventCardProps {
  event: CongregationEvent;
  canManage?: boolean;
  messageLines?: number;
  onEdit?: (event: CongregationEvent) => void;
  onDelete?: (event: CongregationEvent) => void;
}

const formatEventDate = (date: Date, i18n: I18nContextType | undefined): string => {
  const options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Mexico_City',
  };
  return i18n?.formatDate?.(date, options)
    ?? new Intl.DateTimeFormat(getActiveLocale(), options).format(date);
};

const resolveDateLabel = (event: CongregationEvent, i18n: I18nContextType | undefined): string => {
  const start = event.startDate.toDate();
  const end = event.endDate.toDate();
  const sameDay =
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Mexico_City',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(start) ===
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Mexico_City',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(end);

  if (sameDay) {
    return formatEventDate(start, i18n);
  }

  const template = i18n?.t('components.cards.eventFromTo') ?? 'Del {start} al {end}';
  const startLabel = formatEventDate(start, i18n);
  const endLabel = formatEventDate(end, i18n);
  return interpolate(template, { start: startLabel, end: endLabel });
};

const resolveMainText = (event: CongregationEvent, i18n: I18nContextType | undefined): string => {
  if (event.type === 'visita_superintendente') {
    return event.superintendentName ?? (i18n?.t('components.cards.eventSuperintendentDefault') ?? 'Superintendente de Circuito');
  }

  return event.title ?? i18n?.t(`events.type.${event.type}`) ?? EVENT_TYPE_LABELS[event.type];
};

export function EventCard({
  event,
  canManage = false,
  messageLines,
  onEdit,
  onDelete,
}: EventCardProps) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const i18n = useOptionalI18n();
  const accent = event.color;

  return (
    <View style={[styles.card, { borderLeftColor: accent }]}>
      <View style={styles.header}>
        <View style={[styles.badge, { backgroundColor: accent + '20', borderColor: accent + '70' }]}>
          <ThemedText style={[styles.badgeText, { color: accent }]}>
            {i18n?.t(`events.type.${event.type}`) ?? EVENT_TYPE_LABELS[event.type]}
          </ThemedText>
        </View>

        {canManage ? (
          <View style={styles.actions}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={i18n?.t('events.edit') ?? 'Editar evento'}
              style={styles.iconButton}
              onPress={() => onEdit?.(event)}
              activeOpacity={0.75}
            >
              <Ionicons name="create-outline" size={16} color={colors.textSecondary} />
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={i18n?.t('events.delete') ?? 'Eliminar evento'}
              style={[styles.iconButton, styles.deleteButton]}
              onPress={() => onDelete?.(event)}
              activeOpacity={0.75}
            >
              <Ionicons name="trash-outline" size={16} color={colors.error} />
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      <ThemedText style={styles.title}>{resolveMainText(event, i18n)}</ThemedText>
      {event.message ? (
        <ThemedText style={styles.message} numberOfLines={messageLines}>{event.message}</ThemedText>
      ) : null}
      {!!event.categories?.length && <View style={styles.categories}>
        {event.categories.map((category) => <View key={category} style={[styles.badge, { borderColor: colors.border }]}>
          <ThemedText style={styles.metaText}>{i18n?.t(`events.category.${category}`) ?? category}</ThemedText>
        </View>)}
      </View>}
      <View style={styles.metaRow}>
        <Ionicons name="calendar-outline" size={14} color={colors.textMuted} />
        <ThemedText style={styles.metaText}>{i18n?.t('components.cards.eventDate') ?? 'Fecha:'} {resolveDateLabel(event, i18n)}</ThemedText>
      </View>

      {event.location ? (
        <View style={styles.metaRow}>
          <Ionicons name="location-outline" size={14} color={colors.textMuted} />
          <ThemedText style={styles.metaText}>{i18n?.t('components.cards.eventLocation') ?? 'Lugar:'} {event.location}</ThemedText>
        </View>
      ) : null}

      {event.superintendentWifeName ? (
        <View style={styles.metaRow}>
          <Ionicons name="people-outline" size={14} color={colors.textMuted} />
          <ThemedText style={styles.metaText}>
            {i18n?.t('components.cards.eventWife') ?? 'Esposa:'} {event.superintendentWifeName}
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderLeftWidth: 4,
      borderRadius: 8,
      padding: 12,
      gap: 8,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 10,
    },
    badge: {
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
      flexShrink: 1,
    },
    badgeText: {
      fontSize: 11,
      fontWeight: '800',
    },
    actions: {
      flexDirection: 'row',
      gap: 6,
    },
    iconButton: {
      width: 32,
      height: 32,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceRaised,
    },
    deleteButton: {
      backgroundColor: colors.error + '12',
      borderColor: colors.error + '45',
    },
    categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    title: {
      fontSize: 15,
      lineHeight: 20,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    message: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    metaText: {
      flex: 1,
      fontSize: 12,
      lineHeight: 17,
      color: colors.textMuted,
      fontWeight: '600',
    },
  });
