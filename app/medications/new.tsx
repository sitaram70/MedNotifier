import { router } from 'expo-router';
import { Alert, View } from 'react-native';

import { MedicationForm } from '@/components/MedicationForm';
import { useMedData } from '@/lib/useMedData';

export default function NewMedicationScreen() {
  const medData = useMedData();

  return (
    <View style={{ flex: 1 }}>
      <MedicationForm
        submitLabel="Save medication"
        onSubmit={async (value) => {
          await medData.saveMedication(value);
          Alert.alert('Saved', 'Medication added successfully.');
          router.back();
        }}
      />
    </View>
  );
}
