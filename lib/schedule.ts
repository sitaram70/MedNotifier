export const WEEKDAYS = [
  { label: 'Sun', value: 0 },
  { label: 'Mon', value: 1 },
  { label: 'Tue', value: 2 },
  { label: 'Wed', value: 3 },
  { label: 'Thu', value: 4 },
  { label: 'Fri', value: 5 },
  { label: 'Sat', value: 6 },
];

export function daysToString(days: number[]): string {
  if (days.length === 7) {
    return 'daily';
  }
  return [...days].sort((a, b) => a - b).join(',');
}

export function stringToDays(daysOfWeek: string): number[] {
  if (daysOfWeek === 'daily') {
    return WEEKDAYS.map((d) => d.value);
  }
  return daysOfWeek
    .split(',')
    .map((x) => Number(x))
    .filter((x) => Number.isInteger(x) && x >= 0 && x <= 6);
}

export function describeDays(daysOfWeek: string): string {
  if (daysOfWeek === 'daily') {
    return 'Daily';
  }
  const values = new Set(stringToDays(daysOfWeek));
  return WEEKDAYS.filter((d) => values.has(d.value))
    .map((d) => d.label)
    .join(', ');
}
