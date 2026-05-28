import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { buildAnalytics } from '@/lib/analytics';
import { useMedData } from '@/lib/useMedData';

function RatioBar({ value, color }: { value: number; color: string }) {
  return (
    <View style={styles.barTrack}>
      <View style={[styles.barFill, { width: `${Math.max(0, Math.min(100, value))}%`, backgroundColor: color }]} />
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

  const total = Math.max(analytics.overall.total, 1);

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
                Avg timing deviation: {med.avgDeviationMin} min (
                {med.avgSignedDeviationMin && med.avgSignedDeviationMin >= 0 ? '+' : ''}
                {med.avgSignedDeviationMin} min signed)
              </Text>
            ) : (
              <Text style={styles.meta}>No timing deviation data yet.</Text>
            )}
          </View>
        ))
      )}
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
  card: { borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb', padding: 14, backgroundColor: '#fff', gap: 6 },
  cardTitle: { fontSize: 18, fontWeight: '700' },
  bigValue: { fontSize: 26, fontWeight: '700', color: '#15803d' },
  meta: { color: '#4b5563' },
  metric: { gap: 4, marginTop: 4 },
  metricLabel: { fontSize: 13, color: '#334155', fontWeight: '600' },
  barTrack: { height: 10, backgroundColor: '#e5e7eb', borderRadius: 999, overflow: 'hidden' },
  barFill: { height: '100%' },
});
