export interface Course {
  id: string;
  code: string;
  courseCode: string;
  title: string;
  section: string | null;
  /** Program code (e.g. BSIT, BSCPE), when the class is assigned to one. */
  programCode?: string | null;
  programName?: string | null;
  /** Year level of the students (1-5), when set. */
  yearLevel?: number | null;
  subject: string | null;
  room: string | null;
  isArchived: boolean;
  instructorName: string | null;
  description?: string | null;
  studentCount?: number;
  enrolledCount?: number;
  displayOrderIndex?: number;
  coverImage?: string | null;
  mobileCoverImage?: string | null;
}

export interface CourseDetail extends Course {
  pendingWorkCount?: number;
  description: string | null;
  instructorId: string | null;
  instituteId: string;
  createdAt: string;
}

export interface CourseAnnouncementItem {
  id: string;
  content: string;
  createdAt: string;
  author: {
    id: string;
    name: string;
    email: string;
    avatarUrl?: string | null;
    role?: string;
  };
}

export interface CourseBroadcastItem {
  id: string;
  message: string;
  category: string;
  createdAt: string;
  senderName: string;
  senderAvatar?: string | null;
}

export interface CourseStreamResponse {
  announcements: CourseAnnouncementItem[];
  broadcasts: CourseBroadcastItem[];
}

export interface ClassworkAttachment {
  id: string;
  type: string;
  url: string;
  fileName: string;
  fileSize?: number | null;
}

export interface ClassworkSubmission {
  id: string;
  status: 'DRAFT' | 'SUBMITTED' | 'GRADED' | 'RETURNED' | 'MISSING';
  grade?: number | null;
  isReturned: boolean;
  submittedAt?: string | null;
  attachments?: Array<{ id: string; url: string; fileName: string }>;
  student?: {
    id: string;
    name: string;
    email: string;
    studentNumber?: string | null;
  };
}

export interface ClassworkItem {
  id: string;
  type: string;
  formId?: string | null;
  opensAt?: string | null;
  title: string;
  description: string;
  maxPoints?: number | null;
  dueDate?: string | null;
  labAssignmentId?: string | null;
  labStartsAt?: string | null;
  labStatus?: string | null;
  labUrl?: string | null;
  orderIndex: number;
  attachments?: ClassworkAttachment[];
  submission?: ClassworkSubmission | null;
}

export interface ClassworkCategory {
  name: string;
  count: number;
  items: ClassworkItem[];
}

export interface CourseClassworkResponse {
  categories: ClassworkCategory[];
  items?: ClassworkItem[];
}

export interface EnrolledStudent {
  enrollmentId: string;
  id: string;
  name: string;
  email: string;
  studentNumber: string;
  avatarUrl?: string | null;
}

export interface CoursePeopleResponse {
  instructor: {
    id: string;
    name: string;
    email: string;
    avatarUrl?: string | null;
  } | null;
  students: EnrolledStudent[];
  totalEnrolled: number;
}

export interface CourseStudentProfile {
  phone: string | null;
  department: string | null;
  coverColor: string | null;
  progress: {
    level: number;
    tier: string;
    icon: string;
    currentLevelProgress: number;
    expToNextLevel: number;
    progressPercent: number;
    streak: number;
    badgeCount: number;
  };
}

export interface CourseGradeSummary {
  averagePercentage: number | null;
  letterGrade: string;
  totalEarnedPoints: number;
  totalPossiblePoints: number;
  totalItems: number;
  completedCount: number;
  gradedCount: number;
  missingCount: number;
}

export interface CourseGradeItem {
  id: string;
  title: string;
  type: string;
  maxPoints: number;
  score: number | null;
  status: 'GRADED' | 'SUBMITTED' | 'MISSING' | 'ASSIGNED';
  dueDate: string | null;
}

export interface CourseFeedbackComment {
  id: string;
  content: string;
  senderName: string;
  senderAvatar?: string | null;
  createdAt: string;
}

export interface CourseGradesResponse {
  summary: CourseGradeSummary | null;
  items: CourseGradeItem[];
  feedback: CourseFeedbackComment[];
}

export interface CourseSubmissionResponse {
  success: boolean;
  submission: ClassworkSubmission;
}

export interface CreateClassworkInput {
  title: string;
  description: string;
  type: 'ASSIGNMENT' | 'QUIZ' | 'MATERIAL';
  maxPoints?: number | null;
  dueDate?: string | null;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
}

export interface GradeSubmissionInput {
  submissionId: string;
  grade: number;
  feedback?: string;
}


/** Program and year level of a class, with the institute's programs to choose from. */
export interface CourseClassDetails {
  yearLevel: number | null;
  programId: string | null;
  programs: { id: string; code: string; name: string }[];
}
