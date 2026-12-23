import { useRouter } from 'expo-router';

import { TourButton } from '@/src/features/guided-tour/components/TourButton';
import { TourDialog } from '@/src/features/guided-tour/components/TourDialog';
import { useGuidedTour } from '@/src/features/guided-tour/GuidedTourProvider';
import { useI18n } from '@/src/i18n';

export function TourFinishedDialog() {
  const { t } = useI18n();
  const router = useRouter();
  const { finished, closeFinished } = useGuidedTour();
  if (!finished) return null;

  const { unseen } = finished;
  const tour = t(`tour.tours.${finished.tour.text}.title`);

  return (
    <TourDialog
      icon={unseen ? 'flag-outline' : 'checkmark-circle-outline'}
      title={t(unseen ? 'tour.finished.partialTitle' : 'tour.finished.title')}
      message={unseen
        ? t('tour.finished.partialMessage', { tour, count: unseen })
        : t('tour.finished.message', { tour })}
      onDismiss={closeFinished}
      testID="tour-finished"
    >
      <TourButton
        label={t('tour.finished.more')}
        onPress={() => {
          closeFinished();
          router.navigate('/learning');
        }}
      />
      <TourButton variant="secondary" label={t('tour.finished.close')} onPress={closeFinished} />
    </TourDialog>
  );
}
