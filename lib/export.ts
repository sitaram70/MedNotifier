import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

import { exportDatabaseSnapshot } from '@/lib/db';

function backupFilename(): string {
  const date = new Date().toISOString().slice(0, 10);
  return `mednotifier-backup-${date}.json`;
}

export async function shareDataBackup(): Promise<{ medicationCount: number; doseLogCount: number }> {
  const snapshot = exportDatabaseSnapshot();
  const json = JSON.stringify(snapshot, null, 2);
  const filename = backupFilename();

  const directory = FileSystem.cacheDirectory;
  if (!directory) {
    throw new Error('Unable to access device storage for export.');
  }

  const fileUri = `${directory}${filename}`;
  await FileSystem.writeAsStringAsync(fileUri, json);

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Sharing is not available on this device.');
  }

  await Sharing.shareAsync(fileUri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: 'Export MedNotifier backup',
  });

  return {
    medicationCount: snapshot.medications.filter((m) => m.isActive).length,
    doseLogCount: snapshot.doseLogs.length,
  };
}
