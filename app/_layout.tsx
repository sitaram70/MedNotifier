import { Stack } from 'expo-router';
import { useEffect } from 'react';

import { initDb } from '@/lib/db';
import {
  configureNotificationChannel,
  ensureNotificationPermissions,
  rescheduleMedicationNotifications,
  watchAppStateForReschedule,
} from '@/lib/notifications';

export {
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  // Ensure that reloading on `/modal` keeps a back button present.
  initialRouteName: '(tabs)',
};

export default function RootLayout() {
  useEffect(() => {
    initDb();
    configureNotificationChannel();
    ensureNotificationPermissions().then(() => rescheduleMedicationNotifications());
    return watchAppStateForReschedule(() => {
      rescheduleMedicationNotifications();
    });
  }, []);

  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="medications/new" options={{ title: 'Add Medication' }} />
      <Stack.Screen name="medications/[id]" options={{ title: 'Edit Medication' }} />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}
