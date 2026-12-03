import type { Timestamp } from 'firebase/firestore';

export type PlacementRole = 'praktikan' | 'asprak';

export type LabAssignment = {
  id: string; // Format deterministik: {courseId}_{role}_{uid}
  uid: string;
  role: PlacementRole;
  courseId: string;
  classId?: string;
  labId: string;
  effectiveAt: Timestamp | Date | null;
};

export type EnrichedLabAssignment = LabAssignment & {
  userName: string;
  userEmail: string;
  userNim?: string;
};

export type PlacementDraftInput = {
  uid: string;
  role: PlacementRole;
  courseId: string;
  classId?: string;
  labId: string;
};

export type MovePlacementInput = {
  assignmentId: string;
  toLabId: string;
  toClassId?: string;
  reason?: string;
};

export type PreviewRowStatus = 'valid' | 'skip' | 'error' | 'diedit';

export type PlacementPreviewRow = {
  rowNumber: number;
  identifier: string; // NIM untuk praktikan, Email untuk asprak
  name: string;
  email: string;
  uid?: string;
  status: PreviewRowStatus;
  message: string;
  edited?: boolean;
  skipped?: boolean;
};