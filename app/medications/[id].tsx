import { useLocalSearchParams, router } from 'expo-router';
import { Alert, Text, View } from 'react-native';

import { MedicationForm } from '@/components/MedicationForm';
import { useMedData } from '@/lib/useMedData';

export default function EditMedicationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const medicationId = Number(id);
  const medData = useMedData();
  const medication = medData.getMedicationById(medicationId);

  if (!medication) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text>Medication not found.</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <MedicationForm
        submitLabel="Update medication"
        initialValue={{
          name: medication.name,
          dosage: medication.dosage,
          instructions: medication.instructions ?? '',
          schedules: medication.schedules.map((schedule) => ({
            timeOfDay: schedule.timeOfDay,
            daysOfWeek: schedule.daysOfWeek,
            reminderMinutesBefore: schedule.reminderMinutesBefore,
          })),
        }}
        onSubmit={async (value) => {
          await medData.saveMedication(value, medicationId);
          Alert.alert('Updated', 'Medication updated successfully.');
          router.back();
        }}
      />
    </View>
  );
}
