import { NextResponse } from 'next/server';
import { toSupabaseAuthPassword } from '@/lib/password';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { ROLE_HOME_PATH, UserRole } from '@/types/database';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rawUsername = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!rawUsername || !password) {
      return NextResponse.json(
        { error: 'Username and password are required.' },
        { status: 400 }
      );
    }

    const adminClient = createAdminClient();
    const escaped = rawUsername.replace(/[%_]/g, '\\$&');
    const { data: candidates, error: lookupError } = await adminClient
      .from('profiles')
      .select('id, username, internal_email, role, is_active')
      .ilike('username', escaped);

    if (lookupError) {
      return NextResponse.json(
        { error: 'Unable to verify account right now.' },
        { status: 500 }
      );
    }

    const matched = candidates?.find(
      (c) => c.username.trim().toLowerCase() === rawUsername.toLowerCase()
    );

    if (!matched) {
      return NextResponse.json(
        { error: 'Invalid username or password.' },
        { status: 401 }
      );
    }

    if (!matched.is_active) {
      return NextResponse.json(
        { error: 'This account has been deactivated. Contact an Administrator.' },
        { status: 403 }
      );
    }

    const supabase = await createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: matched.internal_email,
      password: toSupabaseAuthPassword(password),
    });

    if (signInError) {
      return NextResponse.json(
        { error: 'Invalid username or password.' },
        { status: 401 }
      );
    }

    const role = matched.role as UserRole;
    try {
      await adminClient.from('active_sessions').upsert(
        {
          user_id: matched.id,
          role,
          last_seen_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
    } catch {
      // Ignore if migration 0003 is not yet applied
    }

    return NextResponse.json({
      role,
      username: matched.username,
      redirectTo: ROLE_HOME_PATH[role],
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
}
