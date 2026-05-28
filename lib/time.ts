import { DoseInstance, Schedule } from '@/lib/types';

export const SCHEDULING_WINDOW_DAYS = 14;

export function formatTimeLabel(date: Date): string {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function formatDateTimeLabel(date: Date): string {
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function parseTimeToDate(baseDate: Date, timeOfDay: string): Date {
  const [hours, minutes] = timeOfDay.split(':').map(Number);
  const result = new Date(baseDate);
  result.setHours(hours, minutes, 0, 0);
  return result;
}

export function getScheduleDaysSet(schedule: Schedule): Set<number> {
  if (schedule.daysOfWeek === 'daily') {
    return new Set([0, 1, 2, 3, 4, 5, 6]);
  }
  return new Set(
    schedule.daysOfWeek
      .split(',')
      .map((d) => Number(d))
      .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
  );
}

export function buildDoseInstancesForWindow(
  schedules: Array<
    Schedule & {
      medicationName: string;
      dosage: string;
    }
  >,
  start: Date,
  end: Date,
): DoseInstance[] {
  const doses: DoseInstance[] = [];
  const cursor = new Date(start);
  cursor.setHours(0, 0, 0, 0);

  while (cursor <= end) {
    const weekday = cursor.getDay();
    schedules.forEach((schedule) => {
      const days = getScheduleDaysSet(schedule);
      if (!days.has(weekday)) {
        return;
      }

      const scheduledAt = parseTimeToDate(cursor, schedule.timeOfDay);
      if (scheduledAt >= start && scheduledAt <= end) {
        doses.push({
          medicationId: schedule.medicationId,
          medicationName: schedule.medicationName,
          dosage: schedule.dosage,
          scheduleId: schedule.id,
          scheduledAt,
          reminderMinutesBefore: schedule.reminderMinutesBefore,
        });
      }
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  doses.sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());
  return doses;
}
