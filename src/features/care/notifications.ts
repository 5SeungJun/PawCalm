import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import {
  AndroidImportance,
  SchedulableTriggerInputTypes,
  cancelScheduledNotificationAsync,
  getAllScheduledNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import type { LivingPetMedication } from '@/db/repositories/medsRepo';
import { isValidTimeHHMM } from './medSlots';

export const MED_NOTIFICATION_CHANNEL_ID = 'medication';
export const MED_NOTIFICATION_PREFIX = 'med:';

export type NotificationPermissionResult =
  | 'granted'
  | 'denied'
  | 'unsupported_expo_go';

export interface ReconcileResult {
  status: 'ok' | 'skipped_expo_go';
  scheduled: number;
  cancelled: number;
}

export interface NotificationContentFormatter {
  channelName: string;
  formatTitle: (petName: string) => string;
  formatBody: (medName: string, dosage: string) => string;
}

export interface ScheduledNotificationLike {
  identifier: string;
  content?: {
    data?: Record<string, unknown> | null;
  };
}

export interface NotificationsAdapter {
  isAndroidExpoGo: () => boolean;
  isAndroid: () => boolean;
  getPermissionsAsync: () => Promise<{ status: string }>;
  requestPermissionsAsync: () => Promise<{ status: string }>;
  ensureAndroidChannel: (channelName: string) => Promise<void>;
  getAllScheduledAsync: () => Promise<ScheduledNotificationLike[]>;
  scheduleDailyAsync: (params: {
    identifier: string;
    title: string;
    body: string;
    hour: number;
    minute: number;
    data: { petId: string; medicationId: string; time: string };
  }) => Promise<string>;
  cancelScheduledAsync: (identifier: string) => Promise<void>;
}

export function isAndroidExpoGo(): boolean {
  return (
    Platform.OS === 'android' &&
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient
  );
}

export function notificationIdForSlot(medicationId: string, hhmm: string): string {
  return `${MED_NOTIFICATION_PREFIX}${medicationId}:${hhmm.trim()}`;
}

function createDefaultAdapter(): NotificationsAdapter {
  return {
    isAndroidExpoGo,
    isAndroid: () => Platform.OS === 'android',
    getPermissionsAsync: () => getPermissionsAsync(),
    requestPermissionsAsync: () => requestPermissionsAsync(),
    ensureAndroidChannel: async (channelName: string) => {
      await setNotificationChannelAsync(MED_NOTIFICATION_CHANNEL_ID, {
        name: channelName,
        importance: AndroidImportance.HIGH,
      });
    },
    getAllScheduledAsync: async () => {
      const list = await getAllScheduledNotificationsAsync();
      return list as ScheduledNotificationLike[];
    },
    scheduleDailyAsync: async ({
      identifier,
      title,
      body,
      hour,
      minute,
      data,
    }) => {
      return scheduleNotificationAsync({
        identifier,
        content: {
          title,
          body,
          data,
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
          channelId: MED_NOTIFICATION_CHANNEL_ID,
        },
      });
    },
    cancelScheduledAsync: (identifier) =>
      cancelScheduledNotificationAsync(identifier),
  };
}

/**
 * Requests OS notification permission ONLY when the user actively enables
 * their first medication reminder. Never called on app boot, onboarding, or Home.
 */
export async function ensureNotificationPermission(
  adapterOverride?: Partial<NotificationsAdapter>,
): Promise<NotificationPermissionResult> {
  const adapter: NotificationsAdapter = {
    ...createDefaultAdapter(),
    ...adapterOverride,
  };

  if (adapter.isAndroidExpoGo()) {
    return 'unsupported_expo_go';
  }

  const current = await adapter.getPermissionsAsync();
  if (current.status === 'granted') {
    return 'granted';
  }

  const requested = await adapter.requestPermissionsAsync();
  return requested.status === 'granted' ? 'granted' : 'denied';
}

/**
 * Idempotently syncs OS scheduled daily medication reminders against all
 * living pets' active medications. Cancels stale `med:*` reminders and
 * schedules missing ones. Safely no-ops in Android Expo Go.
 */
export async function reconcileNotifications(
  items: LivingPetMedication[],
  formatter: NotificationContentFormatter,
  adapterOverride?: Partial<NotificationsAdapter>,
): Promise<ReconcileResult> {
  const adapter: NotificationsAdapter = {
    ...createDefaultAdapter(),
    ...adapterOverride,
  };

  if (adapter.isAndroidExpoGo()) {
    return { status: 'skipped_expo_go', scheduled: 0, cancelled: 0 };
  }

  if (adapter.isAndroid()) {
    await adapter.ensureAndroidChannel(formatter.channelName);
  }

  const expected = new Map<
    string,
    {
      petId: string;
      medicationId: string;
      time: string;
      hour: number;
      minute: number;
      title: string;
      body: string;
    }
  >();

  for (const { medication, petName } of items) {
    if (!medication.isActive || medication.deletedAt) continue;
    for (const rawTime of medication.scheduleTimes) {
      const time = rawTime.trim();
      if (!isValidTimeHHMM(time)) continue;
      const [hStr, mStr] = time.split(':');
      const hour = Number(hStr);
      const minute = Number(mStr);
      const id = notificationIdForSlot(medication.id, time);
      expected.set(id, {
        petId: medication.petId,
        medicationId: medication.id,
        time,
        hour,
        minute,
        title: formatter.formatTitle(petName),
        body: formatter.formatBody(medication.name, medication.dosage ?? '').trim(),
      });
    }
  }

  const existingList = await adapter.getAllScheduledAsync();
  const existingIds = new Set<string>();
  let cancelled = 0;

  for (const item of existingList) {
    const id = item.identifier;
    if (!id.startsWith(MED_NOTIFICATION_PREFIX)) continue;
    if (!expected.has(id)) {
      await adapter.cancelScheduledAsync(id);
      cancelled += 1;
    } else {
      existingIds.add(id);
    }
  }

  let scheduled = 0;
  for (const [id, spec] of expected.entries()) {
    if (existingIds.has(id)) continue;
    await adapter.scheduleDailyAsync({
      identifier: id,
      title: spec.title,
      body: spec.body,
      hour: spec.hour,
      minute: spec.minute,
      data: {
        petId: spec.petId,
        medicationId: spec.medicationId,
        time: spec.time,
      },
    });
    scheduled += 1;
  }

  return { status: 'ok', scheduled, cancelled };
}

/**
 * Cancels all scheduled medication notifications belonging to a specific pet.
 * Used immediately after transitioning a pet into Memorial Mode (AC-C1).
 */
export async function cancelNotificationsForPet(
  petId: string,
  adapterOverride?: Partial<NotificationsAdapter>,
): Promise<number> {
  const adapter: NotificationsAdapter = {
    ...createDefaultAdapter(),
    ...adapterOverride,
  };

  if (adapter.isAndroidExpoGo()) {
    return 0;
  }

  const existingList = await adapter.getAllScheduledAsync();
  let cancelled = 0;

  for (const item of existingList) {
    const dataPetId = item.content?.data?.petId;
    if (dataPetId === petId) {
      await adapter.cancelScheduledAsync(item.identifier);
      cancelled += 1;
    }
  }

  return cancelled;
}
