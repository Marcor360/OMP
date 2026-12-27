import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { ThemedText } from '@/src/components/themed-text';
import { StatusBadge, useStatusColors } from '@/src/components/common/StatusBadge';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';
import { useI18n } from '@/src/i18n/index';
import { AppUser } from '@/src/types/user';
import { getPrivilegeLabels } from '@/src/utils/users/user-labels';

interface UserCardProps {
  user: AppUser;
  onPress?: () => void;
}

export function UserCard({ user, onPress }: UserCardProps) {
  const router = useRouter();
  const colors = useAppColors();
  const { roleColor, userStatusColor } = useStatusColors();
  const styles = createStyles(colors);
  const { t } = useI18n();

  const initials = user.displayName
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handlePress = () => {
    if (onPress) {
      onPress();
    } else {
      router.push({ pathname: '/(protected)/users/[id]', params: { id: user.uid } });
    }
  };

  const congregationLabels = getPrivilegeLabels(user.privileges, t);

  return (
    <TouchableOpacity style={styles.card} onPress={handlePress} activeOpacity={0.8} accessibilityRole="button">
      <View style={[styles.avatar, { backgroundColor: roleColor[user.role] + '22' }]}>
        <ThemedText style={[styles.initials, { color: roleColor[user.role] }]}>{initials}</ThemedText>
      </View>

      <View style={styles.info}>
        <ThemedText style={styles.name} numberOfLines={1}>
          {user.displayName}
        </ThemedText>
        <ThemedText style={styles.email} numberOfLines={1}>
          {user.email}
        </ThemedText>
        <View style={styles.badges}>
          <StatusBadge label={t(`role.${user.role}`)} color={roleColor[user.role]} size="sm" />
          <StatusBadge label={t(`userStatus.${user.status}`)} color={userStatusColor[user.status]} size="sm" />
        </View>
        {congregationLabels.length > 0 ? (
          <ThemedText style={styles.congregationLabels} numberOfLines={1}>
            {congregationLabels.join(' · ')}
          </ThemedText>
        ) : null}
      </View>

      <Ionicons name="chevron-forward" size={18} color={colors.textDisabled} />
    </TouchableOpacity>
  );
}

const createStyles = (colors: AppColorSet) =>
  StyleSheet.create({
    card: {
      flexGrow: 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 14,
      gap: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    avatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      justifyContent: 'center',
      alignItems: 'center',
    },
    initials: {
      fontSize: 16,
      fontWeight: '700',
    },
    info: {
      flex: 1,
      gap: 3,
    },
    name: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    email: {
      fontSize: 13,
      color: colors.textMuted,
    },
    badges: {
      flexDirection: 'row',
      gap: 6,
      marginTop: 4,
    },
    congregationLabels: {
      marginTop: 3,
      fontSize: 11,
      color: colors.textMuted,
      fontWeight: '600',
    },
  });
