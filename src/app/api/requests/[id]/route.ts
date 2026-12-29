import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { getTodayISTDateString } from '@/lib/time';

type RequestAction =
  | 'accept'
  | 'reject'
  | 'cancel'
  | 'start'
  | 'submit_completion'
  | 'confirm_completion'
  | 'decline_completion';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(['faculty', 'squaddie']);
  if (auth.error) return auth.error;
  const { profile } = auth;
  const { id } = await context.params;

  try {
    const body = await request.json();
    const action = body?.action as RequestAction;
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';

    const adminClient = createAdminClient();
    const userClient = await createClient();

    const { data: existing, error: fetchErr } = await adminClient
      .from('service_requests')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: 'Service request not found.' }, { status: 404 });
    }

    // Squaddie Actions
    if (profile.role === 'squaddie') {
      if (existing.squaddie_id !== profile.id) {
        return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      }

      if (action === 'accept') {
        const todayIST = getTodayISTDateString();
        const { data: rpcData, error: rpcErr } = await userClient.rpc(
          'accept_service_request',
          { p_request_id: id, p_today_ist: todayIST }
        );

        if (rpcErr) {
          const isOverlap =
            rpcErr.code === '23P01' ||
            rpcErr.message.toLowerCase().includes('no_overlapping');
          const isCancelled = rpcErr.message.toLowerCase().includes('removed by the faculty');
          return NextResponse.json(
            {
              error: isOverlap
                ? 'Time conflict: you already have an overlapping booking for this time range.'
                : rpcErr.message,
            },
            { status: isOverlap || isCancelled ? 409 : 400 }
          );
        }

        return NextResponse.json({ request: rpcData });
      }

      if (action === 'reject') {
        if (existing.status !== 'Pending') {
          return NextResponse.json(
            { error: 'Only Pending requests can be rejected.' },
            { status: 400 }
          );
        }
        if (!reason) {
          return NextResponse.json(
            { error: 'A rejection reason is required.' },
            { status: 400 }
          );
        }

        const { data: updated, error: updErr } = await adminClient
          .from('service_requests')
          .update({
            status: 'Rejected',
            rejection_reason: reason,
          })
          .eq('id', id)
          .select('*')
          .single();

        if (updErr) {
          return NextResponse.json({ error: updErr.message }, { status: 500 });
        }

        await adminClient.from('notifications').insert({
          recipient_id: existing.faculty_id,
          sender_id: profile.id,
          request_id: existing.id,
          type: 'request_rejected',
          title: 'Request Declined Respectfully',
          message: `${profile.full_name || profile.username} could not accept "${existing.title}". Reason: ${reason}`,
        });

        return NextResponse.json({ request: updated });
      }

      if (action === 'start') {
        if (existing.status !== 'Scheduled' && existing.status !== 'Pending Task') {
          return NextResponse.json(
            { error: 'Only Scheduled or Pending Task items can be started.' },
            { status: 400 }
          );
        }

        const { data: updated, error: updErr } = await adminClient
          .from('service_requests')
          .update({
            status: 'In Progress',
            started_at: existing.started_at ?? new Date().toISOString(),
          })
          .eq('id', id)
          .select('*')
          .single();

        if (updErr) {
          return NextResponse.json({ error: updErr.message }, { status: 500 });
        }

        return NextResponse.json({ request: updated });
      }

      if (action === 'submit_completion') {
        if (existing.status !== 'In Progress') {
          return NextResponse.json(
            { error: 'Only In Progress tasks can be marked as Completed.' },
            { status: 400 }
          );
        }

        const { data: updated, error: updErr } = await adminClient
          .from('service_requests')
          .update({
            status: 'Awaiting Confirmation',
            completed_submitted_at: new Date().toISOString(),
          })
          .eq('id', id)
          .select('*')
          .single();

        if (updErr) {
          return NextResponse.json({ error: updErr.message }, { status: 500 });
        }

        const squaddieName = profile.full_name || profile.username;
        await adminClient.from('notifications').insert({
          recipient_id: existing.faculty_id,
          sender_id: profile.id,
          request_id: existing.id,
          type: 'completion_pending',
          title: `Confirmation of Work Completion from ${squaddieName}`,
          message: `Confirmation of Work Completion from ${squaddieName} for "${existing.title}". Please confirm or decline.`,
        });

        return NextResponse.json({ request: updated });
      }

      return NextResponse.json({ error: 'Invalid action for Squaddie.' }, { status: 400 });
    }

    // Faculty Actions
    if (profile.role === 'faculty') {
      if (existing.faculty_id !== profile.id) {
        return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      }

      if (action === 'cancel') {
        const { data: rpcData, error: rpcErr } = await userClient.rpc(
          'cancel_service_request',
          { p_request_id: id }
        );

        if (rpcErr) {
          const isConflict =
            rpcErr.message.toLowerCase().includes('already accepted') ||
            rpcErr.message.toLowerCase().includes('already been removed');
          return NextResponse.json(
            { error: rpcErr.message },
            { status: isConflict ? 409 : 400 }
          );
        }

        return NextResponse.json({ request: rpcData });
      }

      if (action === 'confirm_completion') {
        const { data: rpcData, error: rpcErr } = await userClient.rpc(
          'confirm_service_completion',
          { p_request_id: id }
        );

        if (rpcErr) {
          return NextResponse.json({ error: rpcErr.message }, { status: 400 });
        }

        return NextResponse.json({ request: rpcData });
      }

      if (action === 'decline_completion') {
        if (existing.status !== 'Awaiting Confirmation') {
          return NextResponse.json(
            { error: 'Only Awaiting Confirmation tasks can be declined.' },
            { status: 400 }
          );
        }
        if (!reason) {
          return NextResponse.json(
            { error: 'Please provide a reason when marking Not Completed.' },
            { status: 400 }
          );
        }

        const { data: updated, error: updErr } = await adminClient
          .from('service_requests')
          .update({
            status: 'In Progress',
            decline_reason: reason,
          })
          .eq('id', id)
          .select('*')
          .single();

        if (updErr) {
          return NextResponse.json({ error: updErr.message }, { status: 500 });
        }

        const facultyName = profile.full_name || profile.username;
        await adminClient.from('notifications').insert({
          recipient_id: existing.squaddie_id,
          sender_id: profile.id,
          request_id: existing.id,
          type: 'completion_declined',
          title: 'Work Returned to In Progress',
          message: `${facultyName} marked "${existing.title}" as Not Completed. Reason: ${reason}`,
        });

        return NextResponse.json({ request: updated });
      }

      return NextResponse.json({ error: 'Invalid action for Faculty.' }, { status: 400 });
    }

    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
}
