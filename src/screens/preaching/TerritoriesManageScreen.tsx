import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { TextInput, TouchableOpacity, View } from 'react-native';

import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { useTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { ErrorState } from '@/src/components/common/ErrorState';
import { LoadingState } from '@/src/components/common/LoadingState';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { PreachingGroupUserPickerModal } from '@/src/components/preaching/PreachingGroupUserPickerModal';
import { ThemedText } from '@/src/components/themed-text';
import { useUser } from '@/src/context/user-context';
import {
  useActiveCongregationUsers,
  usePreachingGroups,
  useTerritoriesCatalog,
  useTerritoryMutations,
} from '@/src/hooks/use-territories';
import { useI18n } from '@/src/i18n/index';
import { PrintListButton } from '@/src/modules/printing/components/PrintListButton';
import { MonthlyAssignmentSection } from '@/src/screens/preaching/territories-manage/MonthlyAssignmentSection';
import { createStyles } from '@/src/screens/preaching/territories-manage/styles';
import { TerritoryCatalogSection } from '@/src/screens/preaching/territories-manage/TerritoryCatalogSection';
import { useAppColors } from '@/src/styles';
import type { PreachingGroup } from '@/src/types/territory';
import type { AppUser } from '@/src/types/user';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { showAlert } from '@/src/utils/ui/alerts';
import {
  canAssignMonthlyTerritories,
  canManagePreachingGroups,
  canManageTerritoryCatalog,
  hasTerritoryPermission,
} from '@/src/utils/permissions/permissions';

type TabKey = 'territories' | 'groups' | 'monthly';
type GroupPicker = 'captain' | 'assistant' | 'members';

type GroupDraft = {
  id?: string;
  number: string;
  captainUserId: string;
  assistantUserId: string;
  memberIds: string[];
};

const emptyGroupDraft = (): GroupDraft => ({ number: '', captainUserId: '', assistantUserId: '', memberIds: [] });

export function TerritoriesManageScreen() {
  const { t } = useI18n();
  const colors = useAppColors();
  const tabsTarget = useTourTarget('territories.tabs');
  const styles = createStyles(colors);
  const { appUser, uid, congregationId, loadingProfile } = useUser();
  const params = useLocalSearchParams<{ tab?: string; target?: string }>();
  const [tab, setTab] = useState<TabKey>(params.tab === 'monthly' ? 'monthly' : 'territories');
  const catalog = useTerritoriesCatalog(congregationId);
  const groups = usePreachingGroups(congregationId);
  const canGroups = canManagePreachingGroups(appUser);
  // Solo el editor de grupos elige personas; catalogo y asignacion mensual no las cargan.
  const users = useActiveCongregationUsers(canGroups ? congregationId : null);
  const mutations = useTerritoryMutations(congregationId, uid);

  const canCatalog = canManageTerritoryCatalog(appUser);
  const canAssign = canAssignMonthlyTerritories(appUser);
  const canManageAny = canCatalog || canGroups || canAssign;
  const loading = loadingProfile || catalog.loading || groups.loading || users.loading;
  const error = catalog.error ?? groups.error ?? users.error;

  if (loading) return <LoadingState message={t('territoriesManagement.loading')} />;
  if (!appUser || !canManageAny) {
    return (
      <ScreenContainer width="detail">
        <PageHeader title={t('territories.manageTitle')} showBack style={styles.header} />
        <ErrorState denied message={t('territoriesManagement.noPermission')} />
      </ScreenContainer>
    );
  }
  if (error) return <ErrorScreen title={t('territories.manageTitle')} message={error} />;

  return (
    <ScreenContainer width="detail">
      <PageHeader
        title={t('territories.manageTitle')}
        showBack
        style={styles.header}
        actions={<PrintListButton list="preachingGroups" />}
      />

      <View {...tabsTarget} style={styles.tabs}>
        <TabButton
          label={t('territoriesManagement.tabs.territories')}
          active={tab === 'territories'}
          onPress={() => setTab('territories')}
        />
        <TabButton
          label={t('territoriesManagement.tabs.groups')}
          active={tab === 'groups'}
          onPress={() => setTab('groups')}
        />
        <TabButton
          label={t('territoriesManagement.tabs.monthly')}
          active={tab === 'monthly'}
          onPress={() => setTab('monthly')}
        />
      </View>

      {tab === 'territories' ? (
        <TerritoryCatalogSection
          territories={catalog.territories}
          canCreate={hasTerritoryPermission(appUser, 'create')}
          canEdit={hasTerritoryPermission(appUser, 'edit')}
          canArchive={hasTerritoryPermission(appUser, 'delete')}
          saving={mutations.saving}
          onSave={async ({ id, number, description }) => {
            try {
              const input = { number, description, status: 'active' as const };
              if (id) await mutations.updateTerritory(id, input);
              else await mutations.createTerritory(input);
              await catalog.refresh();
              showAlert(
                t('territoriesManagement.tabs.territories'),
                t('territoriesManagement.territorySaved')
              );
              return true;
            } catch (saveError) {
              showAlert(t('common.error'), formatFirestoreError(saveError));
              return false;
            }
          }}
          onArchive={async (territoryId) => {
            try {
              await mutations.deactivateTerritory(territoryId);
              await catalog.refresh();
            } catch (saveError) {
              showAlert(t('common.error'), formatFirestoreError(saveError));
            }
          }}
        />
      ) : null}

      {tab === 'groups' ? (
        <GroupsSection
          groups={groups.groups}
          users={users.users}
          canManage={canGroups}
          saving={mutations.saving}
          onSave={async (draft) => {
            try {
              const selectedUsers = users.users.filter((user) => draft.memberIds.includes(user.uid));
              const captain = users.users.find((user) => user.uid === draft.captainUserId);
              const assistant = users.users.find((user) => user.uid === draft.assistantUserId);
              const input = {
                number: Number(draft.number.trim()),
                captainUserId: draft.captainUserId,
                captainName: captain?.displayName ?? '',
                assistantUserId: assistant?.uid ?? null,
                assistantName: assistant?.displayName ?? null,
                memberIds: draft.memberIds,
                memberNames: selectedUsers.map((user) => user.displayName),
                isActive: true,
              };
              if (draft.id) await mutations.updatePreachingGroup(draft.id, input);
              else await mutations.createPreachingGroup(input);
              await groups.refresh();
              showAlert(
                t('territoriesManagement.tabs.groups'),
                t('territoriesManagement.groupSaved')
              );
              return true;
            } catch (saveError) {
              showAlert(t('common.error'), formatFirestoreError(saveError));
              return false;
            }
          }}
          onDeactivate={async (groupId) => {
            try {
              await mutations.deactivatePreachingGroup(groupId);
              await groups.refresh();
            } catch (saveError) {
              showAlert(t('common.error'), formatFirestoreError(saveError));
            }
          }}
        />
      ) : null}

      {tab === 'monthly' ? (
        <MonthlyAssignmentSection
          congregationId={congregationId}
          territories={catalog.territories}
          groups={groups.groups}
          canManage={canAssign}
          saving={mutations.saving}
          initialTargetKey={params.target ?? null}
          onSave={async (monthId, targetKey, territoryIds) => {
            try {
              await mutations.saveMonthlyTerritoryTarget(monthId, targetKey, territoryIds);
              showAlert(
                t('territoriesManagement.tabs.monthly'),
                t('territoriesManagement.monthlySaved')
              );
              return true;
            } catch (saveError) {
              showAlert(t('common.error'), formatFirestoreError(saveError));
              return false;
            }
          }}
        />
      ) : null}
    </ScreenContainer>
  );
}

function TabButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  return (
    <TouchableOpacity style={[styles.tabButton, active && styles.tabButtonActive]} onPress={onPress} accessibilityRole="button" {...accessibilityStateProps({ selected: active })}>
      <ThemedText style={[styles.tabText, active && styles.tabTextActive]}>{label}</ThemedText>
    </TouchableOpacity>
  );
}

function GroupsSection({
  groups,
  users,
  canManage,
  saving,
  onSave,
  onDeactivate,
}: {
  groups: PreachingGroup[];
  users: AppUser[];
  canManage: boolean;
  saving: boolean;
  onSave: (draft: GroupDraft) => Promise<boolean>;
  onDeactivate: (groupId: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);
  const [draft, setDraft] = useState<GroupDraft>(emptyGroupDraft());
  const [picker, setPicker] = useState<GroupPicker | null>(null);
  const activeGroups = groups.filter((group) => group.isActive);
  const captain = users.find((user) => user.uid === draft.captainUserId);
  const assistant = users.find((user) => user.uid === draft.assistantUserId);

  if (!canManage) {
    return <ErrorState denied message={t('territoriesManagement.groupsNoPermission')} />;
  }

  const selectedIds = picker === 'captain'
    ? draft.captainUserId ? [draft.captainUserId] : []
    : picker === 'assistant'
      ? draft.assistantUserId ? [draft.assistantUserId] : []
      : draft.memberIds;
  const lockedReasons: Record<string, string> = {};
  if (picker === 'assistant' && draft.captainUserId) {
    lockedReasons[draft.captainUserId] = t('preachingGroups.isCaptain');
  }
  if (picker === 'members') {
    if (draft.captainUserId) {
      lockedReasons[draft.captainUserId] = t('preachingGroups.captainLocked');
    }
    if (draft.assistantUserId) {
      lockedReasons[draft.assistantUserId] = t('preachingGroups.assistantLocked');
    }
  }

  return (
    <View style={styles.stack}>
      <View style={styles.section}>
        <ThemedText style={styles.sectionTitle} heading={2}>
          {draft.id
            ? t('territoriesManagement.editGroup')
            : t('territoriesManagement.newGroup')}
        </ThemedText>
        <TextInput
          style={styles.input}
          value={draft.number}
          onChangeText={(number) => setDraft((current) => ({ ...current, number }))}
          placeholder={t('territoriesManagement.groupNumber')}
          accessibilityLabel={t('territoriesManagement.groupNumber')}
          placeholderTextColor={colors.textDisabled}
          keyboardType="number-pad"
        />
        <SelectionField
          label={t('preachingGroups.captain')}
          value={captain?.displayName}
          placeholder={t('preachingGroups.selectCaptain')}
          icon="person-outline"
          onPress={() => setPicker('captain')}
        />
        <SelectionField
          label={t('preachingGroups.assistant')}
          value={assistant?.displayName}
          placeholder={t('preachingGroups.selectAssistant')}
          icon="person-add-outline"
          onPress={() => setPicker('assistant')}
          onClear={draft.assistantUserId
            ? () => setDraft((current) => ({ ...current, assistantUserId: '' }))
            : undefined}
        />
        <SelectionField
          label={t('preachingGroups.members')}
          value={draft.memberIds.length > 0
            ? t('preachingGroups.membersSelected', { count: draft.memberIds.length })
            : undefined}
          placeholder={t('preachingGroups.selectMembers')}
          icon="people-outline"
          onPress={() => setPicker('members')}
        />
        <TouchableOpacity
          style={[
            styles.primaryButton,
            (saving || !draft.number.trim() || !draft.captainUserId) && styles.disabledButton,
          ]}
          disabled={saving || !draft.number.trim() || !draft.captainUserId}
          onPress={async () => {
            const saved = await onSave(draft);
            if (saved) setDraft(emptyGroupDraft());
          }}
          accessibilityRole="button"
        >
          <Ionicons name="save-outline" size={18} color={colors.onPrimary} />
          <ThemedText style={styles.primaryButtonText}>
            {t('territoriesManagement.saveGroup')}
          </ThemedText>
        </TouchableOpacity>
      </View>

      <View style={styles.list}>
        {activeGroups.map((group) => (
          <View key={group.id} style={styles.card}>
            <View style={styles.cardText}>
              <ThemedText style={styles.cardTitle}>{group.name}</ThemedText>
              <ThemedText style={styles.cardSubtitle}>
                {t('territoriesManagement.groupSummary', {
                  captain: group.captainName,
                  count: group.memberCount,
                })}
              </ThemedText>
            </View>
            <View style={styles.cardActions}>
              <TouchableOpacity
                style={styles.iconButton}
                onPress={() => setDraft({
                  id: group.id,
                  number: String(group.number),
                  captainUserId: group.captainUserId,
                  assistantUserId: group.assistantUserId ?? '',
                  memberIds: group.memberIds,
                })}
                accessibilityRole="button"
                accessibilityLabel={t('common.editItemA11y', { name: group.name })}
              >
                <Ionicons name="create-outline" size={18} color={colors.primary} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.iconButton} onPress={() => void onDeactivate(group.id)} accessibilityRole="button" accessibilityLabel={t('common.archiveItemA11y', { name: group.name })}>
                <Ionicons name="archive-outline" size={18} color={colors.error} />
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </View>

      <PreachingGroupUserPickerModal
        visible={picker !== null}
        title={
          picker === 'captain'
            ? t('preachingGroups.selectCaptain')
            : picker === 'assistant'
              ? t('preachingGroups.selectAssistant')
              : t('preachingGroups.selectMembers')
        }
        users={users}
        groups={activeGroups}
        currentGroupId={draft.id}
        selectedIds={selectedIds}
        multiple={picker === 'members'}
        lockedReasons={lockedReasons}
        onClose={() => setPicker(null)}
        onConfirm={(ids) => {
          if (picker === 'captain') {
            const captainUserId = ids[0] ?? '';
            setDraft((current) => ({
              ...current,
              captainUserId,
              assistantUserId:
                current.assistantUserId === captainUserId ? '' : current.assistantUserId,
              memberIds: captainUserId
                ? Array.from(new Set([...current.memberIds, captainUserId]))
                : current.memberIds,
            }));
          } else if (picker === 'assistant') {
            const assistantUserId = ids[0] ?? '';
            setDraft((current) => ({
              ...current,
              assistantUserId,
              memberIds: assistantUserId
                ? Array.from(new Set([...current.memberIds, assistantUserId]))
                : current.memberIds,
            }));
          } else if (picker === 'members') {
            setDraft((current) => ({
              ...current,
              memberIds: Array.from(
                new Set([
                  ...ids,
                  ...(current.captainUserId ? [current.captainUserId] : []),
                  ...(current.assistantUserId ? [current.assistantUserId] : []),
                ])
              ),
            }));
          }
          setPicker(null);
        }}
      />
    </View>
  );
}

function SelectionField({
  label,
  value,
  placeholder,
  icon,
  onPress,
  onClear,
}: {
  label: string;
  value?: string;
  placeholder: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  onClear?: () => void;
}) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);

  return (
    <View style={styles.selectionGroup}>
      <ThemedText style={styles.label}>{label}</ThemedText>
      <View style={styles.selectionField}>
        <TouchableOpacity
          style={styles.selectionMain}
          onPress={onPress}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${value ?? placeholder}`}
        >
          <View style={styles.selectionIcon}>
            <Ionicons name={icon} size={18} color={colors.primary} />
          </View>
          <ThemedText
            style={[styles.selectionValue, !value && styles.selectionPlaceholder]}
            numberOfLines={1}
          >
            {value ?? placeholder}
          </ThemedText>
          <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
        </TouchableOpacity>
        {onClear ? (
          <TouchableOpacity
            style={styles.clearSelection}
            onPress={onClear}
            accessibilityRole="button"
            accessibilityLabel={t('preachingGroups.clearSelection', { role: label.toLowerCase() })}
          >
            <Ionicons name="close-circle" size={19} color={colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}
