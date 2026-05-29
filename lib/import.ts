import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';

import { DatabaseExport, importDatabaseSnapshot } from '@/lib/db';
import { DoseLog, DoseStatus, Medication, Schedule } from '@/lib/types';

function isDoseStatus(value: unknown): value is DoseStatus {
  return value === 'taken' || value === 'skipped' || value === 'missed';
}

function parseMedication(raw: unknown): Medication | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const row = raw as Record<string, unknown>;
  if (typeof row.id !== 'number' || typeof row.name !== 'string' || typeof row.dosage !== 'string') {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    dosage: row.dosage,
    instructions: typeof row.instructions === 'string' ? row.instructions : null,
    isActive: row.isActive === 0 ? 0 : 1,
    createdAt: typeof row.createdAt === 'string' ? row.createdAt : new Date().toISOString(),
    updatedAt: typeof row.updatedAt === 'string' ? row.updatedAt : new Date().toISOString(),
  };
}

function parseSchedule(raw: unknown): Schedule | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const row = raw as Record<string, unknown>;
  if (
    typeof row.id !== 'number' ||
    typeof row.medicationId !== 'number' ||
    typeof row.timeOfDay !== 'string' ||
    typeof row.daysOfWeek !== 'string'
  ) {
    return null;
  }
  return {
    id: row.id,
    medicationId: row.medicationId,
    timeOfDay: row.timeOfDay,
    daysOfWeek: row.daysOfWeek,
    reminderMinutesBefore: typeof row.reminderMinutesBefore === 'number' ? row.reminderMinutesBefore : 5,
  };
}

function parseDoseLog(raw: unknown): DoseLog | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const row = raw as Record<string, unknown>;
  if (
    typeof row.id !== 'number' ||
    typeof row.medicationId !== 'number' ||
    typeof row.scheduledAt !== 'string' ||
    !isDoseStatus(row.status)
  ) {
    return null;
  }
  return {
    id: row.id,
    medicationId: row.medicationId,
    scheduledAt: row.scheduledAt,
    takenAt: typeof row.takenAt === 'string' ? row.takenAt : null,
    status: row.status,
  };
}

export function parseBackupJson(json: string): DatabaseExport {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('File is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup file format is invalid.');
  }

  const root = parsed as Record<string, unknown>;
  if (root.version !== 1) {
    throw new Error('Unsupported backup version. Use a MedNotifier v1 export file.');
  }

  if (!Array.isArray(root.medications) || !Array.isArray(root.schedules) || !Array.isArray(root.doseLogs)) {
    throw new Error('Backup file is missing medications, schedules, or dose logs.');
  }

  const medications = root.medications.map(parseMedication).filter((m): m is Medication => m !== null);
  const schedules = root.schedules.map(parseSchedule).filter((s): s is Schedule => s !== null);
  const doseLogs = root.doseLogs.map(parseDoseLog).filter((l): l is DoseLog => l !== null);

  if (medications.length === 0) {
    throw new Error('No valid medications found in backup file.');
  }

  return {
    version: 1,
    exportedAt: typeof root.exportedAt === 'string' ? root.exportedAt : new Date().toISOString(),
    app: 'MedNotifier',
    medications,
    schedules,
    doseLogs,
  };
}

export async function pickAndImportBackup(): Promise<{
  medicationCount: number;
  scheduleCount: number;
  doseLogCount: number;
}> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/json',
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets?.[0]?.uri) {
    throw new Error('Import cancelled.');
  }

  const uri = result.assets[0].uri;
  const json = await FileSystem.readAsStringAsync(uri);
  const snapshot = parseBackupJson(json);
  return importDatabaseSnapshot(snapshot);
}
