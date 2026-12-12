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

let pushStatus = { state: 'idle', detail: 'Not registered yet.' };
const pushStatusListeners = new Set();

function setPushStatus(state, detail) {
  pushStatus = { state, detail, at: Date.now() };
  for (const listener of pushStatusListeners) {
    try {
      listener(pushStatus);
    } catch {
      // Ignore individual listener failures.
    }
  }
}

export function getPushStatus() {
  return pushStatus;
}

export function subscribePushStatus(listener) {
  pushStatusListeners.add(listener);
  return () => pushStatusListeners.delete(listener);
}

async function registerPushToken(Notifications) {
  setPushStatus('working', 'Registering this device…');
  const existing = await Notifications.getPermissionsAsync().catch(() => null);
  let status = existing?.status;
  if (status !== 'granted') {
    const requested = await Notifications.requestPermissionsAsync().catch(() => null);
    status = requested?.status;
  }
  if (status !== 'granted') {
    setPushStatus('error', 'Notification permission is off. Allow notifications for Bill Settle in Android settings.');
    return false;
  }

  let token;
  try {
    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ||
      Constants?.easConfig?.projectId;
    const tokenRes = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    token = tokenRes?.data;
  } catch (err) {
    setPushStatus('error', `Could not get a push token: ${err?.message || err}`);
    return false;
  }
  if (!token) {
    setPushStatus('error', 'Could not get a push token (empty response).');
    return false;
  }

  try {
    await notificationsApi.registerPushToken({ token, platform: Platform.OS });
  } catch (err) {
    setPushStatus('error', `Server did not save the push token: ${err?.message || err}`);
    return false;
  }
  setPushStatus('ok', 'This device is registered for push notifications.');
  return true;
}

export async function retryPushRegistration() {
  const Notifications = await ensureHandler();
  if (!Notifications) {
    setPushStatus('error', 'Push notifications are not available in this build.');
    return false;
  }
  return registerPushToken(Notifications);
}

export async function setupOrderNotifications(router) {
  const Notifications = await ensureHandler();
  if (!Notifications) {
    setPushStatus('error', 'Push notifications are not available in this build.');
    return () => {};
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('orders', {
      name: 'New Orders',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
    }).catch(() => {});
  }

  await registerPushToken(Notifications);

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
    },
    trigger: Platform.OS === 'android' ? { channelId: 'orders' } : null,
  }).catch(() => {});
}
