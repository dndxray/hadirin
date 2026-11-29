import { Redirect } from 'expo-router';

import AppTabs from '@/components/app-tabs';
import { useAuth } from '@/context/auth-context';

export default function AslabLayout() {
  const { profile, loading } = useAuth();

  if (loading) return null;
  if (!profile) return <Redirect href="/login" />;
  if (profile.role !== 'aslab') return <Redirect href="/home" />;

  return <AppTabs />;
}