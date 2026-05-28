import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { listSchedulesForNotificationWindow } from '@/lib/db';
import { formatDateTimeLabel } from '@/lib/time';
import { DoseStatus } from '@/lib/types';
import { useMedData } from '@/lib/useMedData';

type TodayStatus = DoseStatus | 'upcoming';

const cardColors: Record<TodayStatus, { backgroundColor: string; borderColor: string }> = {
  upcoming: { backgroundColor: '#eff6ff', borderColor: '#93c5fd' },
  taken: { backgroundColor: '#ecfdf5', borderColor: '#6ee7b7' },
  skipped: { backgroundColor: '#fffbeb', borderColor: '#fcd34d' },
  missed: { backgroundColor: '#fef2f2', borderColor: '#fca5a5' },
};

export default function TodayScreen() {
  const medData = useMedData();
  const [refreshKey, setRefreshKey] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setRefreshKey((v) => v + 1);
    }, []),
  );

  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);

  const doses = useMemo(() => listSchedulesForNotificationWindow(todayStart, todayEnd), [refreshKey]);
  const logs = useMemo(
    () => medData.getDoseLogs(todayStart.toISOString(), todayEnd.toISOString()),
    [medData.reloadToken, refreshKey],
  );

  const logMap = useMemo(
    () =>
      new Map(logs.map((log) => [`${log.medicationId}_${log.scheduledAt}`, log.status])),
    [logs],
  );

  const markDose = (medicationId: number, scheduledAtIso: string, status: 'taken' | 'skipped') => {
    medData.setDoseStatus(medicationId, scheduledAtIso, status);
    setRefreshKey((v) => v + 1);
  };

  const undoDose = (medicationId: number, scheduledAtIso: string) => {
    medData.clearDoseStatus(medicationId, scheduledAtIso);
    setRefreshKey((v) => v + 1);
  };

  if (doses.length === 0) {
    return (
      <View style={styles.centered}>
        <Text style={styles.title}>No doses scheduled today</Text>
        <Text style={styles.subtitle}>Add a medication to get started.</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {doses.map((dose) => {
        const scheduledAtIso = dose.scheduledAt.toISOString();
        const key = `${dose.medicationId}_${scheduledAtIso}`;
        const status: TodayStatus = logMap.get(key) ?? (dose.scheduledAt < now ? 'missed' : 'upcoming');
        const cardStyle = cardColors[status];

        return (
          <View
            style={[styles.card, { backgroundColor: cardStyle.backgroundColor, borderColor: cardStyle.borderColor }]}
            key={key}>
            <Text style={styles.name}>{dose.medicationName}</Text>
            <Text style={styles.info}>{dose.dosage}</Text>
            <Text style={styles.info}>{formatDateTimeLabel(dose.scheduledAt)}</Text>
            <Text style={[styles.status, statusStyles[status]]}>Status: {status}</Text>
            <Pressable
              style={[styles.button, styles.edit]}
              onPress={() => router.push({ pathname: '/medications/[id]', params: { id: String(dose.medicationId) } })}>
              <Text style={styles.buttonText}>Edit medication</Text>
            </Pressable>
            <View style={styles.actions}>
              <Pressable
                style={[styles.button, styles.take, status === 'taken' && styles.buttonActive]}
                onPress={() => markDose(dose.medicationId, scheduledAtIso, 'taken')}>
                <Text style={styles.buttonText}>Taken</Text>
              </Pressable>
              <Pressable
                style={[styles.button, styles.skip, status === 'skipped' && styles.buttonActive]}
                onPress={() => markDose(dose.medicationId, scheduledAtIso, 'skipped')}>
                <Text style={styles.buttonText}>Skipped</Text>
              </Pressable>
            </View>
            {status === 'taken' || status === 'skipped' ? (
              <Pressable style={styles.undo} onPress={() => undoDose(dose.medicationId, scheduledAtIso)}>
                <Text style={styles.undoText}>Undo status</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
      <Pressable
        style={styles.refresh}
        onPress={() => {
          Alert.alert('Refreshed', 'Today list has been refreshed.');
          setRefreshKey((v) => v + 1);
        }}>
        <Text style={styles.refreshText}>Refresh</Text>
      </Pressable>
    </ScrollView>
  );
}

const statusStyles = StyleSheet.create({
  upcoming: { color: '#1d4ed8' },
  taken: { color: '#15803d' },
  skipped: { color: '#b45309' },
  missed: { color: '#b91c1c' },
});

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  title: { fontSize: 20, fontWeight: '700' },
  subtitle: { fontSize: 15, color: '#4b5563', marginTop: 8, textAlign: 'center' },
  card: { borderRadius: 12, borderWidth: 2, padding: 14, gap: 6 },
  name: { fontSize: 18, fontWeight: '700' },
  info: { fontSize: 14, color: '#374151' },
  status: { marginTop: 4, fontWeight: '600', textTransform: 'capitalize' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  button: { borderRadius: 10, paddingVertical: 8, paddingHorizontal: 14 },
  edit: { backgroundColor: '#2563eb', alignSelf: 'flex-start', marginTop: 4 },
  take: { backgroundColor: '#16a34a' },
  skip: { backgroundColor: '#d97706' },
  buttonActive: { borderWidth: 2, borderColor: '#111827' },
  buttonText: { color: '#fff', fontWeight: '600' },
  undo: { alignSelf: 'flex-start', marginTop: 2, paddingVertical: 4 },
  undoText: { color: '#4b5563', fontWeight: '600', textDecorationLine: 'underline' },
  refresh: { alignSelf: 'center', marginTop: 10, marginBottom: 24, backgroundColor: '#e5e7eb', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  refreshText: { fontWeight: '600' },
});
