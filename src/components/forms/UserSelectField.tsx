import { useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { ThemedText } from '@/src/components/themed-text';
import { useI18n } from '@/src/i18n/index';
import { UserPickerModal } from '@/src/modules/assignments/components/UserPickerModal';
import type { ActiveCongregationUser } from '@/src/services/users/active-users-service';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

type UserSelectFieldProps = {
  title: string;
  users: ActiveCongregationUser[];
  selectedUserId?: string;
  /** Nombre guardado, por si la persona ya no está en la lista. */
  selectedName?: string;
  placeholder: string;
  emptyLabel?: string;
  noSearchResultsLabel?: string;
  blockedUserIds?: ReadonlySet<string>;
  disabled?: boolean;
  hasError?: boolean;
  describeUser?: (user: ActiveCongregationUser) => string;
  onSelect: (user: ActiveCongregationUser) => void;
  /** Permite dejar el campo sin nadie; `clearLabel` nombra esa opción. */
  onClear?: () => void;
  clearLabel?: string;
};

/** Botón que abre el buscador de personas; la lista se dibuja por partes aunque haya cientos. */
export function UserSelectField({
  title,
  users,
  selectedUserId,
  selectedName,
  placeholder,
  emptyLabel,
  noSearchResultsLabel,
  blockedUserIds,
  disabled,
  hasError,
  describeUser,
  onSelect,
  onClear,
  clearLabel,
}: UserSelectFieldProps) {
  const colors = useAppColors();
  const styles = createStyles(colors);
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  const currentName = users.find((user) => user.uid === selectedUserId)?.displayName || selectedName;
  const disabledReasons = useMemo(
    () => Object.fromEntries([...(blockedUserIds ?? [])].map((uid) => [uid, t('assignments.outgoingTalkBlocked')])),
    [blockedUserIds, t]
  );

  return (
    <>
      <TouchableOpacity
        style={[styles.trigger, hasError && styles.triggerError]}
        onPress={() => setOpen(true)}
        disabled={disabled}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`${title}: ${currentName || placeholder}`}
        {...accessibilityStateProps({ disabled: Boolean(disabled), expanded: open })}
      >
        <ThemedText style={currentName ? styles.value : styles.placeholder} numberOfLines={1}>
          {currentName || placeholder}
        </ThemedText>
        <Ionicons name="chevron-down-outline" size={16} color={colors.textMuted} />
      </TouchableOpacity>

      {open ? (
        <UserPickerModal
          visible
          title={title}
          users={users}
          selectedUserId={selectedUserId}
          disabledReasons={disabledReasons}
          allowClear={Boolean(onClear)}
          clearLabel={clearLabel}
          searchPlaceholder={t('meetings.participantSelector.searchUser')}
          closeLabel={t('common.close')}
          availableLabel={t('hospitality.userAvailable')}
          selectedLabel={t('hospitality.userSelected')}
          emptyLabel={emptyLabel ?? t('meetings.participantSelector.emptyActiveUsers')}
          noSearchResultsLabel={noSearchResultsLabel ?? t('meetings.participantSelector.noSearchResults')}
          describeUser={describeUser}
          onClose={() => setOpen(false)}
          onSelect={(user) => {
            setOpen(false);
            if (user) onSelect(user);
            else onClear?.();
          }}
        />
      ) : null}
    </>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    trigger: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      backgroundColor: colors.surface,
    },
    triggerError: { borderColor: colors.error },
    value: { flex: 1, color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
    placeholder: { flex: 1, color: colors.textDisabled, fontSize: 14 },
  });
