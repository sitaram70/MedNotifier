import * as Notifications from 'expo-notifications';
import { AppState, Platform } from 'react-native';

import { listSchedulesForNotificationWindow } from '@/lib/db';
import { SCHEDULING_WINDOW_DAYS } from '@/lib/time';

/** iOS allows ~64 pending local notifications; stay under that. */
const MAX_SCHEDULED_NOTIFICATIONS = 48;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function ensureNotificationPermissions(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted || current.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) {
    return true;
  }
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

export async function configureNotificationChannel(): Promise<void> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Medication reminders',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
}

type ScheduleResult = {
  scheduled: number;
  skippedPast: number;
  skippedNoReminder: number;
  skippedOverLimit: number;
  permissionGranted: boolean;
};

export async function rescheduleMedicationNotifications(): Promise<ScheduleResult> {
  const result: ScheduleResult = {
    scheduled: 0,
    skippedPast: 0,
    skippedNoReminder: 0,
    skippedOverLimit: 0,
    permissionGranted: false,
  };

  const hasPermission = await ensureNotificationPermissions();
  result.permissionGranted = hasPermission;
  if (!hasPermission) {
    return result;
  }

  const now = new Date();
  const end = new Date(now);
  end.setDate(end.getDate() + SCHEDULING_WINDOW_DAYS);

  const doses = listSchedulesForNotificationWindow(now, end);
  await Notifications.cancelAllScheduledNotificationsAsync();

  const upcoming = doses
    .map((dose) => {
      const triggerDate = new Date(dose.scheduledAt);
      triggerDate.setMinutes(triggerDate.getMinutes() - dose.reminderMinutesBefore);
      return { dose, triggerDate };
    })
    .filter(({ dose, triggerDate }) => {
      if (dose.reminderMinutesBefore <= 0) {
        result.skippedNoReminder += 1;
        return false;
      }
      if (triggerDate <= now) {
        result.skippedPast += 1;
        return false;
      }
      return true;
    })
    .sort((a, b) => a.triggerDate.getTime() - b.triggerDate.getTime())
    .slice(0, MAX_SCHEDULED_NOTIFICATIONS);

  result.skippedOverLimit = Math.max(
    0,
    doses.length - result.skippedPast - result.skippedNoReminder - upcoming.length,
  );

  for (const { dose, triggerDate } of upcoming) {
    const seconds = Math.max(1, Math.floor((triggerDate.getTime() - now.getTime()) / 1000));

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Upcoming dose: ${dose.medicationName}`,
        body: `${dose.dosage} in ${dose.reminderMinutesBefore} minutes`,
        sound: 'default',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds,
        repeats: false,
      },
    });
    result.scheduled += 1;
  }

  return result;
}

/** Fire a test alert in a few seconds (best way to verify permissions). */
export async function scheduleTestNotification(secondsFromNow = 10): Promise<string | null> {
  const hasPermission = await ensureNotificationPermissions();
  if (!hasPermission) {
    return null;
  }

  return Notifications.scheduleNotificationAsync({
    content: {
      title: 'MedNotifier test',
      body: `If you see this, reminders can work (${secondsFromNow}s test).`,
      sound: 'default',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: secondsFromNow,
      repeats: false,
    },
  });
}

export async function getPendingNotificationCount(): Promise<number> {
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  return pending.length;
}

export function watchAppStateForReschedule(onReschedule: () => void): () => void {
  const sub = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      onReschedule();
    }
  });
  return () => sub.remove();
}
