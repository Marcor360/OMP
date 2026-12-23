import {
  getPushNotificationPermissionStatus,
  requestPushNotificationPermission,
} from '@/src/services/notifications/push-notifications.service';

const mockGetPermissions = jest.fn();
const mockRequestPermissions = jest.fn();

jest.mock('@/src/utils/runtime', () => ({
  canUseRemotePushNotifications: true,
  isExpoGo: false,
  isPhysicalDevice: true,
}));

jest.mock('@/src/services/repositories/firestore/firestore-push-token-repository', () => ({
  firestorePushTokenRepository: { savePushToken: jest.fn() },
}));

jest.mock('@/src/services/notifications/expo-notifications-module', () => ({
  loadExpoNotifications: async () => ({
    getPermissionsAsync: () => mockGetPermissions(),
    requestPermissionsAsync: () => mockRequestPermissions(),
    setNotificationChannelAsync: jest.fn(),
    AndroidImportance: { HIGH: 6 },
    AndroidNotificationVisibility: { PUBLIC: 1 },
  }),
}));

describe('push permission status', () => {
  it.each([
    ['never asked on Android 13+', { status: 'denied', granted: false, canAskAgain: true }, 'undetermined'],
    ['blocked by the user', { status: 'denied', granted: false, canAskAgain: false }, 'denied'],
    ['granted but disabled by the system', { status: 'denied', granted: true, canAskAgain: true }, 'denied'],
    ['never asked on iOS', { status: 'undetermined', granted: false, canAskAgain: true }, 'undetermined'],
    ['granted', { status: 'granted', granted: true, canAskAgain: true }, 'granted'],
  ])('maps %s', async (_case, permission, expected) => {
    mockGetPermissions.mockResolvedValue(permission);
    mockRequestPermissions.mockResolvedValue(permission);

    await expect(getPushNotificationPermissionStatus()).resolves.toBe(expected);
    await expect(requestPushNotificationPermission()).resolves.toBe(expected);
  });
});
