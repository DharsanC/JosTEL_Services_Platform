import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvLocal();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment or .env.local');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function formatISTDate(offsetDays = 0) {
  const now = new Date();
  const istNow = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  istNow.setUTCDate(istNow.getUTCDate() + offsetDays);
  return istNow.toISOString().slice(0, 10);
}

function istTimestamp(offsetDays, hour, minute) {
  const dateStr = formatISTDate(offsetDays);
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `${dateStr}T${hh}:${mm}:00+05:30`;
}

function toSupabaseAuthPassword(password) {
  return password.length < 6 ? `${password}#jostel_pad` : password;
}

async function ensureUser(spec) {
  const { data: existingList } = await supabase
    .from('profiles')
    .select('id, username, internal_email, role')
    .ilike('username', spec.username);

  const existing = existingList?.find(
    (p) => p.username.trim().toLowerCase() === spec.username.trim().toLowerCase()
  );

  if (existing) {
    // Ensure password & metadata match seed state
    await supabase.auth.admin.updateUserById(existing.id, {
      password: toSupabaseAuthPassword(spec.password),
      user_metadata: { role: spec.role, username: spec.username },
    });
    await supabase
      .from('profiles')
      .update({
        role: spec.role,
        full_name: spec.full_name ?? spec.username,
        dno: spec.dno ?? null,
        department: spec.department ?? null,
        phone: spec.phone ?? null,
        bio: spec.bio ?? null,
        skills: spec.skills ?? [],
        preferred_tools: spec.preferred_tools ?? null,
        is_active: true,
      })
      .eq('id', existing.id);
    return existing.id;
  }

  const internalEmail = `u_${crypto.randomUUID()}@jostel.local`;
  const { data: authData, error: authErr } = await supabase.auth.admin.createUser({
    email: internalEmail,
    password: toSupabaseAuthPassword(spec.password),
    email_confirm: true,
    user_metadata: { role: spec.role, username: spec.username },
  });

  if (authErr || !authData?.user) {
    throw new Error(`Failed creating auth user ${spec.username}: ${authErr?.message}`);
  }

  const { error: profErr } = await supabase.from('profiles').insert({
    id: authData.user.id,
    username: spec.username,
    internal_email: internalEmail,
    role: spec.role,
    full_name: spec.full_name ?? spec.username,
    dno: spec.dno ?? null,
    department: spec.department ?? null,
    phone: spec.phone ?? null,
    bio: spec.bio ?? null,
    skills: spec.skills ?? [],
    preferred_tools: spec.preferred_tools ?? null,
    is_active: true,
  });

  if (profErr) {
    throw new Error(`Failed inserting profile ${spec.username}: ${profErr.message}`);
  }

  return authData.user.id;
}

async function main() {
  console.log('Seeding JosTEL database...');

  const users = [
    // Core required test accounts
    {
      username: 'Dharsan',
      password: 'dn@1221',
      role: 'admin',
      full_name: 'Dharsan',
      department: 'JosTEL Administration',
    },
    {
      username: 'George Roy',
      password: 'g2r2@1234',
      role: 'coordinator',
      full_name: 'George Roy',
      department: 'JosTEL Coordination',
    },
    {
      username: 'George',
      password: 'g2r2@123',
      role: 'faculty',
      full_name: 'Dr. George',
      department: 'Computer Science',
    },
    {
      username: 'Dn',
      password: 'dn@12',
      role: 'squaddie',
      full_name: 'Dn',
      dno: '23UCS101',
      department: 'Computer Science',
      phone: '+91 98765 43210',
      bio: 'Final-year CS student specializing in video production and interactive simulations.',
      skills: ['Video Editing', 'Simulation'],
      preferred_tools: 'Premiere Pro / DaVinci Resolve / MATLAB',
    },
    // Extra Squaddies
    {
      username: 'Deva',
      password: 'Password@123',
      role: 'squaddie',
      full_name: 'Deva',
      dno: '23UCS102',
      department: 'Computer Science',
      skills: ['Video Editing', 'Poster Making'],
      preferred_tools: 'Premiere Pro / Photoshop',
    },
    {
      username: 'Arun',
      password: 'Password@123',
      role: 'squaddie',
      full_name: 'Arun',
      dno: '23UVC103',
      department: 'Visual Communication',
      skills: ['Video Editing', 'Audio Editing'],
      preferred_tools: 'DaVinci Resolve / Audition',
    },
    {
      username: 'Guru',
      password: 'Password@123',
      role: 'squaddie',
      full_name: 'Guru',
      dno: '23UPH104',
      department: 'Physics',
      skills: ['Audio Editing', 'Simulation'],
      preferred_tools: 'Audacity / Blender / PhET',
    },
    {
      username: 'Guna',
      password: 'Password@123',
      role: 'squaddie',
      full_name: 'Guna',
      dno: '23UVC105',
      department: 'Visual Communication',
      skills: ['Poster Making', 'Video Editing'],
      preferred_tools: 'Illustrator / Canva / After Effects',
    },
    {
      username: 'Tiru',
      password: 'Password@123',
      role: 'squaddie',
      full_name: 'Tiru',
      dno: '23UEL106',
      department: 'Electronics',
      skills: ['Simulation'],
      preferred_tools: 'Simulink / Proteus',
    },
    {
      username: 'Leo',
      password: 'Password@123',
      role: 'squaddie',
      full_name: 'Leo',
      dno: '23UMA107',
      department: 'Mathematics',
      skills: ['Poster Making', 'Audio Editing'],
      preferred_tools: 'Figma / Audacity',
    },
    {
      username: 'Mike',
      password: 'Password@123',
      role: 'squaddie',
      full_name: 'Mike',
      dno: '23UEN108',
      department: 'English',
      skills: ['Audio Editing', 'Poster Making'],
      preferred_tools: 'Reaper / Illustrator',
    },
    {
      username: 'Akash',
      password: 'Password@123',
      role: 'squaddie',
      full_name: 'Akash',
      dno: '23UCS109',
      department: 'Computer Science',
      skills: ['Video Editing', 'Simulation', 'Poster Making'],
      preferred_tools: 'DaVinci Resolve / Unity / Figma',
    },
    // Extra Faculty
    {
      username: 'Prof. Mary',
      password: 'Password@123',
      role: 'faculty',
      full_name: 'Prof. Mary',
      department: 'English',
    },
    {
      username: 'Dr. Aris',
      password: 'Password@123',
      role: 'faculty',
      full_name: 'Dr. Aris',
      department: 'Physics',
    },
    {
      username: 'Prof. Sarah',
      password: 'Password@123',
      role: 'faculty',
      full_name: 'Prof. Sarah',
      department: 'Visual Communication',
    },
    {
      username: 'Dr. Charles',
      password: 'Password@123',
      role: 'faculty',
      full_name: 'Dr. Charles',
      department: 'Electronics',
    },
    {
      username: 'Prof. Ram',
      password: 'Password@123',
      role: 'faculty',
      full_name: 'Prof. Ram',
      department: 'Mathematics',
    },
    {
      username: 'Dr. Kavitha',
      password: 'Password@123',
      role: 'faculty',
      full_name: 'Dr. Kavitha',
      department: 'Commerce',
    },
  ];

  const ids = {};
  for (const u of users) {
    ids[u.username] = await ensureUser(u);
  }
  console.log(`Ensured ${Object.keys(ids).length} user accounts.`);

  const today = formatISTDate(0);
  const yesterday = formatISTDate(-1);
  const twoDaysAgo = formatISTDate(-2);
  const tomorrow = formatISTDate(1);
  const inTwoDays = formatISTDate(2);

  // Seed Attendance Logs (Present, Late, Absent)
  const attendanceSeed = [
    // Today: some checked in (available for Booking System), one Late, one Absent
    {
      squaddie_id: ids['Deva'],
      attendance_date: today,
      shift: 'Shift 1',
      check_in_at: istTimestamp(0, 9, 55),
      check_out_at: null,
      total_hours: null,
      status: 'Present',
    },
    {
      squaddie_id: ids['Arun'],
      attendance_date: today,
      shift: 'Shift 1',
      check_in_at: istTimestamp(0, 10, 14),
      check_out_at: null,
      total_hours: null,
      status: 'Late',
    },
    {
      squaddie_id: ids['Guru'],
      attendance_date: today,
      shift: 'Shift 2',
      check_in_at: istTimestamp(0, 13, 58),
      check_out_at: null,
      total_hours: null,
      status: 'Present',
    },
    {
      squaddie_id: ids['Tiru'],
      attendance_date: today,
      shift: 'Shift 2',
      check_in_at: istTimestamp(0, 14, 12),
      check_out_at: null,
      total_hours: null,
      status: 'Late',
    },
    {
      squaddie_id: ids['Akash'],
      attendance_date: today,
      shift: 'Shift 1',
      check_in_at: istTimestamp(0, 9, 50),
      check_out_at: null,
      total_hours: null,
      status: 'Present',
    },
    {
      squaddie_id: ids['Mike'],
      attendance_date: today,
      shift: null,
      check_in_at: null,
      check_out_at: null,
      total_hours: 0,
      status: 'Absent',
      notes: 'Submitted absence permission',
    },
    // Yesterday
    {
      squaddie_id: ids['Dn'],
      attendance_date: yesterday,
      shift: 'Shift 1',
      check_in_at: istTimestamp(-1, 9, 58),
      check_out_at: istTimestamp(-1, 13, 0),
      total_hours: 3.03,
      status: 'Present',
    },
    {
      squaddie_id: ids['Guru'],
      attendance_date: yesterday,
      shift: 'Shift 2',
      check_in_at: istTimestamp(-1, 14, 10),
      check_out_at: istTimestamp(-1, 17, 5),
      total_hours: 2.92,
      status: 'Late',
    },
    {
      squaddie_id: ids['Leo'],
      attendance_date: yesterday,
      shift: null,
      check_in_at: null,
      check_out_at: null,
      total_hours: 0,
      status: 'Absent',
    },
    // Two days ago
    {
      squaddie_id: ids['Dn'],
      attendance_date: twoDaysAgo,
      shift: 'Shift 2',
      check_in_at: istTimestamp(-2, 13, 55),
      check_out_at: istTimestamp(-2, 17, 0),
      total_hours: 3.08,
      status: 'Present',
    },
  ];

  for (const row of attendanceSeed) {
    await supabase
      .from('attendance_logs')
      .upsert(row, { onConflict: 'squaddie_id,attendance_date' });
  }
  console.log('Seeded attendance logs.');

  // Seed Absence Requests (only if empty)
  const { count: absenceCount } = await supabase
    .from('absence_requests')
    .select('id', { count: 'exact', head: true });

  if (!absenceCount) {
    await supabase.from('absence_requests').insert([
      {
        squaddie_id: ids['Mike'],
        absence_date: today,
        reason: 'Attending inter-collegiate debate competition on behalf of English department.',
        status: 'Submitted',
      },
      {
        squaddie_id: ids['Leo'],
        absence_date: yesterday,
        reason: 'Medical appointment in the afternoon session.',
        status: 'Acknowledged',
      },
    ]);
    console.log('Seeded absence requests.');
  }

  // Seed Service Requests in every status (only if empty)
  const { count: reqCount } = await supabase
    .from('service_requests')
    .select('id', { count: 'exact', head: true });

  if (!reqCount) {
    const requestsToInsert = [
      // Pending
      {
        faculty_id: ids['George'],
        squaddie_id: ids['Dn'],
        service_type: 'Video Editing',
        title: 'Data Structures Lecture Recording Edit',
        required_skill: 'Premiere Pro / DaVinci',
        description: 'Trim intro/outro, add chapter markers, and normalize lecture audio.',
        request_date: today,
        start_time: '15:00:00',
        end_time: '16:30:00',
        status: 'Pending',
      },
      {
        faculty_id: ids['Prof. Mary'],
        squaddie_id: ids['Deva'],
        service_type: 'Poster Making',
        title: 'Literary Fest Keynote Poster',
        required_skill: 'Photoshop / Illustrator',
        description: 'Create A3 portrait poster with college branding and QR registration.',
        request_date: tomorrow,
        start_time: '10:30:00',
        end_time: '12:00:00',
        status: 'Pending',
      },
      // Rejected
      {
        faculty_id: ids['Dr. Charles'],
        squaddie_id: ids['Dn'],
        service_type: 'Simulation',
        title: 'Digital Logic Lab Animation',
        required_skill: 'MATLAB / Simulink',
        description: 'Animate 4-bit synchronous counter timing diagram.',
        request_date: today,
        start_time: '10:00:00',
        end_time: '11:30:00',
        status: 'Rejected',
        rejection_reason: 'I have an internal practical exam during the morning slot.',
      },
      // Scheduled (future date)
      {
        faculty_id: ids['Dr. Aris'],
        squaddie_id: ids['Tiru'],
        service_type: 'Simulation',
        title: 'Wave Optics Interference Simulation',
        required_skill: 'PhET / Python',
        description: 'Interactive double-slit interference parameter visualizer.',
        request_date: inTwoDays,
        start_time: '10:00:00',
        end_time: '12:00:00',
        status: 'Scheduled',
        accepted_at: new Date().toISOString(),
      },
      // Pending Task (today, accepted, not started)
      {
        faculty_id: ids['Prof. Sarah'],
        squaddie_id: ids['Arun'],
        service_type: 'Video Editing',
        title: 'Media Studies Documentary Rough Cut',
        required_skill: 'DaVinci Resolve',
        description: 'Assemble 12-minute interview footage with lower-third titles.',
        request_date: today,
        start_time: '14:00:00',
        end_time: '16:00:00',
        status: 'Pending Task',
        accepted_at: new Date().toISOString(),
      },
      // In Progress
      {
        faculty_id: ids['George'],
        squaddie_id: ids['Akash'],
        service_type: 'Poster Making',
        title: 'AI Workshop Flyer',
        required_skill: 'Figma / Illustrator',
        description: 'Design social media and noticeboard flyer for Friday AI workshop.',
        request_date: today,
        start_time: '10:30:00',
        end_time: '12:30:00',
        status: 'In Progress',
        accepted_at: new Date().toISOString(),
        started_at: new Date().toISOString(),
      },
      // Awaiting Confirmation
      {
        faculty_id: ids['Dr. Kavitha'],
        squaddie_id: ids['Guru'],
        service_type: 'Audio Editing',
        title: 'Commerce Podcast Episode 4',
        required_skill: 'Audacity / Audition',
        description: 'Remove background hum and master voice track to -16 LUFS.',
        request_date: today,
        start_time: '14:00:00',
        end_time: '15:30:00',
        status: 'Awaiting Confirmation',
        accepted_at: new Date().toISOString(),
        started_at: new Date().toISOString(),
        completed_submitted_at: new Date().toISOString(),
      },
      // Completed (with Payroll records)
      {
        faculty_id: ids['George'],
        squaddie_id: ids['Dn'],
        service_type: 'Video Editing',
        title: 'Operating Systems Lab Walkthrough',
        required_skill: 'Premiere Pro',
        description: 'Screen recording cleanup and captioning for OS scheduling lab.',
        request_date: yesterday,
        start_time: '10:00:00',
        end_time: '12:00:00',
        status: 'Completed',
        accepted_at: istTimestamp(-1, 9, 59),
        started_at: istTimestamp(-1, 10, 0),
        completed_submitted_at: istTimestamp(-1, 12, 0),
        confirmed_at: istTimestamp(-1, 12, 15),
      },
      {
        faculty_id: ids['Prof. Ram'],
        squaddie_id: ids['Guru'],
        service_type: 'Audio Editing',
        title: 'Linear Algebra Audio Summary',
        required_skill: 'Audacity',
        description: 'Clean narration track and export MP3 chapters.',
        request_date: yesterday,
        start_time: '14:30:00',
        end_time: '16:30:00',
        status: 'Completed',
        accepted_at: istTimestamp(-1, 14, 15),
        started_at: istTimestamp(-1, 14, 30),
        completed_submitted_at: istTimestamp(-1, 16, 30),
        confirmed_at: istTimestamp(-1, 16, 45),
      },
    ];

    const { data: insertedReqs, error: reqErr } = await supabase
      .from('service_requests')
      .insert(requestsToInsert)
      .select('*');

    if (reqErr) {
      throw new Error(`Failed inserting service_requests: ${reqErr.message}`);
    }

    // Create payroll records for Completed requests
    const completedReqs = insertedReqs.filter((r) => r.status === 'Completed');
    if (completedReqs.length > 0) {
      await supabase.from('payroll_records').insert(
        completedReqs.map((r) => ({
          request_id: r.id,
          squaddie_id: r.squaddie_id,
          faculty_id: r.faculty_id,
          work_title: r.title,
          work_date: r.request_date,
          start_time: r.start_time,
          end_time: r.end_time,
          hours_worked: 2.0,
          confirmed_by: r.faculty_id,
        }))
      );
    }

    // Create sample notifications
    const awaiting = insertedReqs.find((r) => r.status === 'Awaiting Confirmation');
    const rejected = insertedReqs.find((r) => r.status === 'Rejected');
    const pendingForDn = insertedReqs.find((r) => r.status === 'Pending' && r.squaddie_id === ids['Dn']);

    const notifRows = [];
    if (awaiting) {
      notifRows.push({
        recipient_id: awaiting.faculty_id,
        sender_id: awaiting.squaddie_id,
        request_id: awaiting.id,
        type: 'completion_pending',
        title: 'Confirmation of Work Completion from Guru',
        message: `Confirmation of Work Completion from Guru for "${awaiting.title}". Please confirm or decline.`,
      });
    }
    if (rejected) {
      notifRows.push({
        recipient_id: rejected.faculty_id,
        sender_id: rejected.squaddie_id,
        request_id: rejected.id,
        type: 'request_rejected',
        title: 'Request Declined Respectfully',
        message: `Dn could not accept "${rejected.title}". Reason: ${rejected.rejection_reason}`,
      });
    }
    if (pendingForDn) {
      notifRows.push({
        recipient_id: pendingForDn.squaddie_id,
        sender_id: pendingForDn.faculty_id,
        request_id: pendingForDn.id,
        type: 'request_created',
        title: 'New Faculty Request',
        message: `George requested ${pendingForDn.title} for today (${pendingForDn.start_time.slice(0, 5)} - ${pendingForDn.end_time.slice(0, 5)}).`,
      });
    }

    if (notifRows.length > 0) {
      await supabase.from('notifications').insert(notifRows);
    }
    console.log('Seeded service requests, payroll records, and notifications.');
  }

  console.log('JosTEL seed completed successfully.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
