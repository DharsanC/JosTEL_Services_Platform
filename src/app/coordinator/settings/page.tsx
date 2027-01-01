import { CoordinatorSettingsClient } from '@/components/CoordinatorSettingsClient';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export default async function CoordinatorSettingsPage() {
  const profile = await requireRole(['coordinator']);
  const supabase = await createClient();
  const { data } = await supabase
    .from('app_settings')
    .select('hourly_rate')
    .eq('id', 'default')
    .maybeSingle();

  const hourlyRate = data ? Number(data.hourly_rate) : 50;

  return (
    <CoordinatorSettingsClient
      initialProfile={profile}
      initialHourlyRate={hourlyRate}
    />
  );
}
