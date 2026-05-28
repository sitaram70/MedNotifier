import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  getPendingNotificationCount,
  rescheduleMedicationNotifications,
  scheduleTestNotification,
} from '@/lib/notifications';
import { describeDays } from '@/lib/schedule';
import { useMedData } from '@/lib/useMedData';

export default function MedicationsScreen() {
  const medData = useMedData();
  const [refreshKey, setRefreshKey] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setRefreshKey((v) => v + 1);
    }, []),
  );

  const medications = useMemo(() => medData.getMedications(), [medData.reloadToken, refreshKey]);

  const runTestNotification = async () => {
    const id = await scheduleTestNotification(10);
    if (!id) {
      Alert.alert(
        'Notifications blocked',
        'Enable notifications for Expo Go in iPhone Settings → Notifications → Expo Go.',
      );
      return;
    }
    Alert.alert('Test scheduled', 'You should get an alert in about 10 seconds. Keep Expo Go open or in background (do not force-quit).');
  };

  const refreshReminders = async () => {
    const result = await rescheduleMedicationNotifications();
    const pending = await getPendingNotificationCount();
    Alert.alert(
      'Reminders refreshed',
      `Scheduled: ${result.scheduled}\nPending on device: ${pending}\nSkipped (no reminder toggle): ${result.skippedNoReminder}\nSkipped (past): ${result.skippedPast}`,
    );
  };

  const onDelete = (id: number, name: string) => {
    Alert.alert('Delete medication?', `Remove ${name} and all schedules/logs?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await medData.removeMedication(id);
          setRefreshKey((v) => v + 1);
        },
      },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.reminderBox}>
        <Text style={styles.reminderTitle}>Reminders (Expo Go)</Text>
        <Text style={styles.reminderText}>
          Scheduled alerts are limited in Expo Go. Use Test below; for real daily reminders, install a development build later.
        </Text>
        <View style={styles.reminderActions}>
          <Pressable style={[styles.button, styles.testBtn]} onPress={runTestNotification}>
            <Text style={styles.buttonText}>Test in 10 sec</Text>
          </Pressable>
          <Pressable style={[styles.button, styles.refreshBtn]} onPress={refreshReminders}>
            <Text style={styles.buttonText}>Refresh schedule</Text>
          </Pressable>
        </View>
      </View>

      {medications.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>No medications yet</Text>
          <Text style={styles.emptyText}>Add your first medication to start reminders.</Text>
        </View>
      ) : (
        medications.map((medication) => (
          <View key={medication.id} style={styles.card}>
            <Text style={styles.name}>{medication.name}</Text>
            <Text style={styles.meta}>{medication.dosage}</Text>
            {medication.instructions ? <Text style={styles.meta}>{medication.instructions}</Text> : null}
            {medication.schedules.map((schedule) => (
              <Text key={schedule.id} style={styles.schedule}>
                {schedule.timeOfDay} ({describeDays(schedule.daysOfWeek)}) - {schedule.reminderMinutesBefore} min before
              </Text>
            ))}
            <View style={styles.actions}>
              <Pressable
                style={[styles.button, styles.editBtn]}
                onPress={() => router.push({ pathname: '/medications/[id]', params: { id: String(medication.id) } })}>
                <Text style={styles.buttonText}>Edit</Text>
              </Pressable>
              <Pressable style={[styles.button, styles.deleteBtn]} onPress={() => onDelete(medication.id, medication.name)}>
                <Text style={styles.buttonText}>Delete</Text>
              </Pressable>
            </View>
          </View>
        ))
      )}

      <Link href="/medications/new" asChild>
        <Pressable style={styles.addButton}>
          <Text style={styles.addText}>+ Add medication</Text>
        </Pressable>
      </Link>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14 },
  reminderBox: { borderWidth: 1, borderColor: '#bfdbfe', borderRadius: 12, padding: 12, backgroundColor: '#eff6ff', gap: 8 },
  reminderTitle: { fontSize: 16, fontWeight: '700', color: '#1e3a8a' },
  reminderText: { fontSize: 13, color: '#1e40af', lineHeight: 18 },
  reminderActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  testBtn: { backgroundColor: '#7c3aed' },
  refreshBtn: { backgroundColor: '#0f766e' },
  emptyBox: { borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 12, padding: 16 },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  emptyText: { marginTop: 6, color: '#4b5563' },
  card: { borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb', padding: 14, gap: 6, backgroundColor: '#fff' },
  name: { fontSize: 18, fontWeight: '700' },
  meta: { fontSize: 14, color: '#374151' },
  schedule: { fontSize: 13, color: '#1f2937' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  button: { borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 },
  editBtn: { backgroundColor: '#2563eb' },
  deleteBtn: { backgroundColor: '#b91c1c' },
  buttonText: { color: '#fff', fontWeight: '600' },
  addButton: { alignSelf: 'center', marginVertical: 18, backgroundColor: '#16a34a', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 },
  addText: { color: '#fff', fontWeight: '700' },
});
