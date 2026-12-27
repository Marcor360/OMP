import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { type Href, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import { useI18n } from '@/src/i18n';
import { EventCard } from '@/src/components/cards/EventCard';
import { ThemedText } from '@/src/components/themed-text';
import { deleteEvent } from '@/src/services/events/events-service';
import { CongregationEvent } from '@/src/types/event';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';

interface DashboardEventsSectionProps {
  events: CongregationEvent[];
  loading: boolean;
  error: string | null;
  canManage: boolean;
  congregationId: string | null;
  onRefresh: () => void;
}

const eventEditHref = (eventId: string): Href => ({
  pathname: '/(protected)/events/edit/[id]',
  params: { id: eventId },
});

const eventDetailHref = (eventId: string): Href => ({
  pathname: '/(protected)/events/[id]',
  params: { id: eventId },
});

export function DashboardEventsSection({
  events,
  loading,
  error,
  canManage,
  congregationId,
  onRefresh,
}: DashboardEventsSectionProps) {
  const router = useRouter();
  const { t } = useI18n();
  const colors = useAppColors();
  const eventsTarget = useTourTarget('home.events');
  const styles = createStyles(colors);

  const handleDelete = async (event: CongregationEvent) => {
    const title = event.title ?? event.superintendentName ?? t(`events.type.${event.type}`);
    const confirmed = await confirmAlert({
      title: t('events.delete'), message: t('events.deleteConfirm', { title }),
      confirmLabel: t('events.delete'), cancelLabel: t('events.cancel'), destructive: true,
    });

    if (!confirmed) return;

    try {
      if (!congregationId) {
        throw new Error('No se encontro la congregacion del usuario actual.');
      }

      await deleteEvent({
        eventId: event.id,
        congregationId,
      });
      onRefresh();
    } catch (requestError) {
      showAlert(t('common.error'), formatFirestoreError(requestError));
    }
  };

  return (
    <View {...eventsTarget} style={styles.section}>
      <View style={styles.sectionHeader}>
        <ThemedText style={styles.sectionTitle} heading={2}>{t('events.title')}</ThemedText>
        {canManage ? (
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => router.push('/(protected)/events/create')}
            activeOpacity={0.8}
            accessibilityRole="button"
          >
            <Ionicons name="add" size={16} color={colors.onPrimary} />
            <ThemedText style={styles.addButtonText}>{t('events.new')}</ThemedText>
          </TouchableOpacity>
        ) : null}
      </View>

      {loading ? (
        <ThemedText style={styles.emptyText}>{t('events.loading')}</ThemedText>
      ) : error ? (
        <View style={styles.noticeBox}>
          <Ionicons name="information-circle-outline" size={16} color={colors.warning} />
          <ThemedText style={styles.noticeText}>
            {t(events.length ? 'events.eventRefreshError' : 'events.eventLoadError')}
          </ThemedText>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.retryButton}
            onPress={onRefresh}
            activeOpacity={0.8}
          >
            <ThemedText style={styles.retryText}>{t('common.retry')}</ThemedText>
          </TouchableOpacity>
        </View>
      ) : null}

      {!loading && !error && events.length === 0 ? (
        <ThemedText style={styles.emptyText}>
          {t('events.noEvents')}
        </ThemedText>
      ) : null}

      {events.length > 0 && (
        <View style={styles.list}>
          {events.map((event) => (
            <TouchableOpacity
              key={event.id}
              activeOpacity={0.85}
              onPress={() => router.push(eventDetailHref(event.id))}
              accessibilityRole={canManage ? undefined : 'button'}
            >
              <EventCard
                event={event}
                canManage={canManage}
                messageLines={3}
                onEdit={() => router.push(eventEditHref(event.id))}
                onDelete={handleDelete}
              />
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    section: {
      marginTop: 8,
      marginBottom: 16,
    },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 12,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    addButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.primary,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 7,
    },
    addButtonText: {
      color: colors.onPrimary,
      fontSize: 12,
      fontWeight: '800',
    },
    list: {
      gap: 10,
    },
    emptyText: {
      fontSize: 13,
      color: colors.textMuted,
      textAlign: 'center',
      paddingVertical: 16,
    },
    noticeBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 1,
      borderColor: colors.warning + '44',
      backgroundColor: colors.warning + '14',
      borderRadius: 8,
      padding: 10,
    },
    noticeText: {
      flex: 1,
      fontSize: 12,
      color: colors.warning,
      fontWeight: '700',
    },
    retryButton: {
      borderWidth: 1,
      borderColor: colors.warning + '55',
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
      backgroundColor: colors.surface,
    },
    retryText: {
      fontSize: 12,
      color: colors.warning,
      fontWeight: '800',
    },
  });
