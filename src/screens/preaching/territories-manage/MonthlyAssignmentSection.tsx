import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';

import { ErrorState } from '@/src/components/common/ErrorState';
import { LoadingState } from '@/src/components/common/LoadingState';
import { ThemedText } from '@/src/components/themed-text';
import { useMonthlyTerritoryAssignment } from '@/src/hooks/use-territories';
import { useI18n } from '@/src/i18n/index';
import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { createStyles } from '@/src/screens/preaching/territories-manage/styles';
import { CONGREGATION_TARGET_KEY, getTargetKey } from '@/src/services/territories/monthly-targets';
import { useAppColors } from '@/src/styles';
import {
  getCurrentMonthId,
  getNextMonthId,
  type PreachingGroup,
  type Territory,
} from '@/src/types/territory';
import { formatMonthLabel } from '@/src/utils/dates/month-label';

type Target = { key: string; title: string; territories: Territory[] };

export function MonthlyAssignmentSection({
  congregationId,
  territories,
  groups,
  canManage,
  saving,
  initialTargetKey,
  onSave,
}: {
  congregationId: string | null;
  territories: Territory[];
  groups: PreachingGroup[];
  canManage: boolean;
  saving: boolean;
  /** Destino que se abre ya en edición. */
  initialTargetKey: string | null;
  onSave: (monthId: string, targetKey: string, territoryIds: string[]) => Promise<boolean>;
}) {
  const { language, t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);
  const [months] = useState(() => [getCurrentMonthId(), getNextMonthId()]);
  const [monthId, setMonthId] = useState(months[0]);
  const [editingKey, setEditingKey] = useState(initialTargetKey);
  // null: sin cambios respecto a lo guardado.
  const [draftIds, setDraftIds] = useState<string[] | null>(null);
  // Cubre el guardado y la recarga: un cambio hecho mientras tanto se perdería.
  const [submitting, setSubmitting] = useState(false);
  const busy = saving || submitting;
  const monthly = useMonthlyTerritoryAssignment(canManage ? congregationId : null, monthId);

  if (!canManage) {
    return <ErrorState denied message={t('territoriesManagement.assignNoPermission')} />;
  }

  const activeTerritories = territories.filter((territory) => territory.status === 'active');
  const idsByKey = new Map(
    monthly.assignment?.assignments.map((target) => [getTargetKey(target), target.territoryIds])
  );
  const targets: Target[] = [
    { id: CONGREGATION_TARGET_KEY, name: t('territories.wholeCongregation') },
    ...groups.filter((group) => group.isActive),
  ].map(({ id, name }) => {
    const ids = (id === editingKey ? draftIds : null) ?? idsByKey.get(id) ?? [];
    return {
      key: id,
      title: name,
      territories: activeTerritories.filter((territory) => ids.includes(territory.id)),
    };
  });
  const hasChanges = draftIds !== null;

  const closeEditor = () => {
    setEditingKey(null);
    setDraftIds(null);
  };

  const toggle = (target: Target, territoryId: string) => {
    const ids = target.territories.map((territory) => territory.id);
    setDraftIds(ids.includes(territoryId) ? ids.filter((id) => id !== territoryId) : [...ids, territoryId]);
  };

  const save = async (target: Target) => {
    setSubmitting(true);
    const saved = await onSave(monthId, target.key, target.territories.map((territory) => territory.id));
    // También tras un error: otra persona pudo cambiar el mes mientras tanto.
    await monthly.refresh();
    if (saved) closeEditor();
    setSubmitting(false);
  };

  return (
    <View style={styles.stack}>
      <View style={styles.section}>
        <ThemedText style={styles.sectionTitle} heading={2}>
          {t('territoriesManagement.tabs.monthly')}
        </ThemedText>
        <View style={styles.monthRow}>
          {months.map((month) => {
            const selected = month === monthId;
            return (
              <TouchableOpacity
                key={month}
                style={[styles.chip, selected && styles.chipActive, hasChanges && !selected && styles.disabledButton]}
                disabled={hasChanges}
                onPress={() => setMonthId(month)}
                accessibilityRole="button"
                {...accessibilityStateProps({ selected })}
              >
                <ThemedText style={[styles.chipText, selected && styles.chipTextActive]}>
                  {formatMonthLabel(month, language)}
                </ThemedText>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {monthly.loading ? <LoadingState message={t('territories.loading')} /> : null}
      {monthly.error ? <ErrorState message={monthly.error} onRetry={() => void monthly.refresh()} /> : null}

      {monthly.loading || monthly.error
        ? null
        : targets.map((target) => {
            const editing = target.key === editingKey;
            return (
              <View key={target.key} style={styles.section}>
                <View style={styles.sectionHeader}>
                  <View style={styles.cardText}>
                    <ThemedText style={styles.sectionTitle} heading={2}>{target.title}</ThemedText>
                    <ThemedText style={styles.cardSubtitle}>
                      {`${target.territories.length} ${t(
                        target.territories.length === 1 ? 'territories.countOne' : 'territories.countMany'
                      )}`}
                    </ThemedText>
                  </View>
                  {editing ? null : (
                    <TouchableOpacity
                      style={[styles.iconButton, hasChanges && styles.disabledButton]}
                      disabled={hasChanges}
                      onPress={() => setEditingKey(target.key)}
                      accessibilityRole="button"
                      accessibilityLabel={t('common.editItemA11y', { name: target.title })}
                    >
                      <Ionicons name="create-outline" size={18} color={colors.primary} />
                    </TouchableOpacity>
                  )}
                </View>

                {editing ? (
                  <TerritoryPicker
                    territories={activeTerritories}
                    selected={target.territories}
                    taken={targets.filter((other) => other.key !== target.key).flatMap((other) => other.territories)}
                    disabled={busy}
                    onToggle={(territoryId) => toggle(target, territoryId)}
                  />
                ) : null}

                {target.territories.length === 0 ? (
                  <ThemedText style={styles.cardSubtitle}>{t('territories.emptySection')}</ThemedText>
                ) : (
                  target.territories.map((territory) => (
                    <ThemedText key={territory.id} style={styles.territoryLine}>
                      {`${territory.number}. ${territory.description}`}
                    </ThemedText>
                  ))
                )}

                {editing ? (
                  <View style={styles.formActions}>
                    <TouchableOpacity
                      style={[styles.secondaryButton, styles.formButton]}
                      disabled={busy}
                      onPress={closeEditor}
                      accessibilityRole="button"
                    >
                      <ThemedText style={styles.secondaryButtonText}>{t('common.cancel')}</ThemedText>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.primaryButton, styles.formButton, (busy || !hasChanges) && styles.disabledButton]}
                      disabled={busy || !hasChanges}
                      onPress={() => void save(target)}
                      accessibilityRole="button"
                    >
                      <Ionicons name="save-outline" size={18} color={colors.onPrimary} />
                      <ThemedText style={styles.primaryButtonText}>{t('forms.saveChanges')}</ThemedText>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            );
          })}
    </View>
  );
}

function TerritoryPicker({
  territories,
  selected,
  taken,
  disabled,
  onToggle,
}: {
  territories: Territory[];
  selected: Territory[];
  taken: Territory[];
  disabled: boolean;
  onToggle: (territoryId: string) => void;
}) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);

  if (territories.length === 0) {
    return <ThemedText style={styles.cardSubtitle}>{t('territories.empty')}</ThemedText>;
  }

  return (
    <>
      <View style={styles.chipWrap}>
        {territories.map((territory) => {
          const isSelected = selected.includes(territory);
          const unavailable = disabled || (taken.includes(territory) && !isSelected);
          return (
            <TouchableOpacity
              key={territory.id}
              style={[styles.chip, isSelected && styles.chipActive, unavailable && styles.disabledButton]}
              disabled={unavailable}
              onPress={() => onToggle(territory.id)}
              accessibilityRole="button"
              {...accessibilityStateProps({ selected: isSelected })}
            >
              <ThemedText style={[styles.chipText, isSelected && styles.chipTextActive]}>
                {`#${territory.number}`}
              </ThemedText>
            </TouchableOpacity>
          );
        })}
      </View>
      {taken.length > 0 ? (
        <ThemedText style={styles.cardSubtitle}>{t('territoriesManagement.takenHint')}</ThemedText>
      ) : null}
    </>
  );
}
