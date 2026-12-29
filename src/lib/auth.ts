import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { Profile, ROLE_HOME_PATH, UserRole } from '@/types/database';

export const PROFILE_PUBLIC_COLUMNS =
  'id, username, role, full_name, dno, department, phone, bio, skills, preferred_tools, is_active, created_at, updated_at';

export async function getCurrentUserProfile(): Promise<Profile | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile, error } = await supabase
    .from('profiles')
    .select(PROFILE_PUBLIC_COLUMNS)
    .eq('id', user.id)
    .single();

  if (error || !profile || !profile.is_active) {
    return null;
  }

  return profile as Profile;
}

export async function requireRole(allowedRoles: UserRole[]): Promise<Profile> {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    redirect('/login');
  }
  if (!allowedRoles.includes(profile.role)) {
    redirect(ROLE_HOME_PATH[profile.role]);
  }
  return profile;
}

export async function requireApiRole(allowedRoles: UserRole[]): Promise<
  | { profile: Profile; error?: never }
  | { profile?: never; error: Response }
> {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return {
      error: Response.json({ error: 'Authentication required' }, { status: 401 }),
    };
  }
  if (!allowedRoles.includes(profile.role)) {
    return {
      error: Response.json({ error: 'Forbidden for your role' }, { status: 403 }),
    };
  }
  return { profile };
}
