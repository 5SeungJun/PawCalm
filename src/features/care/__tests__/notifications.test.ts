import type { LivingPetMedication } from '@/db/repositories/medsRepo';
import { getEntitlements } from '@/features/paywall/entitlements';
import {
  cancelNotificationsForPet,
  ensureNotificationPermission,
  notificationIdForSlot,
  reconcileNotifications,
  type NotificationContentFormatter,
  type NotificationsAdapter,
  type ScheduledNotificationLike,
} from '../notifications';

const FORMATTER: NotificationContentFormatter = {
  channelName: 'Medication Reminders',
  formatTitle: (petName) => `${petName} Medication Reminder`,
  formatBody: (medName, dosage) => `Time for ${medName} ${dosage}`,
};

function makeMedItem(
  petId: string,
  petName: string,
  medId: string,
  times: string[],
): LivingPetMedication {
  return {
    petName,
    medication: {
      id: medId,
      petId,
      name: 'Pimobendan',
      dosage: '1.25mg',
      scheduleTimes: times,
      changeHistory: [],
      isActive: true,
      createdAt: '2026-04-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
      deletedAt: null,
      isSynced: false,
    },
  };
}

function createInMemoryAdapter(
  overrides?: Partial<NotificationsAdapter>,
): {
  adapter: NotificationsAdapter;
  scheduledMap: Map<string, ScheduledNotificationLike>;
  ensureAndroidChannel: jest.Mock;
  requestPermissionsAsync: jest.Mock;
} {
  const scheduledMap = new Map<string, ScheduledNotificationLike>();
  const ensureAndroidChannel = jest.fn(async () => undefined);
  const requestPermissionsAsync = jest.fn(async () => ({ status: 'granted' }));

  const adapter: NotificationsAdapter = {
    isAndroidExpoGo: () => false,
    isAndroid: () => true,
    getPermissionsAsync: async () => ({ status: 'undetermined' }),
    requestPermissionsAsync,
    ensureAndroidChannel,
    getAllScheduledAsync: async () => [...scheduledMap.values()],
    scheduleDailyAsync: async ({ identifier, data }) => {
      scheduledMap.set(identifier, {
        identifier,
        content: { data },
      });
      return identifier;
    },
    cancelScheduledAsync: async (identifier) => {
      scheduledMap.delete(identifier);
    },
    ...overrides,
  };

  return { adapter, scheduledMap, ensureAndroidChannel, requestPermissionsAsync };
}

describe('medication local notifications', () => {
  it('idempotently diffs added and removed reminder slots', async () => {
    const { adapter, scheduledMap, ensureAndroidChannel } =
      createInMemoryAdapter();

    const first = await reconcileNotifications(
      [makeMedItem('pet-1', 'Bori', 'med-1', ['08:00', '20:00'])],
      FORMATTER,
      adapter,
    );

    expect(first).toEqual({ status: 'ok', scheduled: 2, cancelled: 0 });
    expect(ensureAndroidChannel).toHaveBeenCalledTimes(1);
    expect([...scheduledMap.keys()].sort()).toEqual([
      notificationIdForSlot('med-1', '08:00'),
      notificationIdForSlot('med-1', '20:00'),
    ]);

    // Second identical reconcile is a no-op
    const second = await reconcileNotifications(
      [makeMedItem('pet-1', 'Bori', 'med-1', ['08:00', '20:00'])],
      FORMATTER,
      adapter,
    );
    expect(second).toEqual({ status: 'ok', scheduled: 0, cancelled: 0 });

    // Changing 20:00 -> 21:00 cancels 20:00 and schedules 21:00
    const third = await reconcileNotifications(
      [makeMedItem('pet-1', 'Bori', 'med-1', ['08:00', '21:00'])],
      FORMATTER,
      adapter,
    );
    expect(third).toEqual({ status: 'ok', scheduled: 1, cancelled: 1 });
    expect([...scheduledMap.keys()].sort()).toEqual([
      notificationIdForSlot('med-1', '08:00'),
      notificationIdForSlot('med-1', '21:00'),
    ]);
  });

  it('safely skips scheduling and permission requests in Android Expo Go without crashing', async () => {
    const { adapter, requestPermissionsAsync, ensureAndroidChannel } =
      createInMemoryAdapter({
        isAndroidExpoGo: () => true,
      });

    const perm = await ensureNotificationPermission(adapter);
    expect(perm).toBe('unsupported_expo_go');
    expect(requestPermissionsAsync).not.toHaveBeenCalled();

    const res = await reconcileNotifications(
      [makeMedItem('pet-1', 'Bori', 'med-1', ['08:00'])],
      FORMATTER,
      adapter,
    );
    expect(res).toEqual({ status: 'skipped_expo_go', scheduled: 0, cancelled: 0 });
    expect(ensureAndroidChannel).not.toHaveBeenCalled();

    const cancelled = await cancelNotificationsForPet('pet-1', adapter);
    expect(cancelled).toBe(0);
  });

  it('cancels all scheduled notifications for a specific pet while preserving other pets (AC-C1)', async () => {
    const { adapter, scheduledMap } = createInMemoryAdapter();

    await reconcileNotifications(
      [
        makeMedItem('pet-1', 'Bori', 'med-1', ['08:00', '20:00']),
        makeMedItem('pet-2', 'Mochi', 'med-2', ['09:00']),
      ],
      FORMATTER,
      adapter,
    );
    expect(scheduledMap.size).toBe(3);

    const cancelled = await cancelNotificationsForPet('pet-1', adapter);
    expect(cancelled).toBe(2);
    expect([...scheduledMap.keys()]).toEqual([
      notificationIdForSlot('med-2', '09:00'),
    ]);
  });

  it('enforces free tier maximum of 2 active reminder slots (AC-C4)', () => {
    const free = getEntitlements(false);
    expect(free.canAddReminderSlot(0)).toBe(true);
    expect(free.canAddReminderSlot(1)).toBe(true);
    expect(free.canAddReminderSlot(2)).toBe(false);

    const pro = getEntitlements(true);
    expect(pro.canAddReminderSlot(2)).toBe(true);
    expect(pro.canAddReminderSlot(10)).toBe(true);
  });
});
