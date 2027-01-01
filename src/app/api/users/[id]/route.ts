import { NextResponse } from 'next/server';
import { PROFILE_PUBLIC_COLUMNS, requireApiRole } from '@/lib/auth';
import { toSupabaseAuthPassword } from '@/lib/password';
import { createAdminClient } from '@/lib/supabase/admin';
import { SERVICE_TYPES, UserRole } from '@/types/database';

const ADMIN_MANAGED_ROLES: UserRole[] = ['squaddie', 'faculty', 'coordinator'];
const UNFINISHED_STATUSES = [
  'Pending',
  'Scheduled',
  'Pending Task',
  'In Progress',
  'Awaiting Confirmation',
];

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(['admin', 'coordinator']);
  if (auth.error) return auth.error;
  const { profile: actor } = auth;
  const { id } = await context.params;

  const adminClient = createAdminClient();
  if (actor.role === 'coordinator') {
    const { data: target } = await adminClient
      .from('profiles')
      .select('role')
      .eq('id', id)
      .single();
    if (!target || target.role !== 'faculty') {
      return NextResponse.json(
        { error: 'Co-Ordinator can only inspect Faculty accounts.' },
        { status: 403 }
      );
    }
  }

  const { count, error } = await adminClient
    .from('service_requests')
    .select('id', { count: 'exact', head: true })
    .or(`faculty_id.eq.${id},squaddie_id.eq.${id}`)
    .in('status', UNFINISHED_STATUSES);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ unfinishedTaskCount: count ?? 0 });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(['admin', 'coordinator']);
  if (auth.error) return auth.error;
  const { profile: actor } = auth;
  const { id } = await context.params;

  const adminClient = createAdminClient();
  const { data: target, error: targetErr } = await adminClient
    .from('profiles')
    .select(PROFILE_PUBLIC_COLUMNS)
    .eq('id', id)
    .single();

  if (targetErr || !target) {
    return NextResponse.json({ error: 'User not found.' }, { status: 404 });
  }

  if (actor.role === 'coordinator' && target.role !== 'faculty') {
    return NextResponse.json(
      { error: 'Co-Ordinator can only manage Faculty accounts.' },
      { status: 403 }
    );
  }

  if (actor.role === 'admin' && !ADMIN_MANAGED_ROLES.includes(target.role as UserRole)) {
    return NextResponse.json(
      { error: 'Cannot modify Admin accounts from Users Management.' },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const updates: Record<string, unknown> = {};

    if (typeof body.username === 'string') {
      const nextUsername = body.username.trim();
      if (nextUsername.length < 2) {
        return NextResponse.json(
          { error: 'Username must be at least 2 characters.' },
          { status: 400 }
        );
      }

      if (nextUsername.toLowerCase() !== target.username.trim().toLowerCase()) {
        const escaped = nextUsername.replace(/[%_]/g, '\\$&');
        const { data: existing } = await adminClient
          .from('profiles')
          .select('id, username')
          .ilike('username', escaped);

        const conflict = existing?.find(
          (u) => u.id !== id && u.username.trim().toLowerCase() === nextUsername.toLowerCase()
        );
        if (conflict) {
          return NextResponse.json(
            { error: 'Username already exists (case-insensitive).' },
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
      const { error: pwErr } = await adminClient.auth.admin.updateUserById(id, {
        password: toSupabaseAuthPassword(body.password),
      });
      if (pwErr) {
        return NextResponse.json({ error: pwErr.message }, { status: 400 });
      }
    }

    if (typeof body.dno === 'string') {
      updates.dno = body.dno.trim() || null;
    }

    if (typeof body.department === 'string') {
      updates.department = body.department.trim() || null;
    }

    if (target.role === 'squaddie' && body.phone !== undefined) {
      const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
      if (!/^[6-9]\d{9}$/.test(phone)) {
        return NextResponse.json(
          { error: 'Please enter a valid 10-digit Indian mobile number for the Squaddie.' },
          { status: 400 }
        );
      }
      updates.phone = phone;
    }

    if (actor.role === 'coordinator' && typeof body.is_active === 'boolean') {
      updates.is_active = body.is_active;
    }

    if (Array.isArray(body.skills) && target.role === 'squaddie') {
      updates.skills = body.skills.filter((s: unknown): s is string =>
        typeof s === 'string' && (SERVICE_TYPES as readonly string[]).includes(s)
      );
    }

    if (Object.keys(updates).length > 0) {
      const { data: updated, error: updateErr } = await adminClient
        .from('profiles')
        .update(updates)
        .eq('id', id)
        .select(PROFILE_PUBLIC_COLUMNS)
        .single();

      if (updateErr) {
        return NextResponse.json({ error: updateErr.message }, { status: 400 });
      }
      return NextResponse.json({ user: updated });
    }

    return NextResponse.json({ user: target });
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(['admin', 'coordinator']);
  if (auth.error) return auth.error;
  const { profile: actor } = auth;
  const { id } = await context.params;

  if (id === actor.id) {
    return NextResponse.json(
      { error: 'You cannot delete your own account.' },
      { status: 400 }
    );
  }

  const adminClient = createAdminClient();
  const { data: target, error: targetErr } = await adminClient
    .from('profiles')
    .select('id, username, role')
    .eq('id', id)
    .single();

  if (targetErr || !target) {
    return NextResponse.json({ error: 'User not found.' }, { status: 404 });
  }

  if (actor.role === 'coordinator' && target.role !== 'faculty') {
    return NextResponse.json(
      { error: 'Co-Ordinator can only delete Faculty accounts.' },
      { status: 403 }
    );
  }

  if (actor.role === 'admin' && !ADMIN_MANAGED_ROLES.includes(target.role as UserRole)) {
    return NextResponse.json(
      { error: 'Cannot delete Admin accounts.' },
      { status: 403 }
    );
  }

  // 1. Cancel any pending or unfinished tasks and notify the other person
  const { data: unfinishedTasks } = await adminClient
    .from('service_requests')
    .select('id, title, faculty_id, squaddie_id')
    .or(`faculty_id.eq.${id},squaddie_id.eq.${id}`)
    .in('status', UNFINISHED_STATUSES);

  if (unfinishedTasks && unfinishedTasks.length > 0) {
    const taskIds = unfinishedTasks.map((t) => t.id);
    await adminClient
      .from('service_requests')
      .update({
        status: 'Cancelled',
        cancelled_at: new Date().toISOString(),
      })
      .in('id', taskIds);

    const notifs = unfinishedTasks
      .map((t) => {
        const otherId = t.faculty_id === id ? t.squaddie_id : t.faculty_id;
        if (!otherId || otherId === id) return null;
        return {
          recipient_id: otherId,
          sender_id: actor.id,
          request_id: t.id,
          type: 'request_cancelled',
          title: 'Task Cancelled',
          message: `"${t.title}" was cancelled because ${target.username}'s account was removed.`,
        };
      })
      .filter((n): n is NonNullable<typeof n> => n !== null);

    if (notifs.length > 0) {
      await adminClient.from('notifications').insert(notifs);
    }
  }

  // 2. Remove from active_sessions so Admin Dashboard live count drops immediately
  try {
    await adminClient.from('active_sessions').delete().eq('user_id', id);
  } catch {
    // Ignore if migration 0003 not yet applied
  }

  // 3. Soft-delete profile (keeps past attendance, task, payroll, and report records with name)
  const deletePayload: Record<string, unknown> = {
    is_active: false,
    is_deleted: true,
    deleted_at: new Date().toISOString(),
  };

  let { error: delErr } = await adminClient
    .from('profiles')
    .update(deletePayload)
    .eq('id', id);

  // Fallback if migration 0003 columns are not yet added
  if (delErr && delErr.message.includes('is_deleted')) {
    const fallback = await adminClient
      .from('profiles')
      .update({ is_active: false })
      .eq('id', id);
    delErr = fallback.error;
  }

  if (delErr) {
    return NextResponse.json({ error: delErr.message }, { status: 500 });
  }

  // 4. Ban Supabase Auth user so they can no longer log in and existing sessions fail
  await adminClient.auth.admin.updateUserById(id, {
    ban_duration: '876000h',
  });

  return NextResponse.json({
    deleted: true,
    cancelledTasks: unfinishedTasks?.length ?? 0,
  });
}
