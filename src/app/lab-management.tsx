import { Redirect } from 'expo-router';

import { useAuth } from '@/context/auth-context';
import { hasRole } from '@/utils/roles';

export default function LabManagementRoute() {
  const { profile, loading } = useAuth();

  if (loading) return null;
  if (!profile) return <Redirect href="/login" />;
  if (!hasRole(profile, 'asisten')) return <Redirect href="/home" />;

  return <Redirect href="/maps" />;
}