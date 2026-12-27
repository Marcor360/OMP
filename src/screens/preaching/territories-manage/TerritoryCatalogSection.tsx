import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { TextInput, TouchableOpacity, View } from 'react-native';

import { EmptyState } from '@/src/components/common/EmptyState';
import { ErrorState } from '@/src/components/common/ErrorState';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { createStyles } from '@/src/screens/preaching/territories-manage/styles';
import { useAppColors } from '@/src/styles';
import { TERRITORY_DESCRIPTION_MAX_LENGTH, type Territory } from '@/src/types/territory';
import { confirmAlert } from '@/src/utils/ui/alerts';

type TerritoryValues = { id?: string; number: number; description: string };

type SaveTerritory = (values: TerritoryValues) => Promise<boolean>;

export function TerritoryCatalogSection({
  territories,
  canCreate,
  canEdit,
  canArchive,
  saving,
  onSave,
  onArchive,
}: {
  territories: Territory[];
  canCreate: boolean;
  canEdit: boolean;
  canArchive: boolean;
  saving: boolean;
  onSave: SaveTerritory;
  onArchive: (territoryId: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);
  const [editingId, setEditingId] = useState<string | null>(null);
  const activeTerritories = territories.filter((territory) => territory.status === 'active');

  if (!canCreate && !canEdit && !canArchive) {
    return <ErrorState denied message={t('territoriesManagement.catalogNoPermission')} />;
  }

  const archive = async (territory: Territory) => {
    const confirmed = await confirmAlert({
      title: t('territoriesManagement.archiveTitle', { number: territory.number }),
      message: t('territoriesManagement.archiveMessage'),
      confirmLabel: t('territoriesManagement.archiveConfirm'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (confirmed) await onArchive(territory.id);
  };

  return (
    <View style={styles.stack}>
      {canCreate ? <TerritoryForm saving={saving} onSave={onSave} /> : null}

      {activeTerritories.length === 0 ? (
        <EmptyState icon="map-outline" title={t('territories.emptyTitle')} description={t('territories.empty')} />
      ) : null}

      <View style={styles.list}>
        {activeTerritories.map((territory) => {
          const title = t('territories.itemTitle', { number: territory.number });
          if (territory.id === editingId) {
            return (
              <TerritoryForm
                key={territory.id}
                territory={territory}
                saving={saving}
                onSave={async (values) => {
                  const saved = await onSave(values);
                  if (saved) setEditingId(null);
                  return saved;
                }}
                onCancel={() => setEditingId(null)}
              />
            );
          }

          return (
            <View key={territory.id} style={styles.card}>
              <View style={styles.cardText}>
                <ThemedText style={styles.cardTitle}>{title}</ThemedText>
                <ThemedText style={styles.cardSubtitle}>{territory.description}</ThemedText>
              </View>
              <View style={styles.cardActions}>
                {canEdit ? (
                  <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => setEditingId(territory.id)}
                    accessibilityRole="button"
                    accessibilityLabel={t('common.editItemA11y', { name: title })}
                  >
                    <Ionicons name="create-outline" size={18} color={colors.primary} />
                  </TouchableOpacity>
                ) : null}
                {canArchive ? (
                  <TouchableOpacity
                    style={styles.iconButton}
                    disabled={saving}
                    onPress={() => void archive(territory)}
                    accessibilityRole="button"
                    accessibilityLabel={t('common.archiveItemA11y', { name: title })}
                  >
                    <Ionicons name="archive-outline" size={18} color={colors.error} />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Sin `territory` crea uno nuevo; con él, edita su descripción (el número lo identifica). */
function TerritoryForm({
  territory,
  saving,
  onSave,
  onCancel,
}: {
  territory?: Territory;
  saving: boolean;
  onSave: SaveTerritory;
  onCancel?: () => void;
}) {
  const { t } = useI18n();
  const colors = useAppColors();
  const styles = createStyles(colors);
  const [number, setNumber] = useState(territory ? String(territory.number) : '');
  const [description, setDescription] = useState(territory?.description ?? '');
  // Cubre el guardado y la recarga: lo escrito mientras tanto se perdería.
  const [submitting, setSubmitting] = useState(false);
  const busy = saving || submitting;
  const trimmedDescription = description.trim();
  const descriptionTooLong = description.length > TERRITORY_DESCRIPTION_MAX_LENGTH;
  const canSave =
    !busy &&
    /^[1-9]\d*$/.test(number.trim()) &&
    trimmedDescription.length > 0 &&
    !descriptionTooLong &&
    trimmedDescription !== territory?.description;

  const save = async () => {
    setSubmitting(true);
    const saved = await onSave({
      id: territory?.id,
      number: Number(number.trim()),
      description: trimmedDescription,
    });
    if (saved && !territory) {
      setNumber('');
      setDescription('');
    }
    setSubmitting(false);
  };

  return (
    <View style={styles.section}>
      <ThemedText style={styles.sectionTitle} heading={2}>
        {territory
          ? t('common.editItemA11y', { name: t('territories.itemTitle', { number: territory.number }) })
          : t('territoriesManagement.newTerritory')}
      </ThemedText>
      {territory ? (
        <ThemedText style={styles.cardSubtitle}>{t('territoriesManagement.numberLocked')}</ThemedText>
      ) : (
        <TextInput
          style={styles.input}
          value={number}
          onChangeText={setNumber}
          placeholder={t('territories.number')}
          accessibilityLabel={t('territories.number')}
          placeholderTextColor={colors.textDisabled}
          keyboardType="number-pad"
          editable={!busy}
        />
      )}
      <TextInput
        style={[styles.input, styles.descriptionInput, descriptionTooLong && styles.inputError]}
        value={description}
        onChangeText={setDescription}
        placeholder={t('territories.description')}
        accessibilityLabel={t('territories.description')}
        placeholderTextColor={colors.textDisabled}
        multiline
        editable={!busy}
        autoFocus={Boolean(territory)}
        maxLength={TERRITORY_DESCRIPTION_MAX_LENGTH + 20}
      />
      <ThemedText style={[styles.counter, descriptionTooLong && styles.errorText]}>
        {description.length}/{TERRITORY_DESCRIPTION_MAX_LENGTH}
      </ThemedText>
      <View style={styles.formActions}>
        {onCancel ? (
          <TouchableOpacity
            style={[styles.secondaryButton, styles.formButton]}
            disabled={busy}
            onPress={onCancel}
            accessibilityRole="button"
          >
            <ThemedText style={styles.secondaryButtonText}>{t('common.cancel')}</ThemedText>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          style={[styles.primaryButton, styles.formButton, !canSave && styles.disabledButton]}
          disabled={!canSave}
          onPress={() => void save()}
          accessibilityRole="button"
        >
          <Ionicons name="save-outline" size={18} color={colors.onPrimary} />
          <ThemedText style={styles.primaryButtonText}>
            {t(territory ? 'forms.saveChanges' : 'territoriesManagement.saveTerritory')}
          </ThemedText>
        </TouchableOpacity>
      </View>
    </View>
  );
}
