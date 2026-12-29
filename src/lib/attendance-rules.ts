import { AttendanceStatus } from '@/types/database';

export interface CheckInEvaluation {
  allowed: boolean;
  reason?: string;
  status: AttendanceStatus;
  shift: string;
}

/**
 * ATTENDANCE SHIFT & LATE-ARRIVAL RULES (TESTING PHASE)
 * ------------------------------------------------------
 * Production rules (IST / Asia/Kolkata):
 *   - Shift 1: 10:00 AM – 1:00 PM (10:00 – 13:00)
 *   - Shift 2: 2:00 PM  – 5:00 PM (14:00 – 17:00)
 *   - Check-in after 10:00 AM (Shift 1) or 2:00 PM (Shift 2) is marked 'Late'.
 *   - Check-in is blocked before 10:00 AM, between 1:00 PM and 2:00 PM, and after 5:00 PM.
 *
 * IMPORTANT: During the testing phase, all late-arrival and time-window
 * restrictions below are intentionally commented out so check-in and check-out
 * work at any time and record real timestamps.
 * To enable production rules, uncomment the block inside `evaluateCheckInIST`
 * and remove the testing-phase return statement.
 */
export function evaluateCheckInIST(now: Date = new Date()): CheckInEvaluation {
  void now;

  // =========================================================================
  // PRODUCTION SHIFT & LATE-ARRIVAL LOGIC (COMMENTED OUT FOR TESTING PHASE)
  // =========================================================================
  // const parts = new Intl.DateTimeFormat('en-GB', {
  //   timeZone: 'Asia/Kolkata',
  //   hour: '2-digit',
  //   minute: '2-digit',
  //   hour12: false,
  // }).formatToParts(now);
  //
  // const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  // const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  // const totalMinutes = hour * 60 + minute;
  //
  // const SHIFT_1_START = 10 * 60; // 10:00 AM (600)
  // const SHIFT_1_END = 13 * 60;   // 1:00 PM  (780)
  // const SHIFT_2_START = 14 * 60; // 2:00 PM  (840)
  // const SHIFT_2_END = 17 * 60;   // 5:00 PM  (1020)
  //
  // if (totalMinutes < SHIFT_1_START) {
  //   return {
  //     allowed: false,
  //     reason: 'Check-in is not allowed before 10:00 AM IST.',
  //     status: 'Absent',
  //     shift: 'Closed',
  //   };
  // }
  //
  // if (totalMinutes >= SHIFT_1_START && totalMinutes < SHIFT_1_END) {
  //   const isLate = totalMinutes > SHIFT_1_START;
  //   return {
  //     allowed: true,
  //     status: isLate ? 'Late' : 'Present',
  //     shift: 'Shift 1',
  //   };
  // }
  //
  // if (totalMinutes >= SHIFT_1_END && totalMinutes < SHIFT_2_START) {
  //   return {
  //     allowed: false,
  //     reason: 'Check-in is closed during the 1:00 PM – 2:00 PM IST break.',
  //     status: 'Absent',
  //     shift: 'Break',
  //   };
  // }
  //
  // if (totalMinutes >= SHIFT_2_START && totalMinutes <= SHIFT_2_END) {
  //   const isLate = totalMinutes > SHIFT_2_START;
  //   return {
  //     allowed: true,
  //     status: isLate ? 'Late' : 'Present',
  //     shift: 'Shift 2',
  //   };
  // }
  //
  // return {
  //   allowed: false,
  //   reason: 'Check-in is closed after 5:00 PM IST.',
  //   status: 'Absent',
  //   shift: 'Closed',
  // };
  // =========================================================================

  // Testing phase: allow check-in at any time and record real timestamps.
  return {
    allowed: true,
    status: 'Present',
    shift: 'Open (Testing)',
  };
}
