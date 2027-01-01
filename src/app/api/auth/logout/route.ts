import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    try {
      const adminClient = createAdminClient();
      await adminClient.from('active_sessions').delete().eq('user_id', user.id);
    } catch {
      // Ignore if migration 0003 is not yet applied
    }
  }

  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
