export type UserRole = 'admin' | 'coordinator' | 'faculty' | 'squaddie';

export const SERVICE_TYPES = [
  'Video Editing',
  'Audio Editing',
  'Simulation',
  'Poster Making',
] as const;

export type ServiceType = (typeof SERVICE_TYPES)[number];

export type RequestStatus =
  | 'Pending'
  | 'Rejected'
  | 'Cancelled'
  | 'Scheduled'
  | 'Pending Task'
  | 'In Progress'
  | 'Awaiting Confirmation'
  | 'Completed';

export interface AssignedWorkSlot {
  id: string;
  squaddie_id: string;
  squaddie_name: string;
  request_date: string;
  start_time: string;
  end_time: string;
}

export interface WorkAssignedSquaddieItem {
  squaddie_id: string;
  name: string;
  dno: string;
  department: string;
  phone: string;
}

export type AttendanceStatus = 'Present' | 'Absent' | 'Late';

export const ROLE_HOME_PATH: Record<UserRole, string> = {
  admin: '/admin',
  coordinator: '/coordinator',
  faculty: '/faculty',
  squaddie: '/squaddie',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  coordinator: 'Co-Ordinator',
  faculty: 'Faculty',
  squaddie: 'Squaddie',
};

export interface Profile {
  id: string;
  username: string;
  role: UserRole;
  full_name: string | null;
  dno: string | null;
  department: string | null;
  phone: string | null;
  bio: string | null;
  skills: string[];
  preferred_tools: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AttendanceLog {
  id: string;
  squaddie_id: string;
  attendance_date: string;
  shift: string | null;
  check_in_at: string | null;
  check_out_at: string | null;
  total_hours: number | null;
  status: AttendanceStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  squaddie?: Pick<Profile, 'id' | 'username' | 'full_name' | 'dno' | 'department' | 'skills'>;
}

export interface AbsenceRequest {
  id: string;
  squaddie_id: string;
  absence_date: string;
  reason: string;
  status: 'Submitted' | 'Acknowledged';
  created_at: string;
  squaddie?: Pick<Profile, 'id' | 'username' | 'full_name' | 'dno' | 'department'>;
}

export interface ServiceRequest {
  id: string;
  faculty_id: string;
  squaddie_id: string;
  service_type: ServiceType;
  title: string;
  required_skill: string | null;
  description: string;
  request_date: string;
  start_time: string;
  end_time: string;
  status: RequestStatus;
  rejection_reason: string | null;
  decline_reason: string | null;
  accepted_at: string | null;
  started_at: string | null;
  completed_submitted_at: string | null;
  confirmed_at: string | null;
  created_at: string;
  updated_at: string;
  faculty?: Pick<Profile, 'id' | 'username' | 'full_name' | 'department'>;
  squaddie?: Pick<Profile, 'id' | 'username' | 'full_name' | 'dno' | 'department' | 'skills'>;
}

export interface PayrollRecord {
  id: string;
  request_id: string;
  squaddie_id: string;
  faculty_id: string;
  work_title: string;
  work_date: string;
  start_time: string;
  end_time: string;
  hours_worked: number;
  confirmed_by: string;
  created_at: string;
  squaddie?: Pick<Profile, 'id' | 'username' | 'full_name' | 'dno' | 'department'>;
  faculty?: Pick<Profile, 'id' | 'username' | 'full_name' | 'department'>;
}

export interface NotificationItem {
  id: string;
  recipient_id: string;
  sender_id: string | null;
  request_id: string | null;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}
