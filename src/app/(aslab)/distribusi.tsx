import { View } from 'react-native';

import { authColors } from '@/components/auth-ui';
import { PlacementScreen } from '../../../features/aslab/placement/PlacementScreen';

export default function AslabDistribusiScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: authColors.background }}>
      <PlacementScreen />
    </View>
  );
}