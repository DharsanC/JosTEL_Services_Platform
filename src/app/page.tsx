import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUserProfile } from '@/lib/auth';
import { ROLE_HOME_PATH } from '@/types/database';

async function HomeRedirect() {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    redirect('/login');
  }
  redirect(ROLE_HOME_PATH[profile.role]);
  return null;
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Redirecting...</div>}>
      <HomeRedirect />
    </Suspense>
  );
}
