import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { buildAnalytics, buildWeeklyTrend, WeeklyTrendPoint } from '@/lib/analytics';
import { shareDataBackup } from '@/lib/export';
import { pickAndImportBackup } from '@/lib/import';
import { rescheduleMedicationNotifications } from '@/lib/notifications';
import { useMedData } from '@/lib/useMedData';

const CHART_BAR_HEIGHT = 96;

function RatioBar({ value, color }: { value: number; color: string }) {
  return (
    <View style={styles.barTrack}>
      <View style={[styles.barFill, { width: `${Math.max(0, Math.min(100, value))}%`, backgroundColor: color }]} />
    </View>
  );
}

function WeeklyTrendChart({ points }: { points: WeeklyTrendPoint[] }) {
  return (
    <View style={styles.chartRow}>
      {points.map((point) => {
        const barHeight = point.total ? Math.max(6, (point.adherencePct / 100) * CHART_BAR_HEIGHT) : 0;
        return (
          <View style={styles.chartCol} key={point.weekStart.toISOString()}>
            <Text style={styles.chartPct}>{point.total ? `${point.adherencePct}%` : '—'}</Text>
            <View style={[styles.chartBarTrack, { height: CHART_BAR_HEIGHT }]}>
              <View style={[styles.chartBarFill, { height: barHeight }]} />
            </View>
            <Text style={styles.chartLabel}>{point.weekLabel}</Text>
            <Text style={styles.chartSub}>{point.taken}/{point.total}</Text>
          </View>
        );
      })}
    </View>
  );
}

export default function HistoryScreen() {
  const medData = useMedData();
  const [daysBack, setDaysBack] = useState<7 | 30>(7);
  const [refreshKey, setRefreshKey] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setRefreshKey((v) => v + 1);
    }, []),
  );

  const analytics = useMemo(
    () => buildAnalytics(daysBack),
    [daysBack, medData.reloadToken, refreshKey],
  );

  const weeklyTrend = useMemo(
    () => buildWeeklyTrend(8),
    [medData.reloadToken, refreshKey],
  );

  const total = Math.max(analytics.overall.total, 1);

  const onExport = async () => {
    try {
      const result = await shareDataBackup();
      Alert.alert(
        'Export ready',
        `Shared backup with ${result.medicationCount} medications and ${result.doseLogCount} dose logs.`,
      );
    } catch (error) {
      Alert.alert('Export failed', error instanceof Error ? error.message : 'Unknown error');
    }
  };

  const runImport = async () => {
    try {
      const result = await pickAndImportBackup();
      await rescheduleMedicationNotifications();
      medData.refresh();
      setRefreshKey((v) => v + 1);
      Alert.alert(
        'Import complete',
        `Loaded ${result.medicationCount} medications, ${result.scheduleCount} schedules, and ${result.doseLogCount} dose logs.`,
      );
    } catch (error) {
      if (error instanceof Error && error.message === 'Import cancelled.') {
        return;
      }
      Alert.alert('Import failed', error instanceof Error ? error.message : 'Unknown error');
    }
  };

  const onImport = () => {
    Alert.alert(
      'Import backup?',
      'This replaces all medications and dose history on this device with the selected file. A clinic can send you a MedNotifier JSON file to set up your list quickly.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Import', style: 'destructive', onPress: runImport },
      ],
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.toggleRow}>
        <Pressable style={[styles.toggle, daysBack === 7 && styles.toggleActive]} onPress={() => setDaysBack(7)}>
          <Text style={[styles.toggleText, daysBack === 7 && styles.toggleTextActive]}>Last 7 days</Text>
        </Pressable>
        <Pressable style={[styles.toggle, daysBack === 30 && styles.toggleActive]} onPress={() => setDaysBack(30)}>
          <Text style={[styles.toggleText, daysBack === 30 && styles.toggleTextActive]}>Last 30 days</Text>
        </Pressable>
      </View>

      <View style={styles.noteBox}>
        <Text style={styles.noteText}>
          Times reflect when doses were logged in the app, not necessarily when medication was taken.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Weekly adherence trend</Text>
        <Text style={styles.meta}>Last 8 weeks (Sun–Sat), % of scheduled doses taken</Text>
        <WeeklyTrendChart points={weeklyTrend} />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Overall adherence</Text>
        <Text style={styles.bigValue}>{analytics.overall.adherencePct}% taken</Text>
        <Text style={styles.meta}>
          {analytics.overall.taken} taken / {analytics.overall.total} scheduled doses
        </Text>
        <View style={styles.metric}>
          <Text style={styles.metricLabel}>Taken</Text>
          <RatioBar value={(analytics.overall.taken / total) * 100} color="#16a34a" />
        </View>
        <View style={styles.metric}>
          <Text style={styles.metricLabel}>Skipped</Text>
          <RatioBar value={(analytics.overall.skipped / total) * 100} color="#d97706" />
        </View>
        <View style={styles.metric}>
          <Text style={styles.metricLabel}>Missed</Text>
          <RatioBar value={(analytics.overall.missed / total) * 100} color="#dc2626" />
        </View>
      </View>

      {analytics.medications.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>No historical doses yet</Text>
          <Text style={styles.meta}>Take or skip doses from Today and they will appear here.</Text>
        </View>
      ) : (
        analytics.medications.map((med) => (
          <View style={styles.card} key={med.medicationId}>
            <Text style={styles.cardTitle}>{med.medicationName}</Text>
            <Text style={styles.meta}>
              Adherence: {med.adherencePct}% ({med.taken}/{med.total})
            </Text>
            <Text style={styles.meta}>
              Missed: {med.missed}, Skipped: {med.skipped}
            </Text>
            <View style={styles.metric}>
              <Text style={styles.metricLabel}>Taken</Text>
              <RatioBar value={(med.taken / Math.max(med.total, 1)) * 100} color="#16a34a" />
            </View>
            <View style={styles.metric}>
              <Text style={styles.metricLabel}>Missed</Text>
              <RatioBar value={(med.missed / Math.max(med.total, 1)) * 100} color="#dc2626" />
            </View>
            {med.avgDeviationMin !== null ? (
              <Text style={styles.meta}>
                Avg log-time deviation vs schedule: {med.avgDeviationMin} min (
                {med.avgSignedDeviationMin && med.avgSignedDeviationMin >= 0 ? '+' : ''}
                {med.avgSignedDeviationMin} min signed)
              </Text>
            ) : (
              <Text style={styles.meta}>No timing deviation data yet.</Text>
            )}
          </View>
        ))
      )}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Data backup</Text>
        <Text style={styles.meta}>
          Export or import a JSON file with medications, schedules, and dose history. Clinics can provide a file for
          first-time setup; export later to share adherence with your care team.
        </Text>
        <View style={styles.backupActions}>
          <Pressable style={styles.exportButton} onPress={onExport}>
            <Text style={styles.exportButtonText}>Export backup</Text>
          </Pressable>
          <Pressable style={styles.importButton} onPress={onImport}>
            <Text style={styles.exportButtonText}>Import backup</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  toggleRow: { flexDirection: 'row', gap: 8 },
  toggle: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  toggleActive: { borderColor: '#2563eb', backgroundColor: '#dbeafe' },
  toggleText: { color: '#334155', fontWeight: '600' },
  toggleTextActive: { color: '#1d4ed8' },
  noteBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 12,
  },
  noteText: { color: '#475569', fontSize: 13, lineHeight: 18 },
  card: { borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb', padding: 14, backgroundColor: '#fff', gap: 6 },
  cardTitle: { fontSize: 18, fontWeight: '700' },
  bigValue: { fontSize: 26, fontWeight: '700', color: '#15803d' },
  meta: { color: '#4b5563' },
  metric: { gap: 4, marginTop: 4 },
  metricLabel: { fontSize: 13, color: '#334155', fontWeight: '600' },
  barTrack: { height: 10, backgroundColor: '#e5e7eb', borderRadius: 999, overflow: 'hidden' },
  barFill: { height: '100%' },
  chartRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 4, marginTop: 8 },
  chartCol: { flex: 1, alignItems: 'center', gap: 4 },
  chartPct: { fontSize: 10, fontWeight: '700', color: '#15803d', minHeight: 14 },
  chartBarTrack: {
    width: '100%',
    maxWidth: 28,
    backgroundColor: '#e5e7eb',
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  chartBarFill: { width: '100%', backgroundColor: '#16a34a', borderRadius: 6 },
  chartLabel: { fontSize: 10, color: '#334155', fontWeight: '600' },
  chartSub: { fontSize: 9, color: '#6b7280' },
  exportButton: {
    backgroundColor: '#2563eb',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  importButton: {
    backgroundColor: '#7c3aed',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  backupActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  exportButtonText: { color: '#fff', fontWeight: '700' },
});
