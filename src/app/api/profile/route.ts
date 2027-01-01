import { NextResponse } from 'next/server';
import { requireApiRole, PROFILE_PUBLIC_COLUMNS } from '@/lib/auth';
import { toSupabaseAuthPassword } from '@/lib/password';
import { createAdminClient } from '@/lib/supabase/admin';
import { SERVICE_TYPES } from '@/types/database';

export async function GET() {
  const auth = await requireApiRole(['admin', 'coordinator', 'faculty', 'squaddie']);
  if (auth.error) return auth.error;
  return NextResponse.json({ profile: auth.profile });
}

export async function PATCH(request: Request) {
  const auth = await requireApiRole(['admin', 'coordinator', 'faculty', 'squaddie']);
  if (auth.error) return auth.error;
  const { profile } = auth;

  try {
    const body = await request.json();
    const adminClient = createAdminClient();

    const updates: Record<string, unknown> = {};

    if (typeof body.username === 'string') {
      const nextUsername = body.username.trim();
      if (nextUsername.length < 2) {
        return NextResponse.json(
          { error: 'Username must be at least 2 characters.' },
          { status: 400 }
        );
      }

      if (nextUsername.toLowerCase() !== profile.username.trim().toLowerCase()) {
        const escaped = nextUsername.replace(/[%_]/g, '\\$&');
        const { data: existing } = await adminClient
          .from('profiles')
          .select('id, username')
          .ilike('username', escaped);

        const conflict = existing?.find(
          (row) =>
            row.id !== profile.id &&
            row.username.trim().toLowerCase() === nextUsername.toLowerCase()
        );

        if (conflict) {
          return NextResponse.json(
            { error: 'That username is already taken (case-insensitive).' },
            { status: 409 }
          );
        }
      }

      updates.username = nextUsername;
    }

    if (typeof body.password === 'string' && body.password.length > 0) {
      if (body.password.length < 4) {
        return NextResponse.json(
          { error: 'Password must be at least 4 characters.' },
          { status: 400 }
        );
      }
      const { error: pwError } = await adminClient.auth.admin.updateUserById(profile.id, {
        password: toSupabaseAuthPassword(body.password),
      });
      if (pwError) {
        return NextResponse.json(
          { error: pwError.message || 'Failed to update password.' },
          { status: 400 }
        );
      }
    }

    if (profile.role === 'squaddie') {
      if (typeof body.full_name === 'string') {
        updates.full_name = body.full_name.trim() || updates.username || profile.username;
      }
      if (typeof body.phone === 'string') {
        updates.phone = body.phone.trim() || null;
      }
      if (typeof body.bio === 'string') {
        updates.bio = body.bio.trim() || null;
      }
      if (typeof body.department === 'string') {
        updates.department = body.department.trim() || null;
      }
      if (typeof body.preferred_tools === 'string') {
        updates.preferred_tools = body.preferred_tools.trim() || null;
      }
      if (Array.isArray(body.skills)) {
        const validSkills = body.skills.filter((s: unknown): s is string =>
          typeof s === 'string' && (SERVICE_TYPES as readonly string[]).includes(s)
        );
        updates.skills = Array.from(new Set(validSkills));
      }
    }

    if (Object.keys(updates).length > 0) {
      const { data: updated, error: updateErr } = await adminClient
        .from('profiles')
        .update(updates)
        .eq('id', profile.id)
        .select(PROFILE_PUBLIC_COLUMNS)
        .single();

      if (updateErr) {
        return NextResponse.json({ error: updateErr.message }, { status: 400 });
      }

      return NextResponse.json({ profile: updated, passwordUpdated: Boolean(body.password) });
    }

    return NextResponse.json({ profile, passwordUpdated: Boolean(body.password) });
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
}
