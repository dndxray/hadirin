import { Redirect } from 'expo-router';
import AppTabs from '@/components/app-tabs';
import { useApp } from '@/context/app-context';
import { useAuth } from '@/context/auth-context';

export default function TabLayout() {
  const { loading, profile } = useAuth();
  const { currentUser } = useApp();

  if (loading) return null;

  if (!currentUser) {
    return <Redirect href="/login" />;
  }

  if (profile?.role === 'aslab') {
    return <Redirect href="/dashboard" />;
  }

  const isAsisten = profile?.role === 'asisten' || profile?.role === 'asprak';
  if (isAsisten && profile?.approvalStatus === 'pending') {
    return <Redirect href="/pending" />;
  }

  return <AppTabs />;
}