import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePathname, useRouter } from 'expo-router';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { ThemedText } from '@/src/components/themed-text';
import { useUser } from '@/src/context/user-context';
import { useI18n } from '@/src/i18n/index';
import { useAppColors } from '@/src/styles';
import {
  emptyTourProgress, getTourHref, getTourPath, getTourSteps, markTourStepSeen,
  nextUnseenStep, parseTourProgress, tourStorageKey, type TourProgress, type TourStep,
  type TourStepId,
} from './model';

type TourContextValue = {
  steps: TourStep[];
  progress: TourProgress;
  ready: boolean;
  storageError: boolean;
  canOffer: boolean;
  active: TourStep | undefined;
  start: (step?: TourStep) => void;
  dismiss: () => void;
  pause: () => void;
  advance: () => void;
  previous: () => void;
  open: (step: TourStep) => void;
};

const TourContext = createContext<TourContextValue | null>(null);

export function GuidedTourProvider({ children }: { children: ReactNode }) {
  const { appUser, uid, congregationId, isSessionValid } = useUser();
  const identity = uid && congregationId && isSessionValid ? tourStorageKey(uid, congregationId) : null;
  return (
    <TourSession key={identity ?? 'inactive'} storageKey={identity} user={appUser}>
      {children}
    </TourSession>
  );
}

function TourSession({ children, storageKey, user }: {
  children: ReactNode;
  storageKey: string | null;
  user: Parameters<typeof getTourSteps>[0];
}) {
  const router = useRouter();
  const [progress, setProgress] = useState(emptyTourProgress);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [activeId, setActiveId] = useState<TourStepId | null>(null);
  const pendingWrite = useRef<Promise<void>>(Promise.resolve());
  const steps = storageKey ? getTourSteps(user) : [];
  const active = steps.find((step) => step.id === activeId);

  useEffect(() => {
    if (!storageKey) return;
    let mounted = true;
    void AsyncStorage.getItem(storageKey).then((raw) => {
      if (mounted) setProgress(parseTourProgress(raw));
    }).catch(() => {
      if (mounted) setStorageError(true);
    }).finally(() => {
      if (mounted) setReady(true);
    });
    return () => { mounted = false; };
  }, [storageKey]);

  const save = (value: TourProgress) => {
    setProgress(value);
    if (!storageKey) return;
    pendingWrite.current = pendingWrite.current.catch(() => undefined).then(async () => {
      try {
        await AsyncStorage.setItem(storageKey, JSON.stringify(value));
        setStorageError(false);
      } catch {
        setStorageError(true);
      }
    });
  };

  const open = (step: TourStep) => {
    if (steps.some((item) => item.id === step.id)) router.navigate(getTourHref(step) as never);
  };

  const start = (step?: TourStep) => {
    if (!ready) return;
    const target = step ? steps.find((item) => item.id === step.id) : nextUnseenStep(steps, progress) ?? steps[0];
    if (!target) return;
    save({ ...progress, offered: true });
    setActiveId(target.id);
    open(target);
  };

  const advance = () => {
    if (!active) return;
    save(markTourStepSeen(progress, active));
    const next = steps[steps.indexOf(active) + 1];
    if (next) {
      setActiveId(next.id);
      open(next);
    } else {
      setActiveId(null);
    }
  };

  const previous = () => {
    if (!active) return;
    const prior = steps[steps.indexOf(active) - 1];
    if (prior) {
      setActiveId(prior.id);
      open(prior);
    }
  };

  return (
    <TourContext.Provider value={{
      steps, progress, ready, storageError,
      canOffer: ready && !storageError && !progress.offered && steps.length > 0,
      active, start, dismiss: () => save({ ...progress, offered: true }),
      pause: () => setActiveId(null), advance, previous, open,
    }}>
      {children}
    </TourContext.Provider>
  );
}

export function useGuidedTour() {
  return useContext(TourContext);
}

function TourButton({ label, onPress, primary = false }: {
  label: string;
  onPress: () => void;
  primary?: boolean;
}) {
  const colors = useAppColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[
      styles.button, { borderColor: colors.border, backgroundColor: primary ? colors.primary : colors.surface },
    ]}>
      <ThemedText style={{ color: primary ? colors.onPrimary : colors.textPrimary, fontWeight: '600' }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

export function GuidedTourBanner() {
  const tour = useGuidedTour();
  const pathname = usePathname().replace(/\/$/, '') || '/';
  const { t } = useI18n();
  const colors = useAppColors();
  if (!tour?.ready) return null;
  const { active, steps } = tour;
  const offer = !active && tour.canOffer && pathname === '/';
  if (!offer && !active) return null;
  const onTarget = active ? pathname === getTourPath(active) : false;
  const position = active ? steps.indexOf(active) : -1;

  return (
    <View style={[styles.banner, { backgroundColor: colors.surface, borderColor: colors.primary }]}>
      <ThemedText accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
        {active ? t(active.title) : t('tour.invite')}
      </ThemedText>
      {active ? (
        <ThemedText style={{ color: colors.textMuted }}>
          {t('tour.step', { current: position + 1, total: steps.length })}
        </ThemedText>
      ) : null}
      <ThemedText style={{ color: colors.textPrimary }}>
        {active ? t(active.description) : t('tour.intro')}
      </ThemedText>
      {tour.storageError ? <ThemedText style={{ color: colors.error }}>{t('tour.storageError')}</ThemedText> : null}
      <View style={styles.actions}>
        {active ? (
          <>
            <TourButton label={t('tour.pause')} onPress={tour.pause} />
            {position > 0 ? <TourButton label={t('common.back')} onPress={tour.previous} /> : null}
            {onTarget
              ? <TourButton label={t(position === steps.length - 1 ? 'tour.finish' : 'tour.next')} onPress={tour.advance} primary />
              : <TourButton label={t('tour.openStep')} onPress={() => tour.open(active)} primary />}
          </>
        ) : (
          <>
            <TourButton label={t('tour.later')} onPress={tour.dismiss} />
            <TourButton label={t('tour.start')} onPress={() => tour.start()} primary />
          </>
        )}
      </View>
    </View>
  );
}

export function GuidedTourCenter() {
  const tour = useGuidedTour();
  const { t } = useI18n();
  const colors = useAppColors();
  const [expanded, setExpanded] = useState(false);
  if (!tour?.ready || !tour.steps.length) return null;
  const seen = tour.steps.filter((step) => tour.progress.seen.includes(step.id)).length;
  const total = tour.steps.length;
  return (
    <View style={[styles.center, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={styles.row}>
        <Ionicons name="compass-outline" size={24} color={colors.primary} />
        <View style={styles.fill}>
          <ThemedText style={[styles.title, { color: colors.textPrimary }]}>{t('tour.title')}</ThemedText>
          <ThemedText style={{ color: colors.textMuted }}>{t('tour.progress', { seen, total })}</ThemedText>
        </View>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
      </Pressable>
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: seen }} style={[styles.track, { backgroundColor: colors.border }]}>
        <View style={[styles.trackFill, { backgroundColor: colors.primary, width: (seen / total * 100) + '%' as `${number}%` }]} />
      </View>
      <TourButton primary label={t(seen === total ? 'tour.repeat' : 'tour.resume')} onPress={() => tour.start()} />
      {tour.storageError ? <ThemedText style={{ color: colors.error }}>{t('tour.storageError')}</ThemedText> : null}
      {expanded ? tour.steps.map((step) => {
        const viewed = tour.progress.seen.includes(step.id);
        return (
          <Pressable key={step.id} accessibilityRole="button" accessibilityLabel={t(step.title) + ': ' + t(viewed ? 'tour.seen' : 'tour.pending')} onPress={() => tour.start(step)} style={[styles.row, styles.item, { borderColor: colors.border }]}>
            <Ionicons name={viewed ? 'checkmark-circle-outline' : 'ellipse-outline'} size={20} color={viewed ? colors.primary : colors.textMuted} />
            <View style={styles.fill}>
              <ThemedText style={{ color: colors.textPrimary }}>{t(step.title)}</ThemedText>
              <ThemedText style={{ color: colors.textMuted }}>{t(viewed ? 'tour.seen' : 'tour.pending')}</ThemedText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        );
      }) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { padding: 12, gap: 6, borderBottomWidth: 2 },
  center: { padding: 14, gap: 10, borderWidth: 1, borderRadius: 12 },
  title: { fontWeight: '700', fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  fill: { flex: 1 },
  item: { borderTopWidth: 1, paddingVertical: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderRadius: 8, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  trackFill: { height: 6, borderRadius: 3 },
});
