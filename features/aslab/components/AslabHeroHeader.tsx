import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth-context';
import { greeting } from '@/utils/home-format';

type Props = {
  floatingCard?: ReactNode;
};

export function AslabHeroHeader({ floatingCard }: Props) {
  const { profile } = useAuth();
  const insets = useSafeAreaInsets();
  const displayName = profile?.name || 'Asisten Lab';

  return (
    <View>
      <View style={[styles.header, { paddingTop: insets.top + 24 }]}>
        <View style={styles.headerCircleA} />
        <View style={styles.headerCircleB} />

        <View style={styles.identityWrap}>
          <Text style={styles.greeting}>{greeting()}</Text>
          <Text style={styles.name} numberOfLines={1}>
            {displayName}
          </Text>
        </View>
      </View>

      {floatingCard ? <View style={styles.floatingWrap}>{floatingCard}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: '#1B2A4E',
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    paddingHorizontal: 22,
    paddingBottom: 52,
    overflow: 'hidden',
  },
  headerCircleA: {
    position: 'absolute',
    top: -60,
    right: -40,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(96,165,250,0.18)',
  },
  headerCircleB: {
    position: 'absolute',
    bottom: -70,
    left: -50,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  identityWrap: {
    gap: 2,
  },
  greeting: {
    color: '#CBD5E1',
    fontSize: 15,
  },
  name: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '800',
  },
  floatingWrap: {
    paddingHorizontal: 20,
    marginTop: -28,
  },
});