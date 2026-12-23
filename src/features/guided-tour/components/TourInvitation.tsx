import { useEffect, useState } from 'react';

import { TourButton } from '@/src/features/guided-tour/components/TourButton';
import { TourDialog } from '@/src/features/guided-tour/components/TourDialog';
import { useGuidedTour } from '@/src/features/guided-tour/GuidedTourProvider';
import { locateTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import { useI18n } from '@/src/i18n';
import { useIsBlockingModalOpen } from '@/src/utils/ui/blocking-modals';

const CHECK_INTERVAL_MS = 600;

/** Espera a que el inicio esté en pantalla y no haya otro aviso abierto. */
function useIsHomeReady(isWaiting: boolean): boolean {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (!isWaiting) return;
    let isCancelled = false;
    const timer = setInterval(() => {
      void locateTourTarget('home.greeting').then((target) => {
        if (!target || isCancelled) return;
        clearInterval(timer);
        setIsReady(true);
      });
    }, CHECK_INTERVAL_MS);
    return () => {
      isCancelled = true;
      clearInterval(timer);
      setIsReady(false);
    };
  }, [isWaiting]);

  return isReady;
}

export function TourInvitation() {
  const { t } = useI18n();
  const { isInviting, answerInvite } = useGuidedTour();
  const isBlocked = useIsBlockingModalOpen();
  const isWaiting = isInviting && !isBlocked;
  const isReady = useIsHomeReady(isWaiting);

  if (!isWaiting || !isReady) return null;

  return (
    <TourDialog
      icon="compass-outline"
      title={t('tour.invitation.title')}
      message={t('tour.invitation.message')}
      hint={t('tour.invitation.hint')}
      onDismiss={() => answerInvite('later')}
      testID="tour-invitation"
    >
      <TourButton label={t('tour.invitation.accept')} onPress={() => answerInvite('accepted')} />
      <TourButton variant="secondary" label={t('tour.invitation.later')} onPress={() => answerInvite('later')} />
      <TourButton variant="link" label={t('tour.invitation.never')} onPress={() => answerInvite('never')} />
    </TourDialog>
  );
}
