import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { PROFILE_PUBLIC_COLUMNS, requireApiRole } from '@/lib/auth';
import { toSupabaseAuthPassword } from '@/lib/password';
import { createAdminClient } from '@/lib/supabase/admin';
import { SERVICE_TYPES, UserRole } from '@/types/database';

const ADMIN_CREATABLE_ROLES: UserRole[] = ['squaddie', 'faculty', 'coordinator'];

export async function GET(request: Request) {
  const auth = await requireApiRole(['admin', 'coordinator']);
  if (auth.error) return auth.error;
  const { profile } = auth;

  const { searchParams } = new URL(request.url);
  const search = (searchParams.get('search') ?? '').trim();
  const roleFilter = (searchParams.get('role') ?? 'all').trim();
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);
  const pageSize = Math.min(50, Math.max(5, Number(searchParams.get('pageSize') ?? '15') || 15));

  const adminClient = createAdminClient();
  let query = adminClient
    .from('profiles')
    .select(PROFILE_PUBLIC_COLUMNS, { count: 'exact' })
    .order('created_at', { ascending: false });

  if (profile.role === 'coordinator') {
    query = query.eq('role', 'faculty').eq('is_active', true);
  } else {
    query = query.eq('is_active', true);
    if (roleFilter !== 'all') {
      query = query.eq('role', roleFilter);
    } else {
      query = query.in('role', ADMIN_CREATABLE_ROLES);
    }
  }

  if (search) {
    const escaped = search.replace(/[%_]/g, '\\$&');
    query = query.or(
      `username.ilike.%${escaped}%,department.ilike.%${escaped}%,dno.ilike.%${escaped}%`
    );
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const { data, count, error } = await query.range(from, to);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    users: data ?? [],
    total: count ?? 0,
    page,
    pageSize,
  });
}

export async function POST(request: Request) {
  const auth = await requireApiRole(['admin', 'coordinator']);
  if (auth.error) return auth.error;
  const { profile } = auth;

  try {
    const body = await request.json();
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const requestedRole = typeof body.role === 'string' ? (body.role as UserRole) : 'faculty';
    const dno = typeof body.dno === 'string' ? body.dno.trim() : '';
    const department = typeof body.department === 'string' ? body.department.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const skills = Array.isArray(body.skills)
      ? body.skills.filter((s: unknown): s is string =>
          typeof s === 'string' && (SERVICE_TYPES as readonly string[]).includes(s)
        )
      : [];

    if (username.length < 2) {
      return NextResponse.json(
        { error: 'Username must be at least 2 characters.' },
        { status: 400 }
      );
    }

    if (password.length < 4) {
      return NextResponse.json(
        { error: 'Password must be at least 4 characters.' },
        { status: 400 }
      );
    }

    if (profile.role === 'coordinator' && requestedRole !== 'faculty') {
      return NextResponse.json(
        { error: 'Co-Ordinator can only create Faculty accounts.' },
        { status: 403 }
      );
    }

    if (profile.role === 'admin' && !ADMIN_CREATABLE_ROLES.includes(requestedRole)) {
      return NextResponse.json(
        { error: 'Invalid category. Allowed: Squaddie, Faculty, Co-Ordinator.' },
        { status: 400 }
      );
    }

    if (requestedRole === 'squaddie' && (!dno || !department)) {
      return NextResponse.json(
        { error: 'DNO and Department are required for Squaddies.' },
        { status: 400 }
      );
    }

    if (requestedRole === 'squaddie' && !/^[6-9]\d{9}$/.test(phone)) {
      return NextResponse.json(
        { error: 'Please enter a valid 10-digit Indian mobile number for the Squaddie.' },
        { status: 400 }
      );
    }

    if (requestedRole === 'faculty' && !department) {
      return NextResponse.json(
        { error: 'Department is required for Faculty.' },
        { status: 400 }
      );
    }

    const adminClient = createAdminClient();
    const escaped = username.replace(/[%_]/g, '\\$&');
    const { data: existing } = await adminClient
      .from('profiles')
      .select('id, username')
      .ilike('username', escaped);

    const conflict = existing?.find(
      (u) => u.username.trim().toLowerCase() === username.toLowerCase()
    );
    if (conflict) {
      return NextResponse.json(
        { error: 'A user with that username already exists (case-insensitive).' },
        { status: 409 }
      );
    }

    const internalEmail = `u_${crypto.randomUUID()}@jostel.local`;
    const { data: createdAuth, error: authErr } = await adminClient.auth.admin.createUser({
      email: internalEmail,
      password: toSupabaseAuthPassword(password),
      email_confirm: true,
      user_metadata: { role: requestedRole, username },
    });

    if (authErr || !createdAuth?.user) {
      return NextResponse.json(
        { error: authErr?.message || 'Failed to create auth user.' },
        { status: 400 }
      );
    }

    const { data: createdProfile, error: profErr } = await adminClient
      .from('profiles')
      .insert({
        id: createdAuth.user.id,
        username,
        internal_email: internalEmail,
        role: requestedRole,
        full_name: username,
        dno: requestedRole === 'squaddie' ? dno : null,
        department:
          requestedRole === 'squaddie' || requestedRole === 'faculty'
            ? department
            : department || null,
        phone: requestedRole === 'squaddie' ? phone : null,
        skills: requestedRole === 'squaddie' ? skills : [],
        is_active: true,
      })
      .select(PROFILE_PUBLIC_COLUMNS)
      .single();

    if (profErr) {
      await adminClient.auth.admin.deleteUser(createdAuth.user.id);
      return NextResponse.json({ error: profErr.message }, { status: 400 });
    }

    return NextResponse.json({ user: createdProfile }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
}
