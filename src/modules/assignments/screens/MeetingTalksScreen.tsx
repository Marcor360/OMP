import { FlatList, StyleSheet } from 'react-native';
import { Timestamp } from 'firebase/firestore';

import { EmptyState } from '@/src/components/common/EmptyState';
import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { LoadingState } from '@/src/components/common/LoadingState';
import { useContentColumn } from '@/src/components/layout/content-width';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { useUser } from '@/src/context/user-context';
import { useI18n } from '@/src/i18n/index';
import { isFirebaseErrorCode } from '@/src/lib/firebase/errors';
import { MeetingTalkCard } from '@/src/modules/assignments/components/MeetingTalkCard';
import { useMeetingTalks } from '@/src/modules/assignments/hooks/useMeetingTalks';
import { buildSectionsWithTalks, type PublicTalk } from '@/src/modules/assignments/utils/meeting-talks';
import { updateMeetingAssignmentsByManager } from '@/src/services/meetings/manager-meetings-service';
import type { Meeting } from '@/src/types/meeting';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { canManageOutgoingTalks } from '@/src/utils/permissions/permissions';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';

export function MeetingTalksScreen() {
  const column = useContentColumn('detail');
  const { t } = useI18n();
  const { appUser, congregationId, loadingProfile } = useUser();
  const canManage = canManageOutgoingTalks(appUser);
  const { error, loading, meetings, reload, users } = useMeetingTalks(congregationId, canManage);
  const title = t('meetingTalks.title');

  if (loadingProfile) return <LoadingState message={t('meetingTalks.loading')} />;
  if (!congregationId) return <ErrorScreen title={title} message={t('dashboard.noCongregation')} />;
  if (!canManage) return <ErrorScreen title={title} message={t('meetingTalks.noPermission')} />;
  if (loading) return <LoadingState message={t('meetingTalks.loading')} />;
  if (error) return <ErrorScreen title={title} message={error} onRetry={() => void reload()} />;

  const handleSave = async (meeting: Meeting, talks: PublicTalk[]): Promise<boolean> => {
    // El servidor retira de publicación toda reunión cuyas asignaciones cambian.
    if (meeting.publicationStatus === 'published' && !await confirmAlert({
      title: t('meetingTalks.publishedTitle'),
      message: t('meetingTalks.publishedMessage'),
      confirmLabel: t('meetingTalks.save'),
      cancelLabel: t('common.cancel'),
    })) return false;

    try {
      await updateMeetingAssignmentsByManager({
        congregationId,
        meetingId: meeting.id,
        sections: buildSectionsWithTalks(meeting, talks, users),
        expectedUpdatedAt: meeting.updatedAt instanceof Timestamp ? meeting.updatedAt : undefined,
      });
    } catch (requestError) {
      const isConflict = isFirebaseErrorCode(requestError, 'aborted');
      if (isConflict) await reload();
      showAlert(t('common.error'), isConflict ? t('meetingTalks.conflict') : formatFirestoreError(requestError));
      return false;
    }
    await reload();
    return true;
  };

  return (
    <ScreenContainer scrollable={false} padded={false} width="detail">
      <PageHeader title={title} subtitle={t('meetingTalks.subtitle')} showBack />
      <FlatList
        data={meetings}
        keyExtractor={(meeting) => meeting.id}
        renderItem={({ item }) => (
          <MeetingTalkCard
            meeting={item}
            users={users}
            congregationId={congregationId}
            onSave={(talks) => handleSave(item, talks)}
          />
        )}
        contentContainerStyle={[styles.content, column]}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <EmptyState
            icon="calendar-outline"
            title={t('meetingTalks.emptyTitle')}
            description={t('meetingTalks.emptyDescription')}
          />
        }
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({ content: { padding: 16, paddingBottom: 32 } });
