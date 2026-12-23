import Ionicons from '@expo/vector-icons/Ionicons';
import { usePathname, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { accessibilityStateProps } from '@/src/lib/accessibility-state';
import { useReduceMotion } from '@/src/features/guided-tour/hooks/use-reduce-motion';
import { useTourTarget } from '@/src/features/guided-tour/hooks/use-tour-target';
import { useI18n } from '@/src/i18n/index';
import { type AppColors as AppColorSet, useAppColors } from '@/src/styles';

type TabName =
  | 'index'
  | 'meetings'
  | 'assignments'
  | 'preaching'
  | 'org-chart'
  | 'users'
  | 'cleaning'
  | 'profile'
  | 'settings';

interface MobileSideMenuProps {
  visibleTabs: TabName[];
}

const getTabIcon = (tab: TabName): keyof typeof Ionicons.glyphMap => {
  switch (tab) {
    case 'index':
      return 'home-outline';
    case 'meetings':
      return 'calendar-outline';
    case 'assignments':
      return 'checkmark-done-outline';
    case 'preaching':
      return 'document-text-outline';
    case 'org-chart':
      return 'git-network-outline';
    case 'users':
      return 'people-outline';
    case 'cleaning':
      return 'sparkles-outline';
    case 'profile':
      return 'person-outline';
    case 'settings':
      return 'settings-outline';
  }
};

const getTabHref = (tab: TabName) =>
  tab === 'index' ? '/(protected)/(tabs)/' : `/(protected)/(tabs)/${tab}`;

export function MobileSideMenu({ visibleTabs }: MobileSideMenuProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useI18n();
  const colors = useAppColors();
  const menuTarget = useTourTarget('nav.menu');
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [isOpen, setIsOpen] = useState(false);
  const drawerWidth = Math.min(360, Math.round(width * 0.88));
  const reduceMotion = useReduceMotion();
  const [slideX] = useState(() => new Animated.Value(-drawerWidth));
  const styles = useMemo(
    () => createStyles(colors, insets.top, insets.bottom, drawerWidth),
    [colors, drawerWidth, insets.bottom, insets.top]
  );

  useEffect(() => {
    if (!isOpen) {
      slideX.setValue(-drawerWidth);
      return;
    }

    Animated.timing(slideX, {
      toValue: 0,
      duration: reduceMotion ? 0 : 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [drawerWidth, isOpen, reduceMotion, slideX]);

  const openMenu = () => {
    slideX.setValue(-drawerWidth);
    setIsOpen(true);
  };

  const closeMenu = () => {
    Animated.timing(slideX, {
      toValue: -drawerWidth,
      duration: reduceMotion ? 0 : 180,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(() => setIsOpen(false));
  };

  const items = useMemo(
    () =>
      visibleTabs.map((tab) => ({
        tab,
        href: getTabHref(tab),
        icon: getTabIcon(tab),
        label:
          tab === 'org-chart'
              ? t('tabs.orgChart')
              : t(`tabs.${tab === 'index' ? 'home' : tab}`),
      })),
    [t, visibleTabs]
  );

  const handleNavigate = (href: string) => {
    closeMenu();
    router.push(href as never);
  };

  return (
    <>
      <View style={styles.topBar}>
        <TouchableOpacity
          {...menuTarget}
          accessibilityRole="button"
          accessibilityLabel={t('navigation.openMenu')}
          {...accessibilityStateProps({ expanded: isOpen })}
          activeOpacity={0.8}
          onPress={openMenu}
          style={styles.menuButton}
        >
          <Ionicons name="menu-outline" size={26} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.topBarText}>
          <Text style={styles.topBarTitle}>OMP</Text>
          <Text style={styles.topBarSubtitle}>{t('navigation.menu')}</Text>
        </View>
      </View>

      <Modal
        accessibilityLabel={t('navigation.menu')}
        animationType={reduceMotion ? 'none' : 'fade'}
        transparent
        visible={isOpen}
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={closeMenu}
      >
        <View style={styles.modalRoot}>
          <Pressable
            style={styles.backdrop}
            onPress={closeMenu}
            accessibilityRole="button"
            accessibilityLabel={t('navigation.closeMenu')}
          />
          <Animated.View
            style={[styles.drawer, { transform: [{ translateX: slideX }] }]}
            accessibilityViewIsModal
          >
            <View style={styles.drawerHeader}>
              <Text style={styles.drawerTitle} accessibilityRole="header">OMP</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('navigation.closeMenu')}
                activeOpacity={0.8}
                onPress={closeMenu}
                style={styles.closeButton}
              >
                <Ionicons name="close-outline" size={24} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={styles.menuList}
              showsVerticalScrollIndicator={false}
            >
              {items.map((item) => {
                const isActive =
                  item.tab === 'index'
                    ? pathname === '/' || pathname.endsWith('/(tabs)') || pathname.endsWith('/(tabs)/')
                    : pathname.includes(`/${item.tab}`);

                return (
                  <TouchableOpacity
                    key={item.tab}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    {...accessibilityStateProps({ selected: isActive })}
                    {...(isActive && { 'aria-current': 'page' })}
                    activeOpacity={0.78}
                    onPress={() => handleNavigate(item.href)}
                    style={[styles.menuItem, isActive && styles.menuItemActive]}
                  >
                    <Ionicons
                      name={item.icon}
                      size={22}
                      color={isActive ? colors.onPrimary : colors.textSecondary}
                    />
                    <Text style={[styles.menuItemText, isActive && styles.menuItemTextActive]}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>
    </>
  );
}

const createStyles = (
  colors: AppColorSet,
  topInset: number,
  bottomInset: number,
  drawerWidth: number
) => {
  return StyleSheet.create({
    menuButton: {
      width: 48,
      height: 48,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.16,
      shadowRadius: 12,
      elevation: 8,
    },
    topBar: {
      minHeight: 68,
      paddingTop: Math.max(topInset, 0),
      paddingHorizontal: 16,
      paddingBottom: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.backgroundDark,
    },
    topBarText: {
      flex: 1,
      minWidth: 0,
    },
    topBarTitle: {
      color: colors.textPrimary,
      fontSize: 16,
      fontWeight: '900',
    },
    topBarSubtitle: {
      color: colors.textMuted,
      fontSize: 12,
      fontWeight: '700',
      marginTop: 1,
    },
    modalRoot: {
      flex: 1,
      flexDirection: 'row',
    },
    backdrop: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colors.overlay,
    },
    drawer: {
      width: drawerWidth,
      paddingTop: Math.max(topInset + 18, 28),
      paddingBottom: Math.max(bottomInset, 12) + 16,
      paddingHorizontal: 12,
      backgroundColor: colors.surface,
      borderRightWidth: 1,
      borderRightColor: colors.border,
      shadowColor: '#000000',
      shadowOffset: { width: 8, height: 0 },
      shadowOpacity: 0.2,
      shadowRadius: 18,
      elevation: 12,
    },
    drawerHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 18,
      paddingHorizontal: 4,
    },
    drawerTitle: {
      color: colors.textPrimary,
      fontSize: 20,
      fontWeight: '900',
    },
    closeButton: {
      width: 44,
      height: 44,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceRaised,
    },
    menuList: {
      gap: 8,
      paddingBottom: 8,
    },
    menuItem: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 10,
      borderRadius: 12,
    },
    menuItemActive: {
      backgroundColor: colors.primary,
    },
    menuItemText: {
      flex: 1,
      color: colors.textSecondary,
      fontSize: 14,
      fontWeight: '800',
    },
    menuItemTextActive: {
      color: colors.onPrimary,
    },
  });
};
