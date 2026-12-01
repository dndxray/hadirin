import { View } from 'react-native';

import { AslabPageHeader } from '../../../features/aslab/components/AslabPageHeader';
import { LabManager } from '../../../features/lab-management/LabListScreen';

export default function AslabLabsScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: '#F4F7FB' }}>
      <LabManager
        header={<AslabPageHeader title="Kelola Lab" subtitle="Atur lokasi dan radius presensi" />}
      />
    </View>
  );
}