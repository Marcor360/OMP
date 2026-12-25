import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { ErrorScreen } from '@/src/components/common/ErrorScreen';
import { getPrivilegeLabels, getUserFunctionsLabel } from '@/src/utils/users/user-labels';
import { LoadingState } from '@/src/components/common/LoadingState';
import { StatusBadge, useStatusColors } from '@/src/components/common/StatusBadge';
import { useContentColumn } from '@/src/components/layout/content-width';
import { PageHeader } from '@/src/components/layout/PageHeader';
import { ScreenContainer } from '@/src/components/layout/ScreenContainer';
import { ThemedText } from '@/src/components/themed-text';
import { useToast } from '@/src/context/toast-context';
import { useUser } from '@/src/context/user-context';
import { getCongregationDisplayName } from '@/src/services/congregations/congregations-service';
import {
  deleteUserByAdmin,
  disableUserByAdmin,
  updateUserByAdmin,
} from '@/src/services/users/admin-users-service';
import { subscribeToUser } from '@/src/services/users/users-service';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import {
  AppUser,
  UserStatus,
  UserGender,
} from '@/src/types/user';
import { formatDate } from '@/src/utils/dates/dates';
import { formatFirestoreError } from '@/src/utils/errors/errors';
import { isSystemPrincipalUser } from '@/src/utils/users/user-protection';
import { useI18n } from '@/src/i18n/index';
import { canViewUsers, hasPermission } from '@/src/utils/permissions/permissions';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';

const interpolate = (template: string, values: Record<string, string>): string =>
  Object.entries(values).reduce(
    (message, [key, value]) => message.replace(new RegExp(`\\{${key}\\}`, 'g'), value),
    template
  );

export function UserDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { appUser, congregationId, isAdmin, loadingProfile, profileError, uid: currentUid } = useUser();
  const colors = useAppColors();
  const column = useContentColumn('detail');
  const { roleColor, userStatusColor } = useStatusColors();
  const styles = createStyles(colors);
  const { t } = useI18n();
  const { showToast } = useToast();

  const [user, setUser] = useState<AppUser | null>(null);
  const [congregationName, setCongregationName] = useState<string>('--');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toggling, setToggling] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const togglingRef = useRef(false);
  const deletingRef = useRef(false);

  useEffect(() => {
    if (loadingProfile) return;

    if (!id || !congregationId) {
      setUser(null);
      setCongregationName('--');
      setError(profileError ?? t('users.error.noCongregation'));
      setLoading(false);
      return;
    }

    if (!canViewUsers(appUser) && id !== currentUid) {
      setUser(null);
      setCongregationName('--');
      setError(t('users.error.noViewPermission'));
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const unsubscribe = subscribeToUser(
      id,
      (loadedUser) => {
        if (!loadedUser) {
          setUser(null);
          setError(t('users.error.notFound'));
          setLoading(false);
          return;
        }

        if (loadedUser.congregationId !== congregationId) {
          setUser(null);
          setError(t('users.error.noViewPermission'));
          setLoading(false);
          return;
        }

        setUser(loadedUser);
        setError(null);
        setLoading(false);
      },
      (requestError) => {
        setUser(null);
        setError(formatFirestoreError(requestError));
        setLoading(false);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [appUser, congregationId, currentUid, id, loadingProfile, profileError, t]);

  useEffect(() => {
    if (!user?.congregationId) {
      setCongregationName('--');
      return;
    }

    let cancelled = false;

    getCongregationDisplayName(user.congregationId, { forceServer: true })
      .then((resolvedName) => {
        if (cancelled) return;
        setCongregationName(resolvedName);
      })
      .catch(() => {
        if (cancelled) return;
        setCongregationName(user.congregationId);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.congregationId]);

  const handleToggleStatus = async () => {
    if (togglingRef.current) return;
    if (!user) return;

    if (!hasPermission(appUser, 'usuarios', 'edit') && !hasPermission(appUser, 'usuarios', 'manage')) {
      showAlert(t('users.error.insufficientPermissions'), t('users.error.adminOnlyStatus'));
      return;
    }

    if (user.role === 'admin' && !isAdmin) {
      showAlert(t('users.error.actionNotAllowed'), t('users.error.cannotManageAdmin'));
      return;
    }

    const newStatus: UserStatus = user.status === 'active' ? 'inactive' : 'active';
    const action =
      newStatus === 'inactive'
        ? t('users.status.action.deactivate')
        : t('users.status.action.activate');
    const confirmMessage = interpolate(t('users.status.confirmMessage'), {
      action,
      name: user.displayName,
    });

    const confirmed = await confirmAlert({
      title: t('users.status.confirmTitle'),
      message: confirmMessage,
      confirmLabel: t('common.confirm'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });

    if (!confirmed) return;

    try {
      togglingRef.current = true;
      setToggling(true);

      if (newStatus === 'inactive') {
        await disableUserByAdmin({ uid: user.uid });
      } else {
        await updateUserByAdmin({
          uid: user.uid,
          data: { isActive: true, status: 'active' },
        });
      }

      setUser((current) =>
        current
          ? {
              ...current,
              status: newStatus,
              isActive: newStatus === 'active',
            }
          : null
      );
      showToast(t('users.toast.updated'));
    } catch (requestError) {
      showAlert(t('common.error'), formatFirestoreError(requestError));
    } finally {
      togglingRef.current = false;
      setToggling(false);
    }
  };

  const handleDeleteUser = async () => {
    if (deletingRef.current) return;
    if (!user) return;

    if (!hasPermission(appUser, 'usuarios', 'delete') && !hasPermission(appUser, 'usuarios', 'manage')) {
      showAlert(t('users.error.insufficientPermissions'), t('users.error.adminOnlyDelete'));
      return;
    }

    if (user.uid === currentUid) {
      showAlert(t('users.error.actionNotAllowed'), t('users.error.cannotDeleteSelf'));
      return;
    }

    if (user.role === 'admin' && !isAdmin) {
      showAlert(t('users.error.actionNotAllowed'), t('users.error.cannotDeleteAdmin'));
      return;
    }

    if (isSystemPrincipalUser(user)) {
      showAlert(
        t('users.error.actionNotAllowed'),
        t('users.error.cannotDeleteSystemUser')
      );
      return;
    }

    const confirmed = await confirmAlert({
      title: t('users.delete.confirmTitle'),
      message: interpolate(t('users.delete.confirmMessage'), { name: user.displayName }),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });

    if (!confirmed) return;

    try {
      deletingRef.current = true;
      setDeleting(true);
      await deleteUserByAdmin({ uid: user.uid });
      showToast(t('users.toast.deleted'));
      router.replace('/(protected)/(tabs)/users');
    } catch (requestError) {
      showAlert(t('common.error'), formatFirestoreError(requestError));
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  if (loading || loadingProfile) return <LoadingState />;
  if (!canViewUsers(appUser) && id !== currentUid) {
    return <ErrorScreen denied title={t('users.detail.title')} message={t('users.error.noViewPermission')} />;
  }
  if (error || !user) return <ErrorScreen title={t('users.detail.title')} message={error ?? t('users.error.notFound')} />;

  const initials = user.displayName
    .split(' ')
    .map((segment) => segment[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const isProtectedSystemUser = isSystemPrincipalUser(user);
  const canEditThisUser =
    (isAdmin || user.role !== 'admin') &&
    (hasPermission(appUser, 'usuarios', 'edit') || hasPermission(appUser, 'usuarios', 'manage'));
  const canDeleteThisUser =
    hasPermission(appUser, 'usuarios', 'delete') || hasPermission(appUser, 'usuarios', 'manage');
  const canManageThisUser = canEditThisUser || canDeleteThisUser;

  const privilegesLabel = getPrivilegeLabels(user.privileges, t).join(', ');
  const createdByLabel = user.createdByName ?? user.createdByEmail ?? user.createdBy ?? '--';
  const updatedByLabel = user.updatedBy === user.uid ? user.displayName : user.updatedByName ?? user.updatedByEmail ?? user.updatedBy ?? createdByLabel;
  const genderLabels: Record<UserGender, string> = {

    masculino: t('users.gender.male'),
    femenino: t('users.gender.female'),
  };

  return (
    <ScreenContainer scrollable={false} padded={false} width="detail">
      <PageHeader
        title={t('users.detail.title')}
        showBack
        actions={
          canEditThisUser ? (
            <TouchableOpacity
              style={styles.editBtn}
              onPress={() => router.push({ pathname: '/(protected)/users/edit/[id]', params: { id: user.uid } })}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={t('common.edit')}
            >
              <Ionicons name="pencil-outline" size={18} color={colors.primary} />
            </TouchableOpacity>
          ) : null
        }
      />

      <ScrollView contentContainerStyle={[styles.content, column]} showsVerticalScrollIndicator={false}>
        <View style={styles.avatarSection}>
          <View style={[styles.avatar, { backgroundColor: roleColor[user.role] + '22' }]}>
            <ThemedText style={[styles.initials, { color: roleColor[user.role] }]}>{initials}</ThemedText>
          </View>
          <ThemedText style={styles.name}>{user.displayName}</ThemedText>
          <ThemedText style={styles.email}>{user.email}</ThemedText>
          <View style={styles.badges}>
            <StatusBadge label={t(`role.${user.role}`)} color={roleColor[user.role]} />
            <StatusBadge label={t(`userStatus.${user.status}`)} color={userStatusColor[user.status]} />
          </View>
        </View>

        <View style={styles.card}>
          <InfoRow icon="call-outline" label={t('users.field.phone')} value={user.phone ?? '--'} />
          <InfoRow icon="person-outline" label={t('users.field.gender')} value={user.gender ? genderLabels[user.gender] : '--'} />
          <InfoRow icon="business-outline" label={t('users.field.department')} value={getUserFunctionsLabel(user, t)} />
          <InfoRow icon="ribbon-outline" label={t('users.field.privileges')} value={privilegesLabel || '--'} />
          <InfoRow icon="home-outline" label={t('users.field.congregation')} value={congregationName} />
          <InfoRow icon="person-add-outline" label={t('users.field.createdBy')} value={createdByLabel} />
          <InfoRow icon="person-outline" label={t('users.field.updatedBy')} value={updatedByLabel} />
          <InfoRow icon="calendar-outline" label={t('users.field.created')} value={formatDate(user.createdAt)} />
          <InfoRow icon="time-outline" label={t('users.field.updated')} value={formatDate(user.updatedAt)} />
        </View>

        {canManageThisUser ? (
          <>
            {canEditThisUser ? (
              <TouchableOpacity
                style={[
                  styles.toggleBtn,
                  {
                    backgroundColor: user.status === 'active' ? colors.error + '22' : colors.success + '22',
                  },
                ]}
                onPress={handleToggleStatus}
                disabled={toggling}
                activeOpacity={0.8}
                accessibilityRole="button"
              >
                <Ionicons
                  name={user.status === 'active' ? 'ban-outline' : 'checkmark-circle-outline'}
                  size={18}
                  color={user.status === 'active' ? colors.error : colors.success}
                />
                <ThemedText
                  style={{
                    color: user.status === 'active' ? colors.error : colors.success,
                    fontWeight: '600',
                  }}
                >
                  {toggling
                    ? t('users.status.updating')
                    : user.status === 'active'
                      ? t('users.status.deactivate')
                      : t('users.status.activate')}
                </ThemedText>
              </TouchableOpacity>
            ) : null}

            {isProtectedSystemUser ? (
              <View style={styles.protectedNotice}>
                <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
                <ThemedText style={styles.protectedNoticeText}>
                  {t('users.detail.systemProtected')}
                </ThemedText>
              </View>
            ) : canDeleteThisUser && (isAdmin || user.role !== 'admin') ? (
              <TouchableOpacity
                style={[styles.deleteBtn, deleting && styles.deleteBtnDisabled]}
                onPress={handleDeleteUser}
                disabled={deleting}
                activeOpacity={0.8}
                accessibilityRole="button"
              >
                <Ionicons name="trash-outline" size={18} color={colors.error} />
                <ThemedText style={styles.deleteBtnText}>
                  {deleting ? t('users.delete.deleting') : t('users.delete.action')}
                </ThemedText>
              </TouchableOpacity>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </ScreenContainer>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  const colors = useAppColors();
  const styles = createStyles(colors);

  return (
    <View style={styles.infoRow}>
      <Ionicons name={icon} size={16} color={colors.textMuted} />
      <ThemedText style={styles.infoLabel}>{label}</ThemedText>
      <ThemedText style={styles.infoValue}>{value}</ThemedText>
    </View>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    content: {
      padding: 16,
      gap: 16,
    },
    avatarSection: {
      alignItems: 'center',
      gap: 8,
      paddingVertical: 16,
    },
    avatar: {
      width: 80,
      height: 80,
      borderRadius: 40,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 4,
    },
    initials: {
      fontSize: 28,
      fontWeight: '800',
    },
    name: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.textPrimary,
      textAlign: 'center',
    },
    email: {
      textAlign: 'center',
      fontSize: 14,
      color: colors.textMuted,
    },
    badges: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 4,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    infoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    infoLabel: {
      fontSize: 13,
      color: colors.textMuted,
      width: 110,
    },
    infoValue: {
      flex: 1,
      minWidth: 0,
      fontSize: 14,
      color: colors.textPrimary,
      fontWeight: '500',
    },
    editBtn: {
      padding: 8,
      backgroundColor: colors.primary + '22',
      borderRadius: 8,
    },
    toggleBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    deleteBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.error + '66',
      backgroundColor: colors.error + '15',
    },
    deleteBtnDisabled: {
      opacity: 0.6,
    },
    deleteBtnText: {
      color: colors.error,
      fontWeight: '600',
    },
    protectedNotice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.primary + '55',
      backgroundColor: colors.primary + '12',
    },
    protectedNoticeText: {
      flex: 1,
      color: colors.primary,
      fontWeight: '600',
    },
  });
