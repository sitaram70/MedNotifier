import * as SQLite from 'expo-sqlite';

import { DoseLog, DoseStatus, Medication, MedicationWithSchedules, Schedule } from '@/lib/types';
import { buildDoseInstancesForWindow } from '@/lib/time';

const db = SQLite.openDatabaseSync('mednotifier.db');

let initialized = false;

function nowIso(): string {
  return new Date().toISOString();
}

export function initDb(): void {
  if (initialized) {
    return;
  }

  db.execSync(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS medications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      dosage TEXT NOT NULL,
      instructions TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      medication_id INTEGER NOT NULL,
      time_of_day TEXT NOT NULL,
      days_of_week TEXT NOT NULL DEFAULT 'daily',
      reminder_minutes_before INTEGER NOT NULL DEFAULT 5,
      FOREIGN KEY (medication_id) REFERENCES medications(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS dose_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      medication_id INTEGER NOT NULL,
      scheduled_at TEXT NOT NULL,
      taken_at TEXT,
      status TEXT NOT NULL CHECK(status IN ('taken','skipped','missed')),
      UNIQUE (medication_id, scheduled_at),
      FOREIGN KEY (medication_id) REFERENCES medications(id) ON DELETE CASCADE
    );
  `);

  initialized = true;
}

function toMedication(row: any): Medication {
  return {
    id: row.id,
    name: row.name,
    dosage: row.dosage,
    instructions: row.instructions ?? null,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toSchedule(row: any): Schedule {
  return {
    id: row.id,
    medicationId: row.medication_id,
    timeOfDay: row.time_of_day,
    daysOfWeek: row.days_of_week,
    reminderMinutesBefore: row.reminder_minutes_before,
  };
}

function toDoseLog(row: any): DoseLog {
  return {
    id: row.id,
    medicationId: row.medication_id,
    scheduledAt: row.scheduled_at,
    takenAt: row.taken_at ?? null,
    status: row.status,
  };
}

export function listMedicationsWithSchedules(): MedicationWithSchedules[] {
  initDb();
  const medsRows = db.getAllSync<any>(
    `SELECT * FROM medications WHERE is_active = 1 ORDER BY name COLLATE NOCASE ASC`,
  );
  const schedulesRows = db.getAllSync<any>(`SELECT * FROM schedules ORDER BY time_of_day ASC`);

  const schedulesByMedId = new Map<number, Schedule[]>();
  schedulesRows.map(toSchedule).forEach((schedule) => {
    const arr = schedulesByMedId.get(schedule.medicationId) ?? [];
    arr.push(schedule);
    schedulesByMedId.set(schedule.medicationId, arr);
  });

  return medsRows.map((row) => {
    const medication = toMedication(row);
    return {
      ...medication,
      schedules: schedulesByMedId.get(medication.id) ?? [],
    };
  });
}

export function getMedicationWithSchedulesById(medicationId: number): MedicationWithSchedules | null {
  initDb();
  const medRow = db.getFirstSync<any>(`SELECT * FROM medications WHERE id = ?`, [medicationId]);
  if (!medRow) {
    return null;
  }
  const schedulesRows = db.getAllSync<any>(`SELECT * FROM schedules WHERE medication_id = ?`, [medicationId]);
  return {
    ...toMedication(medRow),
    schedules: schedulesRows.map(toSchedule),
  };
}

type UpsertMedicationInput = {
  name: string;
  dosage: string;
  instructions?: string;
  schedules: Array<{
    timeOfDay: string;
    daysOfWeek: string;
    reminderMinutesBefore: number;
  }>;
};

export function createMedication(input: UpsertMedicationInput): number {
  initDb();
  const timestamp = nowIso();
  let medId = 0;
  db.withTransactionSync(() => {
    db.runSync(
      `INSERT INTO medications (name, dosage, instructions, is_active, created_at, updated_at)
       VALUES (?, ?, ?, 1, ?, ?)`,
      [input.name.trim(), input.dosage.trim(), input.instructions?.trim() || null, timestamp, timestamp],
    );
    medId = Number(db.getFirstSync<any>(`SELECT last_insert_rowid() AS id`)?.id);
    input.schedules.forEach((schedule) => {
      db.runSync(
        `INSERT INTO schedules (medication_id, time_of_day, days_of_week, reminder_minutes_before)
         VALUES (?, ?, ?, ?)`,
        [medId, schedule.timeOfDay, schedule.daysOfWeek, schedule.reminderMinutesBefore],
      );
    });
  });

  return medId;
}

export function updateMedication(medicationId: number, input: UpsertMedicationInput): void {
  initDb();
  db.withTransactionSync(() => {
    db.runSync(
      `UPDATE medications SET name = ?, dosage = ?, instructions = ?, updated_at = ? WHERE id = ?`,
      [input.name.trim(), input.dosage.trim(), input.instructions?.trim() || null, nowIso(), medicationId],
    );
    db.runSync(`DELETE FROM schedules WHERE medication_id = ?`, [medicationId]);
    input.schedules.forEach((schedule) => {
      db.runSync(
        `INSERT INTO schedules (medication_id, time_of_day, days_of_week, reminder_minutes_before)
         VALUES (?, ?, ?, ?)`,
        [medicationId, schedule.timeOfDay, schedule.daysOfWeek, schedule.reminderMinutesBefore],
      );
    });
  });
}

export function deleteMedication(medicationId: number): void {
  initDb();
  db.runSync(`DELETE FROM medications WHERE id = ?`, [medicationId]);
}

export function listDoseLogsForRange(startIso: string, endIso: string): DoseLog[] {
  initDb();
  const rows = db.getAllSync<any>(
    `SELECT * FROM dose_logs WHERE scheduled_at >= ? AND scheduled_at <= ? ORDER BY scheduled_at ASC`,
    [startIso, endIso],
  );
  return rows.map(toDoseLog);
}

export function upsertDoseLog(medicationId: number, scheduledAtIso: string, status: DoseStatus): void {
  initDb();
  db.runSync(
    `INSERT INTO dose_logs (medication_id, scheduled_at, taken_at, status)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(medication_id, scheduled_at)
     DO UPDATE SET status = excluded.status, taken_at = excluded.taken_at`,
    [medicationId, scheduledAtIso, status === 'taken' ? nowIso() : null, status],
  );
}

export function deleteDoseLog(medicationId: number, scheduledAtIso: string): void {
  initDb();
  db.runSync(`DELETE FROM dose_logs WHERE medication_id = ? AND scheduled_at = ?`, [
    medicationId,
    scheduledAtIso,
  ]);
}

export function listSchedulesForNotificationWindow(start: Date, end: Date) {
  initDb();
  const rows = db.getAllSync<any>(
    `SELECT s.*, m.name as medication_name, m.dosage as dosage
     FROM schedules s
     JOIN medications m ON m.id = s.medication_id
     WHERE m.is_active = 1`,
  );
  return buildDoseInstancesForWindow(
    rows.map((r) => ({
      ...toSchedule(r),
      medicationName: r.medication_name,
      dosage: r.dosage,
    })),
    start,
    end,
  );
}

export type DatabaseExport = {
  version: 1;
  exportedAt: string;
  app: 'MedNotifier';
  medications: Medication[];
  schedules: Schedule[];
  doseLogs: DoseLog[];
};

export function exportDatabaseSnapshot(): DatabaseExport {
  initDb();
  const medicationRows = db.getAllSync<any>(`SELECT * FROM medications ORDER BY id ASC`);
  const scheduleRows = db.getAllSync<any>(`SELECT * FROM schedules ORDER BY id ASC`);
  const doseLogRows = db.getAllSync<any>(`SELECT * FROM dose_logs ORDER BY scheduled_at ASC`);

  return {
    version: 1,
    exportedAt: nowIso(),
    app: 'MedNotifier',
    medications: medicationRows.map(toMedication),
    schedules: scheduleRows.map(toSchedule),
    doseLogs: doseLogRows.map(toDoseLog),
  };
}

export function importDatabaseSnapshot(snapshot: DatabaseExport): {
  medicationCount: number;
  scheduleCount: number;
  doseLogCount: number;
} {
  initDb();

  db.withTransactionSync(() => {
    db.runSync(`DELETE FROM dose_logs`);
    db.runSync(`DELETE FROM schedules`);
    db.runSync(`DELETE FROM medications`);

    const medicationIdMap = new Map<number, number>();

    for (const medication of snapshot.medications) {
      db.runSync(
        `INSERT INTO medications (name, dosage, instructions, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          medication.name.trim(),
          medication.dosage.trim(),
          medication.instructions?.trim() || null,
          medication.isActive ?? 1,
          medication.createdAt || nowIso(),
          medication.updatedAt || nowIso(),
        ],
      );
      const newId = Number(db.getFirstSync<any>(`SELECT last_insert_rowid() AS id`)?.id);
      medicationIdMap.set(medication.id, newId);
    }

    for (const schedule of snapshot.schedules) {
      const medicationId = medicationIdMap.get(schedule.medicationId);
      if (!medicationId) {
        continue;
      }
      db.runSync(
        `INSERT INTO schedules (medication_id, time_of_day, days_of_week, reminder_minutes_before)
         VALUES (?, ?, ?, ?)`,
        [medicationId, schedule.timeOfDay, schedule.daysOfWeek, schedule.reminderMinutesBefore],
      );
    }

    for (const log of snapshot.doseLogs) {
      const medicationId = medicationIdMap.get(log.medicationId);
      if (!medicationId) {
        continue;
      }
      db.runSync(
        `INSERT INTO dose_logs (medication_id, scheduled_at, taken_at, status)
         VALUES (?, ?, ?, ?)`,
        [medicationId, log.scheduledAt, log.takenAt, log.status],
      );
    }
  });

  return {
    medicationCount: snapshot.medications.length,
    scheduleCount: snapshot.schedules.length,
    doseLogCount: snapshot.doseLogs.length,
  };
}
