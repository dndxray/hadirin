import type { PracticeSession } from './attendance';
import type { Lab } from './lab';

export type CloudSession = PracticeSession & {
  participantIds: string[];
  courseId?: string;
  labId?: string;
  radiusM?: number;
  attendanceRadiusMeters?: number;
  graceMinutes?: number;
  scheduledStartAt?: number | { toMillis(): number };
  scheduledEndAt?: number | { toMillis(): number };
  labSnapshot?: Lab;
  qrToken?: string;
};
export type SessionSummary = Pick<PracticeSession, 'courseName' | 'className' | 'dateLabel' | 'timeRange' | 'room' | 'assistantName'>;
export type CloudAttendance = {
  id: string;
  sessionId: string;
  practitionerId: string;
  checkedInAt: number | null;
  timeliness?: 'on_time' | 'late';
  session: SessionSummary;
};
export type PermissionRequest = {
  id: string;
  sessionId: string;
  practitionerId: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number | null;
  session: SessionSummary;
  ai: { status: 'pending' | 'success' | 'failed'; category?: string; error?: string };
  decisionNote?: string;
};
