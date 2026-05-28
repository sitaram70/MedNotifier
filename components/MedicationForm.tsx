import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { describeDays, daysToString, stringToDays, WEEKDAYS } from '@/lib/schedule';

type ScheduleInput = {
  timeOfDay: string;
  daysOfWeek: string;
  reminderMinutesBefore: number;
};

type FormValue = {
  name: string;
  dosage: string;
  instructions: string;
  schedules: ScheduleInput[];
};

type Props = {
  initialValue?: FormValue;
  onSubmit: (value: FormValue) => void;
  submitLabel: string;
};

const DEFAULT_TIME = '08:00';

function hhmmFromDate(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function dateFromHhmm(timeOfDay: string): Date {
  const date = new Date();
  const [hours, minutes] = timeOfDay.split(':').map(Number);
  date.setHours(hours, minutes, 0, 0);
  return date;
}

function isValidTime(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) {
    return false;
  }
  const [hh, mm] = value.split(':').map(Number);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}

function toTwelveHourLabel(timeOfDay: string): string {
  const [hh, mm] = timeOfDay.split(':').map(Number);
  const period = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${hour12}:${String(mm).padStart(2, '0')} ${period}`;
}

function applyAmPmToTime(timeOfDay: string, period: 'AM' | 'PM'): string {
  const [hourRaw, minuteRaw] = timeOfDay.split(':').map(Number);
  const minute = Number.isNaN(minuteRaw) ? 0 : minuteRaw;
  let hour = Number.isNaN(hourRaw) ? 8 : hourRaw;

  if (period === 'AM') {
    if (hour === 12) hour = 0;
    if (hour > 12) hour -= 12;
  } else {
    if (hour < 12) hour += 12;
    if (hour === 24) hour = 12;
  }

  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function MedicationForm({ initialValue, onSubmit, submitLabel }: Props) {
  const [name, setName] = useState(initialValue?.name ?? '');
  const [dosage, setDosage] = useState(initialValue?.dosage ?? '');
  const [instructions, setInstructions] = useState(initialValue?.instructions ?? '');
  const [schedules, setSchedules] = useState<ScheduleInput[]>(
    initialValue?.schedules.length
      ? initialValue.schedules
      : [{ timeOfDay: DEFAULT_TIME, daysOfWeek: 'daily', reminderMinutesBefore: 5 }],
  );
  const [pickerIndex, setPickerIndex] = useState<number | null>(null);
  const [timeDrafts, setTimeDrafts] = useState<Record<number, string>>({});

  const canSubmit = useMemo(
    () => Boolean(name.trim()) && Boolean(dosage.trim()) && schedules.length > 0,
    [name, dosage, schedules],
  );

  const updateSchedule = (index: number, patch: Partial<ScheduleInput>) => {
    setSchedules((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const toggleDay = (index: number, day: number) => {
    const currentDays = new Set(stringToDays(schedules[index].daysOfWeek));
    if (currentDays.has(day)) {
      currentDays.delete(day);
    } else {
      currentDays.add(day);
    }
    if (currentDays.size === 0) {
      return;
    }
    updateSchedule(index, { daysOfWeek: daysToString([...currentDays]) });
  };

  const onTimeChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setPickerIndex(null);
    }
    if (event.type === 'dismissed' || pickerIndex === null || !selectedDate) {
      return;
    }
    updateSchedule(pickerIndex, { timeOfDay: hhmmFromDate(selectedDate) });
  };

  const updateTimeDraft = (index: number, value: string) => {
    const sanitized = value.replace(/[^\d:]/g, '').slice(0, 5);
    setTimeDrafts((prev) => ({ ...prev, [index]: sanitized }));
  };

  const commitTimeDraft = (index: number) => {
    const draft = timeDrafts[index];
    if (!draft) {
      return;
    }
    if (isValidTime(draft)) {
      updateSchedule(index, { timeOfDay: draft });
      return;
    }
    setTimeDrafts((prev) => ({ ...prev, [index]: schedules[index].timeOfDay }));
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.label}>Medication name</Text>
      <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. Metformin" />

      <Text style={styles.label}>Dosage</Text>
      <TextInput style={styles.input} value={dosage} onChangeText={setDosage} placeholder="e.g. 500 mg" />

      <Text style={styles.label}>Notes (optional)</Text>
      <TextInput
        style={[styles.input, styles.multiline]}
        value={instructions}
        onChangeText={setInstructions}
        multiline
        placeholder="e.g. Take with food"
      />

      <Text style={styles.section}>Schedules</Text>
      {schedules.map((schedule, index) => (
        <View key={index} style={styles.scheduleCard}>
          <Pressable
            style={styles.timeButton}
            onPress={() => setPickerIndex((current) => (current === index ? null : index))}>
            <Text style={styles.timeButtonText}>Time: {schedule.timeOfDay} ({toTwelveHourLabel(schedule.timeOfDay)})</Text>
          </Pressable>
          <Text style={styles.timeHint}>Edit time directly (24-hour HH:mm), e.g. 08:00 or 20:00</Text>
          <TextInput
            style={styles.input}
            value={timeDrafts[index] ?? schedule.timeOfDay}
            onChangeText={(value) => updateTimeDraft(index, value)}
            onBlur={() => commitTimeDraft(index)}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'}
            placeholder="HH:mm"
            maxLength={5}
          />
          <View style={styles.amPmRow}>
            <Pressable
              style={[styles.ampmButton, schedule.timeOfDay.startsWith('00') || Number(schedule.timeOfDay.slice(0, 2)) < 12 ? styles.ampmActive : null]}
              onPress={() => updateSchedule(index, { timeOfDay: applyAmPmToTime(schedule.timeOfDay, 'AM') })}>
              <Text style={[styles.ampmText, schedule.timeOfDay.startsWith('00') || Number(schedule.timeOfDay.slice(0, 2)) < 12 ? styles.ampmTextActive : null]}>
                AM
              </Text>
            </Pressable>
            <Pressable
              style={[styles.ampmButton, Number(schedule.timeOfDay.slice(0, 2)) >= 12 ? styles.ampmActive : null]}
              onPress={() => updateSchedule(index, { timeOfDay: applyAmPmToTime(schedule.timeOfDay, 'PM') })}>
              <Text style={[styles.ampmText, Number(schedule.timeOfDay.slice(0, 2)) >= 12 ? styles.ampmTextActive : null]}>
                PM
              </Text>
            </Pressable>
          </View>
          {pickerIndex === index ? (
            <View style={styles.pickerWrap}>
              <DateTimePicker
                mode="time"
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                value={dateFromHhmm(schedule.timeOfDay)}
                onChange={onTimeChange}
              />
              {Platform.OS === 'ios' ? (
                <Pressable style={styles.doneButton} onPress={() => setPickerIndex(null)}>
                  <Text style={styles.doneButtonText}>Done</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          <Text style={styles.days}>Days: {describeDays(schedule.daysOfWeek)}</Text>
          <View style={styles.dayRow}>
            {WEEKDAYS.map((day) => {
              const selected = stringToDays(schedule.daysOfWeek).includes(day.value);
              return (
                <Pressable
                  key={day.value}
                  style={[styles.dayChip, selected && styles.dayChipSelected]}
                  onPress={() => toggleDay(index, day.value)}>
                  <Text style={[styles.dayChipText, selected && styles.dayChipTextSelected]}>{day.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.reminderRow}>
            <Text style={styles.reminderText}>Reminder 5 min before</Text>
            <Switch
              value={schedule.reminderMinutesBefore === 5}
              onValueChange={(enabled) =>
                updateSchedule(index, {
                  reminderMinutesBefore: enabled ? 5 : 0,
                })
              }
            />
          </View>

          <Pressable
            style={[styles.secondaryButton, schedules.length === 1 && styles.disabled]}
            disabled={schedules.length === 1}
            onPress={() => setSchedules((prev) => prev.filter((_, i) => i !== index))}>
            <Text style={styles.secondaryButtonText}>Remove schedule</Text>
          </Pressable>
        </View>
      ))}

      <Pressable
        style={styles.addSchedule}
        onPress={() =>
          setSchedules((prev) => [
            ...prev,
            { timeOfDay: DEFAULT_TIME, daysOfWeek: 'daily', reminderMinutesBefore: 5 },
          ])
        }>
        <Text style={styles.addScheduleText}>+ Add schedule time</Text>
      </Pressable>

      <Pressable
        disabled={!canSubmit}
        style={[styles.submitButton, !canSubmit && styles.disabled]}
        onPress={() =>
          onSubmit({
            name,
            dosage,
            instructions,
            schedules,
          })
        }>
        <Text style={styles.submitButtonText}>{submitLabel}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8 },
  label: { fontSize: 14, fontWeight: '600', marginTop: 6 },
  section: { fontSize: 18, fontWeight: '700', marginTop: 14 },
  input: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 },
  multiline: { minHeight: 70, textAlignVertical: 'top' },
  scheduleCard: { borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 12, padding: 12, gap: 8, backgroundColor: '#fff' },
  timeButton: { backgroundColor: '#eff6ff', borderRadius: 8, padding: 10 },
  timeButtonText: { color: '#1d4ed8', fontWeight: '700' },
  timeHint: { color: '#475569', fontSize: 12 },
  amPmRow: { flexDirection: 'row', gap: 8 },
  ampmButton: {
    borderWidth: 1,
    borderColor: '#94a3b8',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  ampmActive: {
    borderColor: '#2563eb',
    backgroundColor: '#dbeafe',
  },
  ampmText: { color: '#334155', fontWeight: '600' },
  ampmTextActive: { color: '#1e40af' },
  pickerWrap: { marginTop: -4 },
  doneButton: {
    alignSelf: 'flex-end',
    backgroundColor: '#e5e7eb',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 6,
  },
  doneButtonText: { fontWeight: '700' },
  days: { color: '#334155' },
  dayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dayChip: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6 },
  dayChipSelected: { borderColor: '#2563eb', backgroundColor: '#dbeafe' },
  dayChipText: { color: '#334155' },
  dayChipTextSelected: { color: '#1e40af', fontWeight: '700' },
  reminderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reminderText: { color: '#334155' },
  secondaryButton: { alignSelf: 'flex-start', backgroundColor: '#fef2f2', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  secondaryButtonText: { color: '#b91c1c', fontWeight: '600' },
  addSchedule: { alignSelf: 'flex-start', marginTop: 6, backgroundColor: '#ecfeff', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  addScheduleText: { color: '#0f766e', fontWeight: '700' },
  submitButton: { marginTop: 18, backgroundColor: '#2563eb', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  submitButtonText: { color: '#fff', fontWeight: '700' },
  disabled: { opacity: 0.45 },
});
