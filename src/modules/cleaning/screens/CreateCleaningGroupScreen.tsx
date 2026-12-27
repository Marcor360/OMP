import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { type AppTranslationKey, useI18n } from '@/src/i18n/index';

import { useAppColors } from '@/src/styles';
import { useCleaningPermission } from '@/src/modules/cleaning/hooks/use-cleaning-permission';
import { CleaningGroupForm, CleaningGroupFormValues, validateCleaningGroupForm } from '@/src/modules/cleaning/components/CleaningGroupForm';
import { AddMembersToCleaningGroupModal } from '@/src/modules/cleaning/screens/AddMembersToCleaningGroupModal';
import { createCleaningGroup } from '@/src/modules/cleaning/services/cleaning-service';
import { useCleaningCache } from '@/src/modules/cleaning/context/CleaningCacheContext';

import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { LoadingState } from '@/src/components/common/LoadingState';
import { useContentColumn } from '@/src/components/layout/content-width';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { formatFirestoreError } from '@/src/utils/errors/errors';

const DEFAULT_FORM: CleaningGroupFormValues = {
  name: '',
  description: '',
  groupType: 'standard',
  isActive: true,
};

/** Pantalla para crear un nuevo grupo de limpieza. */
export function CreateCleaningGroupScreen() {
  const colors = useAppColors();
  const column = useContentColumn('form');
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { canManage, congregationId, loading: permLoading } = useCleaningPermission();
  const { refreshAll } = useCleaningCache();
  const { t } = useI18n();

  const [formValues, setFormValues] = useState<CleaningGroupFormValues>(DEFAULT_FORM);
  const [formErrors, setFormErrors] = useState<
    Partial<Record<keyof CleaningGroupFormValues, AppTranslationKey>>
  >({});
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [showMemberModal, setShowMemberModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const handleMembersConfirm = (ids: string[]) => {
    setSelectedMemberIds(ids);
    setShowMemberModal(false);
  };

  const handleSubmit = async () => {
    const errors = validateCleaningGroupForm(formValues);
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setFormErrors({});
    setGlobalError(null);
    setSubmitting(true);

    try {
      const groupId = await createCleaningGroup(
        congregationId,
        {
          name: formValues.name,
          description: formValues.description,
          groupType: formValues.groupType,
          isActive: formValues.isActive,
        },
        selectedMemberIds
      );

      await refreshAll(congregationId).catch(() => undefined);
      router.replace(`/(protected)/cleaning/${groupId}`);
    } catch (err) {
      setGlobalError(formatFirestoreError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const styles = StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.backgroundDark,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 12,
      gap: 12,
    },
    backBtn: {
      padding: 4,
    },
    headerTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingBottom: 12,
    },
    keyboardContainer: {
      flex: 1,
    },
    formContainer: {
      padding: 20,
      gap: 24,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginBottom: 2,
    },
    membersBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    membersBtnLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    membersBtnText: {
      fontSize: 15,
      color: colors.textPrimary,
      fontWeight: '500',
    },
    membersBtnCount: {
      fontSize: 13,
      color: colors.textMuted,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.errorLight,
      borderRadius: 12,
      padding: 14,
      borderWidth: 1,
      borderColor: `${colors.error}30`,
    },
    errorText: {
      flex: 1,
      fontSize: 13,
      color: colors.error,
      lineHeight: 18,
    },
    footer: {
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: Math.max(insets.bottom, 12),
      backgroundColor: colors.backgroundDark,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    submitBtn: {
      minHeight: 52,
      borderRadius: 14,
      backgroundColor: colors.primary,
      paddingVertical: 14,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 4,
    },
    submitBtnDisabled: {
      opacity: 0.6,
    },
    submitText: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.onPrimary,
    },
  });

  if (permLoading) return <LoadingState message={t('cleaning.verifyingPermissions')} />;
  if (!canManage) return <ErrorScreen denied title={t('cleaning.createTitle')} message={t('cleaning.noManagePermission')} />;

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
      <PageHeader width="form" title={t('cleaning.createTitle')} showBack />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, column]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      >
        <View style={styles.formContainer}>
          {/* Información del grupo */}
          <View>
            <Text style={styles.sectionTitle}>{t('cleaning.groupInfoSection')}</Text>
          </View>
          <CleaningGroupForm
            values={formValues}
            onChange={setFormValues}
            errors={formErrors}
            disabled={submitting}
          />

          {/* Integrantes iniciales */}
          <View>
            <Text style={styles.sectionTitle}>{t('cleaning.initialMembersSection')}</Text>
          </View>
          <TouchableOpacity
            style={styles.membersBtn}
            onPress={() => setShowMemberModal(true)}
            disabled={submitting}
            accessibilityRole="button"
            accessibilityLabel={t('cleaning.a11y.selectInitialMembers')}
          >
            <View style={styles.membersBtnLeft}>
              <Ionicons name="people-outline" size={20} color={colors.primary} />
              <View>
                <Text style={styles.membersBtnText}>{t('cleaning.selectMembersBtn')}</Text>
                <Text style={styles.membersBtnCount}>
                  {selectedMemberIds.length === 0
                    ? t('cleaning.noneSelected')
                    : t(selectedMemberIds.length === 1 ? 'cleaning.selectedCount' : 'cleaning.selectedCount_plural', { count: selectedMemberIds.length })}
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>

          {/* Error global */}
          {globalError && (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
              <Text style={styles.errorText}>{globalError}</Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Botón crear */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.submitBtn, column, submitting && styles.submitBtnDisabled]}
          onPress={handleSubmit}
          disabled={submitting}
          accessibilityRole="button"
          accessibilityLabel={t('cleaning.createTitle')}
        >
          {submitting ? (
            <ActivityIndicator color={colors.onPrimary} size="small" />
          ) : (
            <Text style={styles.submitText}>{t('cleaning.createGroupBtn')}</Text>
          )}
        </TouchableOpacity>
      </View>
      </KeyboardAvoidingView>

      {/* Modal de integrantes */}
      <AddMembersToCleaningGroupModal
        visible={showMemberModal}
        congregationId={congregationId}
        currentGroupId={null}
        preSelectedIds={selectedMemberIds}
        onConfirm={handleMembersConfirm}
        onClose={() => setShowMemberModal(false)}
      />
    </SafeAreaView>
  );
}
