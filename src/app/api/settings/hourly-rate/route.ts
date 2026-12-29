import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const auth = await requireApiRole(['coordinator', 'admin']);
  if (auth.error) return auth.error;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('app_settings')
    .select('hourly_rate, updated_at')
    .eq('id', 'default')
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    hourlyRate: data ? Number(data.hourly_rate) : 50,
    updatedAt: data?.updated_at ?? null,
  });
}

export async function PATCH(request: Request) {
  const auth = await requireApiRole(['coordinator']);
  if (auth.error) return auth.error;
  const { profile } = auth;

  try {
    const body = await request.json();
    const rawRate = Number(body?.hourlyRate);

    if (!Number.isFinite(rawRate) || rawRate <= 0) {
      return NextResponse.json(
        { error: 'Hourly salary amount must be a positive number.' },
        { status: 400 }
      );
    }

    const roundedRate = Math.round(rawRate * 100) / 100;
    const supabase = await createClient();

    // Enforced by both server role check and PostgreSQL RLS policy
    const { data, error } = await supabase
      .from('app_settings')
      .update({
        hourly_rate: roundedRate,
        updated_by: profile.id,
      })
      .eq('id', 'default')
      .select('hourly_rate, updated_at')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }

    return NextResponse.json({
      hourlyRate: Number(data.hourly_rate),
      updatedAt: data.updated_at,
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
}
