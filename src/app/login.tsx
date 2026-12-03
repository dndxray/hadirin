import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { Pressable, Text } from 'react-native';

import { AuthShell } from '@/components/auth-layout';
import {
  AuthButton,
  AuthError,
  AuthField,
  AuthOptionGroup,
  authColors,
} from '@/components/auth-ui';
import { useApp } from '@/context/app-context';
import { authErrorMessage, useAuth } from '@/context/auth-context';
import type { Role } from '@/types/attendance';

type IconName = ComponentProps<typeof Ionicons>['name'];

const roleOptions: {
  value: Role;
  label: string;
  icon: IconName;
}[] = [
  { value: 'praktikan', label: 'Praktikan', icon: 'school-outline' },
  { value: 'asprak', label: 'Asprak', icon: 'clipboard-outline' },
  { value: 'aslab', label: 'Aslab', icon: 'shield-checkmark-outline' },
];

export default function LoginScreen() {
  const { login } = useAuth();
  const { login: setDummyUser } = useApp(); //udh ga kepake
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('praktikan');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const handleSubmit = async () => {
    if (!email.trim() || !password) {
      setError('Email dan kata sandi wajib diisi.');
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const p = await login(email, password, role);
      setDummyUser(p.role === 'praktikan' ? 'praktikan' : 'asisten'); //udh ga pake ini

      if (p.role === 'aslab') {
        router.replace('/dashboard');
      } 
      else if (
        (p.role === 'asprak' || p.role === 'asisten') &&
        p.approvalStatus === 'pending'
      ) {
        router.replace('/pending');
      } 
      else {
        router.replace('/home');
      }
    } catch (e) {
      setError(
        e instanceof Error && !('code' in e)
          ? e.message
          : authErrorMessage(e)
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Selamat Datang"
      footer={
        <Pressable onPress={() => router.replace('/daftar')}>
          <Text style={{ color: authColors.muted, fontSize: 13 }}>
            Belum punya akun?{' '}
            <Text style={{ color: authColors.navy, fontWeight: '800' }}>
              Daftar
            </Text>
          </Text>
        </Pressable>
      }
    >
      <AuthOptionGroup
        label="Masuk sebagai"
        options={roleOptions}
        value={role}
        onChange={setRole}
      />

      <AuthField
        label="Email"
        icon="mail-outline"
        value={email}
        onChangeText={setEmail}
        placeholder="nama@email.com"
        autoCapitalize="none"
        keyboardType="email-address"
      />

      <AuthField
        label="Kata sandi"
        icon="lock-closed-outline"
        value={password}
        onChangeText={setPassword}
        placeholder="Kata sandi"
        secureTextEntry
      />

      <AuthError message={error} />

      <AuthButton
        title="Masuk"
        loading={submitting}
        onPress={handleSubmit}
      />
    </AuthShell>
  );
}