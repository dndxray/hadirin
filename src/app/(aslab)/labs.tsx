import { View } from 'react-native';
import { LabManager } from '../../../features/lab-management/LabListScreen';

export default function AslabLabsScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: '#F4F7FB' }}>
      <LabManager showHeader />
    </View>
  );
}