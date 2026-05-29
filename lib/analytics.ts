import { listDoseLogsForRange, listSchedulesForNotificationWindow } from '@/lib/db';
import { DoseLog } from '@/lib/types';

export type MedicationAnalytics = {
  medicationId: number;
  medicationName: string;
  total: number;
  taken: number;
  skipped: number;
  missed: number;
  adherencePct: number;
  avgDeviationMin: number | null;
  avgSignedDeviationMin: number | null;
};

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

export type WeeklyTrendPoint = {
  weekLabel: string;
  weekStart: Date;
  weekEnd: Date;
  total: number;
  taken: number;
  skipped: number;
  missed: number;
  adherencePct: number;
};

function startOfWeek(date: Date): Date {
  const result = new Date(date);
  result.setDate(result.getDate() - result.getDay());
  result.setHours(0, 0, 0, 0);
  return result;
}

function endOfWeek(weekStart: Date): Date {
  const result = new Date(weekStart);
  result.setDate(result.getDate() + 6);
  result.setHours(23, 59, 59, 999);
  return result;
}

function formatWeekLabel(weekStart: Date): string {
  return weekStart.toLocaleDateString([], { month: 'numeric', day: 'numeric' });
}

function computeOverallForRange(start: Date, end: Date) {
  const expectedDoses = listSchedulesForNotificationWindow(start, end);
  const logs = listDoseLogsForRange(start.toISOString(), end.toISOString());
  const logsByKey = new Map<string, DoseLog>(
    logs.map((log) => [`${log.medicationId}_${log.scheduledAt}`, log]),
  );

  let total = 0;
  let taken = 0;
  let skipped = 0;
  let missed = 0;
  const now = new Date();

  for (const dose of expectedDoses) {
    const key = `${dose.medicationId}_${dose.scheduledAt.toISOString()}`;
    const log = logsByKey.get(key);
    total += 1;

    const inferredStatus = log?.status ?? (dose.scheduledAt < now ? 'missed' : 'upcoming');
    if (inferredStatus === 'taken') {
      taken += 1;
    } else if (inferredStatus === 'skipped') {
      skipped += 1;
    } else if (inferredStatus === 'missed') {
      missed += 1;
    }
  }

  return {
    total,
    taken,
    skipped,
    missed,
    adherencePct: total ? round((taken / total) * 100) : 0,
  };
}

export function buildWeeklyTrend(weeksBack = 8): WeeklyTrendPoint[] {
  const currentWeekStart = startOfWeek(new Date());
  const now = new Date();
  const points: WeeklyTrendPoint[] = [];

  for (let offset = weeksBack - 1; offset >= 0; offset -= 1) {
    const weekStart = new Date(currentWeekStart);
    weekStart.setDate(currentWeekStart.getDate() - offset * 7);
    const weekEndRaw = endOfWeek(weekStart);
    const weekEnd = weekEndRaw > now ? now : weekEndRaw;

    const stats = computeOverallForRange(weekStart, weekEnd);
    points.push({
      weekLabel: formatWeekLabel(weekStart),
      weekStart,
      weekEnd,
      ...stats,
    });
  }

  return points;
}

export function buildAnalytics(daysBack: number) {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - daysBack + 1);
  start.setHours(0, 0, 0, 0);
  end.setHours(23, 59, 59, 999);

  const expectedDoses = listSchedulesForNotificationWindow(start, end);
  const logs = listDoseLogsForRange(start.toISOString(), end.toISOString());
  const logsByKey = new Map<string, DoseLog>(
    logs.map((log) => [`${log.medicationId}_${log.scheduledAt}`, log]),
  );

  const perMedication = new Map<number, MedicationAnalytics>();

  for (const dose of expectedDoses) {
    const key = `${dose.medicationId}_${dose.scheduledAt.toISOString()}`;
    const log = logsByKey.get(key);

    if (!perMedication.has(dose.medicationId)) {
      perMedication.set(dose.medicationId, {
        medicationId: dose.medicationId,
        medicationName: dose.medicationName,
        total: 0,
        taken: 0,
        skipped: 0,
        missed: 0,
        adherencePct: 0,
        avgDeviationMin: null,
        avgSignedDeviationMin: null,
      });
    }

    const stats = perMedication.get(dose.medicationId)!;
    stats.total += 1;

    const now = new Date();
    const inferredStatus =
      log?.status ?? (dose.scheduledAt < now ? 'missed' : 'upcoming');

    if (inferredStatus === 'taken') {
      stats.taken += 1;
      if (log?.takenAt) {
        const deviationMin =
          (new Date(log.takenAt).getTime() - dose.scheduledAt.getTime()) / 60000;
        const abs = Math.abs(deviationMin);
        if (stats.avgDeviationMin === null) {
          stats.avgDeviationMin = abs;
          stats.avgSignedDeviationMin = deviationMin;
        } else {
          const n = stats.taken;
          stats.avgDeviationMin = (stats.avgDeviationMin * (n - 1) + abs) / n;
          stats.avgSignedDeviationMin = ((stats.avgSignedDeviationMin ?? 0) * (n - 1) + deviationMin) / n;
        }
      }
    } else if (inferredStatus === 'skipped') {
      stats.skipped += 1;
    } else if (inferredStatus === 'missed') {
      stats.missed += 1;
    }
  }

  const medications = [...perMedication.values()]
    .map((item) => ({
      ...item,
      adherencePct: item.total ? round((item.taken / item.total) * 100) : 0,
      avgDeviationMin: item.avgDeviationMin === null ? null : round(item.avgDeviationMin),
      avgSignedDeviationMin:
        item.avgSignedDeviationMin === null ? null : round(item.avgSignedDeviationMin),
    }))
    .sort((a, b) => a.medicationName.localeCompare(b.medicationName));

  const overall = medications.reduce(
    (acc, medication) => {
      acc.total += medication.total;
      acc.taken += medication.taken;
      acc.skipped += medication.skipped;
      acc.missed += medication.missed;
      return acc;
    },
    { total: 0, taken: 0, skipped: 0, missed: 0 },
  );

  return {
    windowStart: start,
    windowEnd: end,
    medications,
    overall: {
      ...overall,
      adherencePct: overall.total ? round((overall.taken / overall.total) * 100) : 0,
    },
  };
}
