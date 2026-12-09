import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAvatarSignedUrl } from '@/services/profileService';
import AppShell from '@/components/layout/AppShell';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

async function AuthenticatedShell({ children }) {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  const avatarUrl = profile?.avatar_url
    ? await getAvatarSignedUrl(supabase, profile.avatar_url)
    : null;

  return (
    <AppShell user={user} profile={profile} avatarUrl={avatarUrl}>
      {children}
    </AppShell>
  );
}

export default function ProtectedAppLayout({ children }) {
  return (
    <Suspense fallback={<LoadingSpinner fullScreen label="Loading SavingsBuddy..." />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
