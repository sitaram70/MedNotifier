import { create } from 'zustand';

import {
  createMedication,
  deleteMedication,
  deleteDoseLog,
  getMedicationWithSchedulesById,
  listDoseLogsForRange,
  listMedicationsWithSchedules,
  upsertDoseLog,
  updateMedication,
} from '@/lib/db';
import { rescheduleMedicationNotifications } from '@/lib/notifications';
import { MedicationWithSchedules } from '@/lib/types';

type MedicationInput = {
  name: string;
  dosage: string;
  instructions?: string;
  schedules: Array<{
    timeOfDay: string;
    daysOfWeek: string;
    reminderMinutesBefore: number;
  }>;
};

type MedDataStore = {
  reloadToken: number;
  refresh: () => void;
  getMedications: () => MedicationWithSchedules[];
  getMedicationById: (id: number) => MedicationWithSchedules | null;
  getDoseLogs: (startIso: string, endIso: string) => ReturnType<typeof listDoseLogsForRange>;
  saveMedication: (input: MedicationInput, medicationId?: number) => Promise<void>;
  removeMedication: (medicationId: number) => Promise<void>;
  setDoseStatus: (medicationId: number, scheduledAtIso: string, status: 'taken' | 'skipped') => void;
  clearDoseStatus: (medicationId: number, scheduledAtIso: string) => void;
};

export const useMedData = create<MedDataStore>((set) => ({
  reloadToken: 0,
  refresh: () => set((state) => ({ reloadToken: state.reloadToken + 1 })),
  getMedications: () => listMedicationsWithSchedules(),
  getMedicationById: (id: number) => getMedicationWithSchedulesById(id),
  getDoseLogs: (startIso: string, endIso: string) => listDoseLogsForRange(startIso, endIso),
  saveMedication: async (input, medicationId) => {
    if (medicationId) {
      updateMedication(medicationId, input);
    } else {
      createMedication(input);
    }
    await rescheduleMedicationNotifications();
    set((state) => ({ reloadToken: state.reloadToken + 1 }));
  },
  removeMedication: async (medicationId: number) => {
    deleteMedication(medicationId);
    await rescheduleMedicationNotifications();
    set((state) => ({ reloadToken: state.reloadToken + 1 }));
  },
  setDoseStatus: (medicationId: number, scheduledAtIso: string, status: 'taken' | 'skipped') => {
    upsertDoseLog(medicationId, scheduledAtIso, status);
    set((state) => ({ reloadToken: state.reloadToken + 1 }));
  },
  clearDoseStatus: (medicationId: number, scheduledAtIso: string) => {
    deleteDoseLog(medicationId, scheduledAtIso);
    set((state) => ({ reloadToken: state.reloadToken + 1 }));
  },
}));
