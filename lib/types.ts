export type DoseStatus = 'taken' | 'skipped' | 'missed';

export type Medication = {
  id: number;
  name: string;
  dosage: string;
  instructions: string | null;
  isActive: 0 | 1;
  createdAt: string;
  updatedAt: string;
};

export type Schedule = {
  id: number;
  medicationId: number;
  timeOfDay: string; // HH:mm
  daysOfWeek: string; // "daily" or comma-separated numbers (0-6)
  reminderMinutesBefore: number;
};

export type DoseLog = {
  id: number;
  medicationId: number;
  scheduledAt: string;
  takenAt: string | null;
  status: DoseStatus;
};

export type MedicationWithSchedules = Medication & {
  schedules: Schedule[];
};

export type DoseInstance = {
  medicationId: number;
  medicationName: string;
  dosage: string;
  scheduleId: number;
  scheduledAt: Date;
  reminderMinutesBefore: number;
};
