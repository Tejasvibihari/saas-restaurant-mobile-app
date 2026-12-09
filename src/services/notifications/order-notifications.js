import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { notificationsApi } from '../api';

const orderUpdateListeners = new Set();

export function subscribeOrderUpdates(listener) {
  orderUpdateListeners.add(listener);
  return () => orderUpdateListeners.delete(listener);
}

export function notifyOrderUpdates() {
  for (const listener of orderUpdateListeners) {
    try {
      listener();
    } catch {
      // Ignore individual listener failures.
    }
  }
}

let notificationsModulePromise;
async function getNotificationsModule() {
  if (Platform.OS === 'web') return null;
  if (!notificationsModulePromise) {
    notificationsModulePromise = (async () => {
      try {
        const { requireOptionalNativeModule } = await import('expo-modules-core');
        if (!requireOptionalNativeModule('ExpoPushTokenManager')) {
          return null;
        }
        const mod = await import('expo-notifications');
        return typeof mod?.setNotificationHandler === 'function' ? mod : null;
      } catch {
        return null;
      }
    })();
  }
  return notificationsModulePromise;
}

let handlerConfigured = false;
let foregroundSoundEnabled = true;

export function setNotificationSoundEnabled(enabled) {
  foregroundSoundEnabled = enabled !== false;
}

async function ensureHandler() {
  const Notifications = await getNotificationsModule();
  if (!Notifications || handlerConfigured) return Notifications;
  handlerConfigured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: foregroundSoundEnabled,
      shouldSetBadge: true,
    }),
  });
  return Notifications;
}

export async function setupOrderNotifications(router) {
  const Notifications = await ensureHandler();
  if (!Notifications) return () => {};

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('orders', {
      name: 'New Orders',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
    }).catch(() => {});
  }

  const existing = await Notifications.getPermissionsAsync().catch(() => null);
  let status = existing?.status;
  if (status !== 'granted') {
    const requested = await Notifications.requestPermissionsAsync().catch(() => null);
    status = requested?.status;
  }

  if (status === 'granted') {
    try {
      const projectId =
        Constants?.expoConfig?.extra?.eas?.projectId ||
        Constants?.easConfig?.projectId;
      const tokenRes = await Notifications.getExpoPushTokenAsync(
        projectId ? { projectId } : undefined,
      );
      if (tokenRes?.data) {
        await notificationsApi
          .registerPushToken({ token: tokenRes.data, platform: Platform.OS })
          .catch(() => {});
      }
    } catch {
      // Remote push token requires FCM config; local foreground/background polling fallback still runs.
    }
  }

  const receivedSub = Notifications.addNotificationReceivedListener(() => {
    notifyOrderUpdates();
  });

  const responseSub = Notifications.addNotificationResponseReceivedListener(() => {
    notifyOrderUpdates();
    router?.navigate?.('/orders');
  });

  return () => {
    receivedSub?.remove?.();
    responseSub?.remove?.();
  };
}

function extractAmountLabel(message = '') {
  const match = String(message).match(/₹[\d,.]+/);
  return match ? match[0] : '';
}

export async function showLocalOrderNotification(notification, { soundEnabled = true } = {}) {
  const Notifications = await ensureHandler();
  if (!Notifications) return;

  const isCreated = notification?.eventType === 'order_created';
  const amount = extractAmountLabel(notification?.message);
  const title = isCreated
    ? `New Order Received ${amount}`.trim()
    : notification?.title || 'Order Update';

  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body: notification?.message || 'Tap to view order details.',
      sound: soundEnabled !== false,
      data: { orderId: notification?.orderId || null, type: notification?.eventType || 'order_created' },
      ...(Platform.OS === 'android' ? { channelId: 'orders' } : {}),
    },
    trigger: null,
  }).catch(() => {});
}
