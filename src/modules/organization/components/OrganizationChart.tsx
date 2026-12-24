import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { useTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { useI18n } from '@/src/i18n/index';
import { LoadingState } from '@/src/components/common/LoadingState';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { useToast } from '@/src/context/toast-context';
import { useUser } from '@/src/context/user-context';
import { DepartmentEditorModal } from '@/src/modules/organization/components/DepartmentEditorModal';
import { OrganizationTreeDesktop } from '@/src/modules/organization/components/OrganizationTreeDesktop';
import { OrganizationTreeMobile } from '@/src/modules/organization/components/OrganizationTreeMobile';
import { useOrganizationChart } from '@/src/modules/organization/hooks/useOrganizationChart';
import { useResponsiveOrganizationLayout } from '@/src/modules/organization/hooks/useResponsiveOrganizationLayout';
import {
  createDepartment,
  regenerateOrgChart,
  seedDefaultDepartments,
  updateDepartment,
} from '@/src/modules/organization/services/organizationService';
import { type Department } from '@/src/modules/organization/types/organization.types';
import {
  canManageOrganizationChart,
  canViewOrganizationChart,
} from '@/src/modules/organization/utils/organizationPermissions';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { formatFirestoreError, isPermissionDeniedError } from '@/src/utils/errors/errors';
import { showAlert } from '@/src/utils/ui/alerts';
import { getErrorText } from '@/src/utils/errors/error-text';

const noop = (): void => undefined;

export function OrganizationChart() {
  const colors = useAppColors();
  const chartTarget = useTourTarget('organization.chart');
  const actionsTarget = useTourTarget('organization.actions');
  const styles = createStyles(colors);
  const { t } = useI18n();
  const { showToast } = useToast();
  const { appUser, congregationId, loadingProfile } = useUser();
  const layout = useResponsiveOrganizationLayout();
  const canView = canViewOrganizationChart(appUser);
  const canManage = canManageOrganizationChart(appUser);
  const orgChart = useOrganizationChart(canView ? congregationId : null);
  const [saving, setSaving] = useState(false);
  const [departmentModalOpen, setDepartmentModalOpen] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState<Department | null>(null);

  const handleRegenerate = useCallback(async () => {
    if (!canManage) {
      showAlert(t('common.error'), getErrorText('PER-014'));
      return;
    }

    try {
      setSaving(true);
      const result = await regenerateOrgChart();
      await orgChart.refresh();
      showToast(result.warnings[0] ?? t('organizationChart.generated'));
    } catch (requestError) {
      showAlert(
        t('common.error'),
        isPermissionDeniedError(requestError)
          ? getErrorText('PER-014')
          : formatFirestoreError(requestError)
      );
    } finally {
      setSaving(false);
    }
  }, [canManage, orgChart, showToast, t]);

  const saveDepartment = async (
    department: Omit<Department, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => {
    try {
      setSaving(true);
      if (department.id) {
        await updateDepartment(department.congregationId, department.id, department);
        showToast(t('organizationChart.departmentUpdated'));
      } else {
        await createDepartment(department);
        showToast(t('organizationChart.departmentCreated'));
      }
      setDepartmentModalOpen(false);
      setEditingDepartment(null);
      await orgChart.refresh();
    } catch (requestError) {
      showAlert(
        t('common.error'),
        isPermissionDeniedError(requestError)
          ? getErrorText('PER-014')
          : formatFirestoreError(requestError)
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSeedDefaultDepartments = async () => {
    if (!congregationId) {
      showAlert(t('common.error'), getErrorText('SES-004'));
      return;
    }
    if (!canManage) {
      showAlert(t('common.error'), getErrorText('PER-014'));
      return;
    }

    try {
      setSaving(true);
      await seedDefaultDepartments(congregationId);
      showToast(t('organizationChart.baseDepartmentsCreated'));
      await orgChart.refresh();
    } catch (requestError) {
      showAlert(
        t('common.error'),
        isPermissionDeniedError(requestError)
          ? getErrorText('PER-014')
          : getErrorText('ORG-002')
      );
    } finally {
      setSaving(false);
    }
  };

  if (loadingProfile || orgChart.loading) {
    return <LoadingState message={t('organizationChart.loading')} />;
  }

  if (!canView) {
    return <ErrorScreen denied title={t('organizationChart.title')} message={getErrorText('PER-016')} />;
  }

  if (orgChart.error) {
    return <ErrorScreen title={t('organizationChart.title')} message={orgChart.error} onRetry={orgChart.refresh} />;
  }

  const hasDepartments = orgChart.departments.some((department) => department.isActive);
  const hasAssignments = orgChart.assignments.some((assignment) => assignment.isActive);

  return (
    <ScreenContainer scrollable={layout.isMobile} padded={false}>
      <PageHeader
        title={t('organizationChart.title')}
        showBack
        actions={
          canManage ? (
            <View {...actionsTarget} style={styles.headerActions}>
              <TouchableOpacity
                style={styles.headerButton}
                onPress={() => {
                  setEditingDepartment(null);
                  setDepartmentModalOpen(true);
                }}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={t('departmentEditor.newTitle')}
              >
                <Ionicons name="business-outline" size={18} color={colors.primary} />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryHeaderButton, saving && styles.disabledButton]}
                onPress={handleRegenerate}
                disabled={saving}
                activeOpacity={0.8}
                accessibilityRole="button"
              >
                <Ionicons name="sync-outline" size={18} color={colors.onPrimary} />
                <ThemedText style={styles.primaryHeaderButtonText}>
                  {t(saving ? 'organizationChart.generating' : 'organizationChart.generate')}
                </ThemedText>
              </TouchableOpacity>
            </View>
          ) : null
        }
      />

      <View {...chartTarget} style={styles.content}>
        {orgChart.tree.warnings.map((warning) => (
          <View key={warning} style={styles.warningBanner}>
            <Ionicons name="warning-outline" size={16} color={colors.warning} />
            <ThemedText style={styles.warningText}>{t(`organizationChart.warning.${warning}`)}</ThemedText>
          </View>
        ))}

        {!hasDepartments ? (
          <View style={styles.emptyState}>
            <Ionicons name="git-network-outline" size={34} color={colors.textMuted} />
            <ThemedText style={styles.emptyTitle}>
              {t('organizationChart.emptyDepartments')}
            </ThemedText>
            {canManage ? (
              <View style={styles.emptyActions}>
                <TouchableOpacity
                  style={[styles.emptyButton, saving && styles.disabledButton]}
                  onPress={handleRegenerate}
                  disabled={saving}
                  accessibilityRole="button"
                >
                  <ThemedText style={styles.emptyButtonText}>{t('organizationChart.generate')}</ThemedText>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.secondaryButton, saving && styles.disabledButton]}
                  onPress={handleSeedDefaultDepartments}
                  disabled={saving}
                  accessibilityRole="button"
                >
                  <ThemedText style={styles.secondaryButtonText}>{t('organizationChart.createBaseDepartments')}</ThemedText>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        ) : !hasAssignments ? (
          <View style={styles.emptyState}>
            <Ionicons name="git-network-outline" size={34} color={colors.textMuted} />
            <ThemedText style={styles.emptyTitle}>
              {t('organizationChart.emptyAssignments')}
            </ThemedText>
            {canManage ? (
              <TouchableOpacity
                style={[styles.emptyButton, saving && styles.disabledButton]}
                onPress={handleRegenerate}
                disabled={saving}
                accessibilityRole="button"
              >
                <ThemedText style={styles.emptyButtonText}>{t('organizationChart.generate')}</ThemedText>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : layout.isMobile ? (
          <OrganizationTreeMobile roots={orgChart.tree.roots} canEdit={false} onEdit={noop} />
        ) : (
          <OrganizationTreeDesktop
            roots={orgChart.tree.roots}
            canEdit={false}
            compact={layout.mode === 'tablet'}
            onEdit={noop}
          />
        )}
      </View>

      <DepartmentEditorModal
        visible={departmentModalOpen}
        congregationId={congregationId ?? ''}
        department={editingDepartment}
        saving={saving}
        onClose={() => setDepartmentModalOpen(false)}
        onSave={saveDepartment}
      />
    </ScreenContainer>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    content: { flex: 1, padding: 16, gap: 12 },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    headerButton: {
      width: 40,
      height: 40,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryHeaderButton: {
      minHeight: 40,
      borderRadius: 12,
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
    },
    primaryHeaderButtonText: { color: colors.onPrimary, fontSize: 13, fontWeight: '900' },
    warningBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 1,
      borderColor: colors.warning + '55',
      backgroundColor: colors.warning + '18',
      borderRadius: 10,
      padding: 12,
    },
    warningText: { flex: 1, color: colors.warning, fontSize: 13, fontWeight: '700' },
    emptyState: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
      minHeight: 260,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      backgroundColor: colors.surface,
      padding: 24,
    },
    emptyTitle: { color: colors.textSecondary, textAlign: 'center', fontSize: 14, fontWeight: '700' },
    emptyActions: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center' },
    emptyButton: { borderRadius: 10, backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 10 },
    emptyButtonText: { color: colors.onPrimary, fontWeight: '900' },
    secondaryButton: {
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    secondaryButtonText: { color: colors.textPrimary, fontWeight: '800' },
    disabledButton: { opacity: 0.65 },
  });
