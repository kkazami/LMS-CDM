import { attendanceClient } from './attendance';
import type {
  LoginRequest,
  LoginResponse,
  AuthUser,
  Course,
  CourseClassDetails,
  MobileDashboard,
  ClassSchedule,
  CourseAnnouncementItem,
  CourseStreamResponse,
  CourseClassworkResponse,
  CreateClassworkInput,
  CoursePeopleResponse,
  CourseStudentProfile,
  CourseGradeItem,
  CourseFeedbackComment,
  CourseSubmissionResponse,
  GradeSubmissionInput,
  Announcement,
  Grade,
  GradeSummary,
  Assignment,
  LeaderboardEntry,
  FlashcardDeck,
  FlashcardCard,
  FlashcardCardProgress,
  FlashcardFileInfo,
  GeneratedFlashcard,
  FlashcardShareRecipient,
  ReceivedFlashcardShare,
  FlashcardShareDetail,
  GamificationProfile,
  StudentBadge,
  LoginRewardResult,
  TaskItem,
  NoteItem,
  LmsCalendarEvent,
  CourseMaterialsGroup,
  AppNotification,
  RegisterPushTokenInput,
  AssistantConversationSummary,
  AssistantMessageDTO,
  AssistantStreamEvent,
  CompanionState,
} from '@lms/types';

export interface CourseGradeSummary {
  averagePercentage: number | null;
  gradePoint: number | null;
  gradePointFormatted: string;
  remark: string;
  totalEarnedPoints: number;
  totalPossiblePoints: number;
  totalItems: number;
  completedCount: number;
  gradedCount: number;
  missingCount: number;
}

export interface CourseGradesResponse {
  summary: CourseGradeSummary | null;
  items: CourseGradeItem[];
  feedback: CourseFeedbackComment[];
}

export interface ApiClientConfig {
  baseUrl: string;
  getToken?: () => Promise<string | null>;
  createUploadBody?: (uri: string, name: string, mimeType: string) => Promise<FormData>;
  timeoutMs?: number;
  onUnauthorized?: (token: string) => void;
  onRequestComplete?: (measurement: { path: string; durationMs: number; bytes: number; status: number }) => void;
}

interface GradebookPayload {
  course: { id: string; title: string; code: string };
  students: Array<{ id: string; name: string; email: string; studentNumber?: string | null; avatarUrl?: string | null }>;
  assignments: Array<{ id: string; title: string; maxPoints: number | null; type: string; dueDate?: string | null; gradingPeriod?: 'MIDTERM' | 'FINALS' | 'UNASSIGNED'; labAssignmentId?: string | null }>;
  grades: Record<string, Record<string, { submissionId: string | null; grade: number | null; status: string | null; isReturned: boolean; submittedAt: string | null; attachments: any[] }>>;
  gradingPolicy: any;
  periodPolicy?: { midtermWeightPercentage: number; finalsWeightPercentage: number; categoryWeights: Partial<Record<'MIDTERM' | 'FINALS', Array<{ category: string; weightPercentage: number }>>> };
  periodsAvailable?: boolean;
  pagination?: { page: number; totalPages: number };
}

export function createApiClient(config: ApiClientConfig) {
  const { baseUrl, getToken } = config;

  async function request<T>(path: string, options: RequestInit = {}, timeoutMs = config.timeoutMs ?? 30000, rawText = false, expectedToken?: string | null): Promise<T> {
    const startedAt = Date.now();
    const requestToken = getToken ? await getToken() : null;
    if (expectedToken !== undefined && requestToken !== expectedToken) throw new ApiClientError(0, 'Sign-in changed. Choose the file again.');
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    const headers: Record<string, string> = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...((options.headers as Record<string, string>) || {}),
    };

    if (requestToken) headers['Authorization'] = `Bearer ${requestToken}`;
    const assertCurrentSession = async () => {
      if (requestToken && getToken && requestToken !== await getToken()) {
        throw new ApiClientError(0, 'This response belongs to a previous sign-in.');
      }
    };

    const controller = new AbortController();
    const abort = () => controller.abort();
    if (options.signal?.aborted) abort();
    else options.signal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, timeoutMs);
    try {
      const response = await fetch(`${baseUrl}${path}`, {
        ...options,
        credentials: requestToken ? 'omit' : options.credentials,
        headers,
        signal: controller.signal,
      });
      await assertCurrentSession();
      if (response.status === 401 && requestToken) config.onUnauthorized?.(requestToken);

      if (!response.ok) {
        let message = `HTTP ${response.status}: ${response.statusText || 'Request failed'}`;
        let errors: any = undefined;
        let bodyData: any = undefined;

        try {
          const text = await response.text();
          try {
            const json = JSON.parse(text);
            if (json && typeof json === 'object') {
              bodyData = json;
              if (json.reply) message = json.reply;
              else if (json.message) message = json.message;
              else if (json.error) message = typeof json.error === 'string' ? json.error : typeof json.error?.message === 'string' ? json.error.message : JSON.stringify(json.error);
              if (json.errors) errors = json.errors;
            }
          } catch {
            // If non-JSON, surface raw text if short and not HTML
            const trimmed = text.trim();
            if (trimmed.length > 0 && trimmed.length <= 150 && !trimmed.startsWith('<')) {
              message = trimmed;
            }
          }
        } catch {
          // Fallback to HTTP status message
        }

        throw new ApiClientError(response.status, message, errors, bodyData);
      }

      const text = await response.text();
      await assertCurrentSession();
      config.onRequestComplete?.({ path: path.split('?')[0], durationMs: Date.now() - startedAt, bytes: text.length, status: response.status });
      if (rawText) return text as T;
      try {
        return JSON.parse(text);
      } catch {
        throw new ApiClientError(
          response.status,
          `HTTP ${response.status}: Received non-JSON response from server`
        );
      }
    } catch (error) {
      if (controller.signal.aborted && !options.signal?.aborted) {
        throw new ApiClientError(0, 'The server took too long to respond. Check your connection and try again.');
      }
      if (error instanceof TypeError) {
        throw new ApiClientError(0, 'Cannot reach the LMS server. Check your connection and server address.');
      }
      throw error;
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', abort);
    }
  }

  /** Multipart body with the picked file plus text fields, built the same way as file uploads. */
  async function flashcardUploadBody(uri: string, name: string, mimeType: string, fields: Record<string, string>): Promise<FormData> {
    const body = config.createUploadBody ? await config.createUploadBody(uri, name, mimeType) : new FormData();
    if (!config.createUploadBody) body.append('file', { uri, name, type: mimeType } as any);
    for (const [key, value] of Object.entries(fields)) body.append(key, value);
    return body;
  }

  return {
    attendance: attendanceClient(request, path => request<string>(path, {}, config.timeoutMs ?? 30000, true)),
    auth: {
      googleAvailable: () => request<{ available: boolean }>('/api/auth/google/mobile?status=1'),
      exchangeGoogle: (ticket: string, verifier: string) => request<{ token: string }>('/api/auth/google/mobile/exchange', { method: 'POST', body: JSON.stringify({ ticket, verifier }) }),
      forgotPassword: (email: string) => request<{ message: string }>('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
      resetPassword: (email: string, otp: string, newPassword: string) => request<{ message: string }>('/api/auth/reset-password', { method: 'POST', body: JSON.stringify({ email, otp, newPassword }) }),
      register: (data: { name: string; email: string; studentNumber: string; password: string; confirmPassword: string; instituteCode: string; acceptedPolicies: boolean; program?: string }) =>
        request<LoginResponse>('/api/auth/register', { method: 'POST', body: JSON.stringify(data) }),
      login: async (data: LoginRequest) => {
        const result = await request<LoginResponse | { mfaRequired: true }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify(data),
        });
        if ('mfaRequired' in result) throw new ApiClientError(403, 'Administrator sign-in requires an authenticator. Use the secure web portal to continue.');
        return result;
      },

      me: () => request<{ user: AuthUser; mobileCapabilities?: LoginResponse['mobileCapabilities'] }>('/api/auth/me'),

      refresh: () =>
        request<{ success: boolean; expiresAt: string }>('/api/auth/refresh', {
          method: 'POST',
        }),

      logout: () =>
        request<{ message: string }>('/api/auth/logout', { method: 'POST' }),
    },

    mobileDashboard: {
      get: () => request<MobileDashboard>('/api/mobile/dashboard'),
      reorder: (courseIds: string[]) => request<{ success: boolean }>('/api/mobile/dashboard', {
        method: 'PATCH', body: JSON.stringify({ courseIds }),
      }),
    },

    courses: {
      updateCoverImages: (courseId: string, images: { coverImage?: string | null; mobileCoverImage?: string | null }) =>
        request<{ coverImage?: string | null; mobileCoverImage?: string | null }>(`/api/courses/${encodeURIComponent(courseId)}`, {
          method: 'PATCH', body: JSON.stringify(images),
        }),
      updateCover: (courseId: string, coverImage: string | null) =>
        request<{ coverImage: string | null }>(`/api/courses/${encodeURIComponent(courseId)}`, {
          method: 'PATCH', body: JSON.stringify({ coverImage }),
        }),
      getDetails: (courseId: string) => request<CourseClassDetails>(`/api/courses/${encodeURIComponent(courseId)}/details`),
      updateDetails: (courseId: string, details: { yearLevel?: number | null; programId?: string | null }) =>
        request<CourseClassDetails>(`/api/courses/${encodeURIComponent(courseId)}/details`, { method: 'PATCH', body: JSON.stringify(details) }),
      joinWithCode: (code: string) => request<{ courseId: string; redirectTo: string }>('/api/student/join-class', { method: 'POST', body: JSON.stringify({ code }) }),
      list: (instituteCode: string) =>
        request<{ courses: Course[] }>(`/api/courses?institute=${instituteCode}`),

      get: (courseId: string) =>
        request<{ course: Course }>(`/api/courses/${encodeURIComponent(courseId)}`),

      getStream: (courseId: string, announcementId?: string) =>
        request<CourseStreamResponse>(`/api/courses/${encodeURIComponent(courseId)}/stream${announcementId ? `?announcementId=${encodeURIComponent(announcementId)}` : ''}`),

      postStream: (courseId: string, content: string) =>
        request<{ success: boolean; announcement: CourseAnnouncementItem }>(
          `/api/courses/${encodeURIComponent(courseId)}/stream`,
          {
            method: 'POST',
            body: JSON.stringify({ content }),
          }
        ),

      updateStream: (courseId: string, announcementId: string, content: string) =>
        request<{ success: boolean; announcement: CourseAnnouncementItem }>(
          `/api/courses/${encodeURIComponent(courseId)}/stream`,
          {
            method: 'PATCH',
            body: JSON.stringify({ announcementId, content }),
          }
        ),

      deleteStream: (courseId: string, announcementId: string) =>
        request<{ success: boolean }>(
          `/api/courses/${encodeURIComponent(courseId)}/stream?announcementId=${encodeURIComponent(announcementId)}`,
          {
            method: 'DELETE',
          }
        ),

      getClasswork: (courseId: string) =>
        request<CourseClassworkResponse>(`/api/courses/${encodeURIComponent(courseId)}/classwork`),

      createClasswork: (courseId: string, data: CreateClassworkInput) =>
        request<{ success: boolean; item: any }>(
          `/api/courses/${encodeURIComponent(courseId)}/classwork`,
          {
            method: 'POST',
            body: JSON.stringify(data),
          }
        ),

      getPeople: (courseId: string) =>
        request<CoursePeopleResponse>(`/api/courses/${encodeURIComponent(courseId)}/people`),

      getStudentProfile: (courseId: string, studentId: string) =>
        request<CourseStudentProfile>(`/api/courses/${encodeURIComponent(courseId)}/people/${encodeURIComponent(studentId)}`),

      getGrades: (courseId: string) =>
        request<CourseGradesResponse>(`/api/courses/${encodeURIComponent(courseId)}/grades`),

      // Preserve complete-roster consumers while each server query/response stays bounded.
      getGradebook: async (courseId: string) => {
        const first = await request<GradebookPayload>(`/api/courses/${encodeURIComponent(courseId)}/gradebook?page=1`);
        const totalPages = first.pagination?.totalPages ?? 1;
        if (!Number.isInteger(totalPages) || totalPages < 1 || totalPages > 200) throw new ApiClientError(422, 'This roster is too large for the complete gradebook view.');
        const students = [...first.students], grades = { ...first.grades };
        for (let page = 2; page <= totalPages; page++) {
          const next = await request<GradebookPayload>(`/api/courses/${encodeURIComponent(courseId)}/gradebook?page=${page}`);
          students.push(...next.students); Object.assign(grades, next.grades);
        }
        const { pagination, ...result } = first;
        return { ...result, students, grades };
      },

      submitAssignment: (
        courseId: string,
        syllabusItemId: string,
        status = 'SUBMITTED',
        attachmentUrl?: string,
        fileName?: string,
        idempotencyKey?: string,
        attachments?: Array<{ url: string; fileName?: string; type?: string }>,
        replaceAttachments = false
      ) =>
        request<CourseSubmissionResponse>(`/api/courses/${courseId}/submissions`, {
          method: 'POST',
          headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
          body: JSON.stringify({ syllabusItemId, status, attachmentUrl, fileName, attachments, ...(replaceAttachments ? { replaceAttachments: true } : {}) }),
        }),

      gradeSubmission: (courseId: string, data: GradeSubmissionInput) =>
        request<{ success: boolean; submission: any }>(
          `/api/courses/${courseId}/submissions/grade`,
          {
            method: 'POST',
            body: JSON.stringify(data),
          }
        ),

      getEnrollments: (courseId: string, status?: string) =>
        request<{ enrollments: any[]; totalCount: number }>(
          `/api/courses/${courseId}/enrollments${status ? `?status=${status}` : ''}`
        ),

      updateEnrollment: (courseId: string, enrollmentId: string, action: 'APPROVE' | 'REJECT') =>
        request<{ success: boolean; enrollment: any }>(`/api/courses/${courseId}/enrollments`, {
          method: 'PATCH',
          body: JSON.stringify({ enrollmentId, action }),
        }),

      getBroadcasts: (courseId: string) =>
        request<{
          broadcasts: Array<{
            id: string;
            message: string;
            category: string;
            scope: string;
            scopeLabel: string;
            recipientCount: number;
            createdAt: string;
            senderName?: string;
            senderAvatar?: string | null;
          }>;
          enrolledStudents: Array<{
            id: string;
            name: string;
            email: string;
            avatarUrl: string | null;
          }>;
        }>(`/api/courses/${courseId}/broadcast`),

      broadcast: (courseId: string, message: string, category = 'GENERAL', scope: string = 'ALL') =>
        request<{ success: boolean; broadcast: any }>(`/api/courses/${courseId}/broadcast`, {
          method: 'POST',
          body: JSON.stringify({ message, category, scope }),
        }),

      updateBroadcast: (courseId: string, broadcastId: string, message: string, category?: string) =>
        request<{ success: boolean; broadcast: any }>(`/api/courses/${courseId}/broadcast`, {
          method: 'PATCH',
          body: JSON.stringify({ broadcastId, message, category }),
        }),

      deleteBroadcast: (courseId: string, broadcastId: string) =>
        request<{ success: boolean }>(
          `/api/courses/${courseId}/broadcast?broadcastId=${encodeURIComponent(broadcastId)}`,
          {
            method: 'DELETE',
          }
        ),
    },

    announcements: {
      list: (instituteCode: string, params?: { courseId?: string; page?: number; limit?: number }) => {
        const query = new URLSearchParams({ institute: instituteCode });
        if (params?.courseId) query.set('courseId', params.courseId);
        if (params?.page) query.set('page', String(params.page));
        if (params?.limit) query.set('limit', String(params.limit));
        return request<{
          announcements: Announcement[];
          pagination?: { page: number; limit: number; totalCount: number; totalPages: number; hasMore: boolean };
        }>(`/api/announcements?${query.toString()}`);
      },
    },

    grades: {
      list: (instituteCode: string) =>
        request<{ grades: Grade[]; summary: GradeSummary[] }>(`/api/grades?institute=${instituteCode}`),
    },

    assignments: {
      list: (instituteCode: string) =>
        request<{ assignments: Assignment[] }>(`/api/assignments?institute=${instituteCode}`),

      getByCourse: (courseId: string) =>
        request<{ assignments: Assignment[] }>(`/api/assignments?courseId=${courseId}`),
    },

    leaderboard: {
      get: (instituteCode: string) =>
        request<{ entries: LeaderboardEntry[]; visibility?: 'name' | 'photo' | 'anonymous' }>(`/api/leaderboard?institute=${instituteCode}`),
    },

    flashcards: {
      listDecks: (instituteCode: string) =>
        request<FlashcardDeck[]>(`/api/flashcards/decks?institute=${instituteCode}`).then(decks => ({ decks })),

      getCards: (deckId: string) =>
        request<FlashcardCard[]>(`/api/flashcards/cards?deckId=${deckId}`).then(cards => ({ cards })),

      /** `rating` (ICS Bad/OK/Good) is ignored by older backends, which fall back to `selfRating`. */
      recordProgress: (cardId: string, selfRating: 'knew_it' | 'still_learning', idempotencyKey?: string, rating?: 'bad' | 'ok' | 'good') =>
        request<{ correct: boolean; correctAnswer: string; rating?: string; dueAt?: string }>('/api/flashcards/progress', {
          method: 'POST',
          headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
          body: JSON.stringify(rating ? { cardId, selfRating, rating } : { cardId, selfRating }),
        }),

      completeSession: (deckId: string, stats: { cardsReviewed: number; durationSeconds: number; idempotencyKey: string }) =>
        request<{ success: boolean; grantedExp?: number; duplicate?: boolean }>('/api/flashcards/complete-session', {
          method: 'POST',
          body: JSON.stringify({ deckId, ...stats }),
        }).then(result => ({ ...result, expEarned: result.grantedExp ?? 0 })),

      createDeck: (data: { title: string; description: string; tags: string[]; color: string; courseId?: string }) =>
        request<FlashcardDeck>('/api/flashcards/decks', {
          method: 'POST',
          body: JSON.stringify(data),
        }).then(deck => ({ deck })),

      createCard: (data: { deckId: string; front: string; back: string; hint?: string; orderIndex?: number }) =>
        request<FlashcardCard>('/api/flashcards/cards', {
          method: 'POST',
          body: JSON.stringify(data),
        }).then(card => ({ card })),

      updateCard: (cardId: string, data: { front?: string; back?: string; hint?: string; orderIndex?: number }) =>
        request<FlashcardCard>('/api/flashcards/cards', {
          method: 'PATCH',
          body: JSON.stringify({ ...data, id: cardId }),
        }).then(card => ({ card })),

      deleteCard: (cardId: string) =>
        request<{ ok: boolean; deletedCount: number }>(`/api/flashcards/cards?id=${encodeURIComponent(cardId)}`, {
          method: 'DELETE',
        }),

      /**
       * ICS: read a file from the device and turn it into flashcards. The file is
       * not stored. `inspect` returns the page/slide count; `generate` returns cards.
       */
      inspectFile: async (fileUri: string, fileName: string, mimeType: string) =>
        request<FlashcardFileInfo>('/api/flashcards/auto-generate', {
          method: 'POST',
          body: await flashcardUploadBody(fileUri, fileName, mimeType, { action: 'inspect' }),
        }, 120000),

      generateFromFile: async (fileUri: string, fileName: string, mimeType: string, selection: { selectedPages?: number[]; selectedSlides?: number[] } = {}) =>
        request<{ cards: GeneratedFlashcard[]; fileName: string; cardCount: number }>('/api/flashcards/auto-generate', {
          method: 'POST',
          body: await flashcardUploadBody(fileUri, fileName, mimeType, {
            action: 'generate',
            ...(selection.selectedPages?.length ? { selectedPages: JSON.stringify(selection.selectedPages) } : {}),
            ...(selection.selectedSlides?.length ? { selectedSlides: JSON.stringify(selection.selectedSlides) } : {}),
          }),
        }, 120000),

      saveGeneratedDeck: (data: { deckTitle: string; sourceName: string; deckColor?: string; cards: GeneratedFlashcard[] }) =>
        request<{ deckId: string; saved: boolean }>('/api/flashcards/auto-generate', {
          method: 'POST',
          body: JSON.stringify({ ...data, save: true }),
        }),

      /** ICS: decks classmates sent you that are waiting to be added or dismissed. */
      listSharedWithMe: () =>
        request<{ shares: ReceivedFlashcardShare[] }>('/api/flashcards/shares'),

      getSharedDeck: (shareId: string) =>
        request<FlashcardShareDetail>(`/api/flashcards/shares?id=${encodeURIComponent(shareId)}`),

      /** `add` copies the deck into your decks and returns the copy. */
      respondToShare: (shareId: string, action: 'add' | 'dismiss') =>
        request<{ ok?: boolean; deck?: FlashcardDeck }>('/api/flashcards/shares', {
          method: 'PATCH',
          body: JSON.stringify({ id: shareId, action }),
        }),

      shareRecipients: (deckId: string, query = '') =>
        request<{ recipients: FlashcardShareRecipient[] }>(`/api/flashcards/shares/recipients?deckId=${encodeURIComponent(deckId)}${query.trim() ? `&q=${encodeURIComponent(query.trim())}` : ''}`),

      shareDeck: (deckId: string, recipientIds: string[], message = '') =>
        request<{ shared: number }>('/api/flashcards/shares', {
          method: 'POST',
          body: JSON.stringify({ deckId, recipientIds, message }),
        }),
    },

    workspace: {
      getAgenda: async () => {
        const data = await request<{ events?: LmsCalendarEvent[]; schedules?: ClassSchedule[] }>('/api/workspace/events?view=agenda');
        if (!Array.isArray(data.events)) throw new ApiClientError(426, 'Update the web backend to use the mobile agenda.');
        return { events: data.events, schedules: data.schedules || [] };
      },
      getTasks: async (instituteCode: string) => ({ tasks: await request<TaskItem[]>(`/api/workspace/tasks?institute=${instituteCode}`) }),

      createTask: (data: { title: string; description?: string; priority: 'LOW' | 'MEDIUM' | 'HIGH'; dueDate?: string; courseId?: string }) =>
        request<TaskItem>('/api/workspace/tasks', {
          method: 'POST',
          body: JSON.stringify({ ...data, priority: data.priority.toLowerCase() }),
        }).then(task => ({ task })),

      updateTask: (taskId: string, data: Partial<TaskItem>) =>
        request<TaskItem>('/api/workspace/tasks', {
          method: 'PATCH',
          body: JSON.stringify({ ...data, id: taskId, ...(data.priority ? { priority: data.priority.toLowerCase() } : {}) }),
        }).then(task => ({ task })),

      deleteTask: (taskId: string) =>
        request<{ success: boolean }>(`/api/workspace/tasks?id=${taskId}`, {
          method: 'DELETE',
        }),

      getNotes: async (instituteCode: string) => ({
        notes: await request<NoteItem[]>(`/api/workspace/notes?institute=${encodeURIComponent(instituteCode)}`),
      }),

      createNote: (data: { title: string; content: string; category?: string; color?: string }) =>
        request<NoteItem>('/api/workspace/notes', {
          method: 'POST',
          body: JSON.stringify(data),
        }).then(note => ({ note })),

      updateNote: (noteId: string, data: Partial<NoteItem>) =>
        request<{ note: NoteItem }>(`/api/workspace/notes?id=${noteId}`, {
          method: 'PATCH',
          body: JSON.stringify(data),
        }),

      deleteNote: (noteId: string) =>
        request<{ success: boolean }>(`/api/workspace/notes?id=${noteId}`, {
          method: 'DELETE',
        }),

      getEvents: async (instituteCode: string) => ({ events: await request<LmsCalendarEvent[]>(`/api/workspace/events?institute=${instituteCode}`) }),

      createEvent: (data: { title: string; eventDate: string; eventType: string; description?: string; courseId?: string }) =>
        request<LmsCalendarEvent>('/api/workspace/events', {
          method: 'POST',
          body: JSON.stringify(data),
        }).then(event => ({ event })),
    },

    gamification: {
      getProfile: () =>
        request<{
          profile: GamificationProfile;
          rewardReceipt?: { rewarded: boolean; streak: number; expEarned: number } | null;
        }>('/api/gamification/heartbeat'),

      getHeartbeat: () =>
        request<{
          profile: GamificationProfile;
          rewardReceipt?: { rewarded: boolean; streak: number; expEarned: number } | null;
        }>('/api/gamification/heartbeat'),

      sendHeartbeat: () =>
        request<{ success: boolean; expEarned: number; newBadges: StudentBadge[] }>('/api/gamification/heartbeat', {
          method: 'POST',
        }),

      getBadges: () =>
        request<{ badges: StudentBadge[] }>('/api/gamification/badges'),

      updatePrivacy: (isLeaderboardAnonymized: boolean) =>
        request<{ success: boolean }>('/api/gamification/privacy', {
          method: 'PUT',
          body: JSON.stringify({ isLeaderboardAnonymized }),
        }),
    },

    materials: {
      list: (instituteCode: string) =>
        request<{ groups: CourseMaterialsGroup[] }>(`/api/materials?institute=${instituteCode}`),
    },

    notifications: {
      list: () =>
        request<{ notifications: AppNotification[]; unreadCount?: number }>('/api/notifications?includeCommunity=1'),

      markRead: (notificationId: string) =>
        request<{ success: boolean }>('/api/notifications?includeCommunity=1', {
          method: 'PATCH',
          body: JSON.stringify({ id: notificationId }),
        }),

      markAllRead: () =>
        request<{ success: boolean }>('/api/notifications?includeCommunity=1', {
          method: 'PATCH',
          body: JSON.stringify({ action: 'markAllRead' }),
        }),

      delete: (notificationId: string) =>
        request<{ success: boolean; count?: number }>(`/api/notifications?includeCommunity=1&id=${encodeURIComponent(notificationId)}`, {
          method: 'DELETE',
        }),

      clearAll: () =>
        request<{ success: boolean; count?: number }>('/api/notifications?includeCommunity=1&all=true', {
          method: 'DELETE',
        }),

      registerPushToken: (data: RegisterPushTokenInput) =>
        request<{ success: boolean }>('/api/notifications/push-token', {
          method: 'POST',
          body: JSON.stringify(data),
        }),
    },

    upload: {
      file: async (fileUri: string, fileName: string, mimeType: string) => {
        const uploadToken = getToken ? await getToken() : null;
        const formData = config.createUploadBody
          ? await config.createUploadBody(fileUri, fileName, mimeType)
          : new FormData();
        if (!config.createUploadBody) formData.append('file', { uri: fileUri, name: fileName, type: mimeType } as any);
        if (getToken && uploadToken !== await getToken()) throw new ApiClientError(0, 'Sign-in changed. Choose the file again.');

        return request<{ url: string; fileName: string; fileSize: number }>('/api/upload', {
          method: 'POST',
          body: formData,
        }, 300000, false, uploadToken);
      },
    },

    profile: {
      get: () => request<{ user: AuthUser; profile?: GamificationProfile }>('/api/profile'),
      update: (data: { name?: string; bio?: string; phone?: string; department?: string; yearLevel?: string; coverColor?: string; bannerImageUrl?: string }) =>
        request<{ user: AuthUser }>('/api/profile', {
          method: 'PUT',
          body: JSON.stringify(data),
        }),
      updateAvatar: (avatarUrl: string | null) =>
        request<{ avatarUrl: string | null }>('/api/profile/avatar', {
          method: 'PUT',
          body: JSON.stringify({ avatarUrl }),
        }),
    },

    institutes: {
      list: () =>
        request<{ institutes: Array<{ id: string; code: string; name: string }> }>('/api/institutes'),
    },

    analytics: {
      getAtRisk: (courseId?: string, options?: { page: number; pageSize: 20 | 50 }) => {
        const query = new URLSearchParams();
        if (courseId && courseId !== 'all') query.set('courseId', courseId);
        if (options) {
          query.set('page', String(options.page));
          query.set('pageSize', String(options.pageSize));
        }
        const search = query.toString();
        return request<{ atRiskStudents: any[]; pagination: { page: number; total: number; totalPages: number; pageSize: number } }>(`/api/analytics/at-risk${search ? `?${search}` : ''}`);
      },
      importSupplementary: (data: {
        courseId: string;
        rows: Array<{
          studentEmail?: string;
          studentNumber?: string;
          supplementaryScore: any;
        }>;
        commit?: boolean;
      }) =>
        request<{
          courseTitle: string;
          courseCode: string;
          totalRows: number;
          validCount: number;
          invalidCount: number;
          canCommit: boolean;
          results: Array<{
            identifier: string;
            matchedStudent: {
              id: string;
              name: string;
              email: string;
              studentNumber: string | null;
            } | null;
            score: number | null;
            isValid: boolean;
            error?: string;
          }>;
          message?: string;
          createdAssignmentId?: string;
          updatedCount?: number;
        }>('/api/analytics/supplementary-import', {
          method: 'POST',
          body: JSON.stringify(data),
        }),
    },

    companion: {
      get: (options?: { nudges?: boolean }) =>
        request<CompanionState>(`/api/companion${options?.nudges === false ? '?nudges=0' : ''}`),
      update: (data: { companionId?: string; hidden?: boolean }) =>
        request<CompanionState>('/api/companion', { method: 'PATCH', body: JSON.stringify(data) }),
      markSeen: () => request<{ ok: true }>('/api/companion/seen', { method: 'POST', body: '{}' }),
    },

    assistant: {
      listConversations: () =>
        request<{ conversations: AssistantConversationSummary[] }>('/api/assistant/conversations'),
      getConversation: (id: string) =>
        request<{ id: string; title: string; messages: AssistantMessageDTO[] }>(`/api/assistant/conversations/${encodeURIComponent(id)}`),
      deleteConversation: (id: string) =>
        request<{ ok: true }>(`/api/assistant/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' }),
      clearHistory: () => request<{ ok: true }>('/api/assistant/conversations', { method: 'DELETE' }),
      /**
       * Streams a reply. `fetchImpl` lets React Native pass a streaming fetch
       * (expo/fetch); without a readable body the whole reply arrives at once.
       */
      chat: async (
        body: { message: string; conversationId?: string; companionId?: string },
        onEvent: (event: AssistantStreamEvent) => void,
        options: { signal?: AbortSignal; fetchImpl?: typeof fetch } = {},
      ) => {
        const token = getToken ? await getToken() : null;
        const doFetch = options.fetchImpl ?? fetch;
        let response: Response;
        try {
          response = await doFetch(`${baseUrl}/api/assistant/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            credentials: token ? 'omit' : 'include',
            body: JSON.stringify(body),
            signal: options.signal,
          });
        } catch (error) {
          if (options.signal?.aborted) throw error;
          throw new ApiClientError(0, 'Cannot reach the LMS server. Check your connection and try again.');
        }
        if (response.status === 401 && token) config.onUnauthorized?.(token);
        if (!response.ok) {
          let message = 'The assistant could not answer right now.';
          try {
            const json = await response.json();
            message = typeof json?.error?.message === 'string' ? json.error.message : typeof json?.message === 'string' ? json.message : message;
          } catch { /* keep default */ }
          throw new ApiClientError(response.status, message);
        }
        const emit = (chunk: string) => {
          for (const line of chunk.split('\n')) {
            if (!line.startsWith('data:')) continue;
            try { onEvent(JSON.parse(line.slice(5).trim()) as AssistantStreamEvent); } catch { /* ignore malformed */ }
          }
        };
        const reader = (response.body as ReadableStream<Uint8Array> | null)?.getReader?.();
        if (!reader) {
          (await response.text()).split('\n\n').forEach(emit);
          return;
        }
        const decoder = new TextDecoder();
        let buffer = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let index: number;
          while ((index = buffer.indexOf('\n\n')) >= 0) {
            emit(buffer.slice(0, index));
            buffer = buffer.slice(index + 2);
          }
        }
        if (buffer.trim()) emit(buffer);
      },
    },

    chatbot: {
      sendMessage: (
        message: string,
        history?: Array<{ role: 'user' | 'bot' | 'model'; text: string }>
      ) =>
        request<{
          reply: string;
          role?: string;
          rateLimited?: boolean;
          error?: string;
        }>('/api/chatbot/message', {
          method: 'POST',
          body: JSON.stringify({ message, history }),
        }),
    },

    meetings: {
      list: (params?: { courseId?: string; status?: string; cursor?: string; take?: number }) => {
        const query = new URLSearchParams();
        if (params?.courseId && params.courseId !== 'all' && params.courseId !== 'ALL') {
          query.set('courseId', params.courseId);
        }
        if (params?.status && params.status !== 'all' && params.status !== 'ALL') {
          query.set('status', params.status);
        }
        if (params?.cursor) query.set('cursor', params.cursor);
        if (params?.take) query.set('take', String(params.take));
        const qs = query.toString();
        return request<MeetingsListResponse>(`/api/ite/meetings${qs ? `?${qs}` : ''}`);
      },

      join: (id: string) =>
        request<{ joinUrl: string }>(`/api/ite/meetings/${id}/join`, {
          method: 'POST',
        }),

      create: (data: CreateMeetingInput) =>
        request<ClassMeetingItem>('/api/ite/meetings', {
          method: 'POST',
          body: JSON.stringify(data),
        }),

      cancel: (id: string) =>
        request<ClassMeetingItem>(`/api/ite/meetings/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ action: 'cancel' }),
        }),

      getAttendance: (id: string) =>
        request<MeetingAttendanceResponse>(`/api/ite/meetings/${id}/attendance`),
    },

    ite: {
      getParticipation: () =>
        request<StudentParticipationResponse>('/api/ite/students/my-participation'),
      getFocusSummary: () =>
        request<FocusSummaryResponse>('/api/ite/focus/summary'),
      getSuggestions: () =>
        request<StudySuggestionsResponse>('/api/ite/guidance/suggestions'),
      getInstructorAtRiskSummary: () =>
        request<InstructorAtRiskSummaryResponse>('/api/ite/instructor/at-risk-summary'),
      getCourseParticipation: (courseId: string) =>
        request<CourseParticipationDetailResponse>(`/api/ite/courses/${courseId}/participation`),
    },

    lectureVideos: {
      list: (params?: { courseId?: string }) => {
        const query = new URLSearchParams();
        if (params?.courseId && params.courseId !== 'all' && params.courseId !== 'ALL') {
          query.set('courseId', params.courseId);
        }
        const qs = query.toString();
        return request<IteLectureVideosListResponse>(`/api/lecture-videos${qs ? `?${qs}` : ''}`);
      },
      create: (data: CreateIteLectureVideoInput) =>
        request<{ lecture: IteLectureVideoItem }>('/api/lecture-videos', {
          method: 'POST',
          body: JSON.stringify(data),
        }),
      delete: (id: string) =>
        request<{ deleted: boolean; id: string }>(`/api/lecture-videos/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        }),
    },

    broadcasts: {
      list: (courseId: string) =>
        request<CourseBroadcastResponse>(`/api/courses/${courseId}/broadcast`),
      create: (courseId: string, data: { message: string; category?: string; scope?: string }) =>
        request<CreateBroadcastResponse>(`/api/courses/${courseId}/broadcast`, {
          method: 'POST',
          body: JSON.stringify(data),
        }),
      delete: (courseId: string, broadcastId: string) =>
        request<{ success: boolean }>(
          `/api/courses/${courseId}/broadcast?broadcastId=${encodeURIComponent(broadcastId)}`,
          { method: 'DELETE' }
        ),
    },

    forms: {
      list: (courseId: string) =>
        request<CourseFormsResponse>(`/api/courses/${courseId}/forms`),
      getResponses: (courseId: string, formId: string, params?: { q?: string; sort?: string }) => {
        const query = new URLSearchParams();
        if (params?.q) query.set('q', params.q);
        if (params?.sort) query.set('sort', params.sort);
        const qs = query.toString();
        return request<FormResponsesResponse>(
          `/api/courses/${courseId}/forms/${formId}/responses${qs ? `?${qs}` : ''}`
        );
      },
    },

    knowledgeExchange: {
      listPosts: (params?: {
        tab?: string;
        sort?: string;
        search?: string;
        tag?: string;
        courseId?: string;
        page?: number;
        limit?: number;
      }) => {
        const query = new URLSearchParams();
        if (params?.tab) query.set('tab', params.tab);
        if (params?.sort) query.set('sort', params.sort);
        if (params?.search) query.set('search', params.search);
        if (params?.tag) query.set('tag', params.tag);
        if (params?.courseId) query.set('courseId', params.courseId);
        if (params?.page) query.set('page', String(params.page));
        if (params?.limit) query.set('limit', String(params.limit));
        const qs = query.toString();
        return request<KxFeedResponse>(`/api/knowledge-exchange/posts${qs ? `?${qs}` : ''}`);
      },
    },
  };
}

export type MeetingStatus = 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED';
export type MeetingProvider = 'GOOGLE_MEET' | 'GOOGLE_CLASSROOM' | 'ZOOM' | 'MICROSOFT_TEAMS' | 'OTHER';

export interface ClassMeetingItem {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  createdById: string;
  title: string;
  description: string | null;
  provider: MeetingProvider;
  joinUrl?: string;
  scheduledAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
  status: MeetingStatus;
  derivedStatus: MeetingStatus;
  primaryTimeIso: string;
  formattedPrimaryDateTime: string;
  formattedStartedTime: string | null;
  formattedEndedTime: string | null;
  durationLabel: string | null;
  joinCount?: number;
  hasJoined?: boolean;
  createdAt: string;
}

export interface MeetingAttendee {
  userId: string;
  name: string;
  studentNumber: string | null;
  avatarUrl: string | null;
  joinedAt: string;
  formattedJoinedAt: string;
}

export interface MeetingAttendanceResponse {
  meetingId: string;
  totalAttendees: number;
  attendees: MeetingAttendee[];
}

export interface CreateMeetingInput {
  courseId: string;
  title: string;
  description?: string;
  joinUrl: string;
  scheduledAt?: string;
  startNow?: boolean;
}

export interface MeetingsListResponse {
  meetings: ClassMeetingItem[];
  nextCursor: string | null;
}

export interface DailySeriesItem {
  date: string;
  count: number;
}

export interface StudentCourseParticipation {
  courseId: string;
  courseTitle: string;
  courseCode: string;
  engagementScore: number;
  trend: 'improving' | 'declining' | 'stable';
  dailySeries: DailySeriesItem[];
  onTimeRate: number | null;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  reasons: string[];
  lastActivityAt: string | null;
  hasEnoughData: boolean;
}

export interface StudentParticipationResponse {
  courses: StudentCourseParticipation[];
}

export interface DailyFocusStat {
  date: string;
  label: string;
  focusedMinutes: number;
}

export interface FocusSummaryResponse {
  focusedMinutesThisWeek: number;
  focusedMinutesLastWeek: number;
  completedSessionsThisWeek: number;
  averageTabSwitchesThisWeek: number;
  longestCompletedSessionMinutes: number;
  sevenDaySeries: DailyFocusStat[];
  activeSessionId: string | null;
}

export type SuggestionPriority = 1 | 2 | 3 | 4 | 5;
export type SuggestionCategory = 'OVERDUE' | 'DUE_SOON' | 'ENGAGEMENT' | 'FOCUS' | 'ON_TRACK';

export interface StudySuggestion {
  id: string;
  title: string;
  detail: string;
  href: string;
  priority: SuggestionPriority;
  category: SuggestionCategory;
}

export interface StudySuggestionsResponse {
  suggestions: StudySuggestion[];
}

export interface KxPostAuthor {
  id: string | null;
  name: string;
  role: string | null;
  email: string | null;
  studentNumber: string | null;
  avatarUrl: string | null;
  initials?: string;
}

export interface KxTagItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string | null;
  postCount: number;
}

export interface KxPostItem {
  id: string;
  title: string;
  body: string;
  postType: string;
  status: string;
  isAnonymous: boolean;
  authorId: string | null;
  instituteId: string;
  courseId: string | null;
  viewCount: number;
  voteCount: number;
  answerCount: number;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
  userVote: number;
  isBookmarked: boolean;
  author: KxPostAuthor;
  tags: KxTagItem[];
}

export interface KxFeedResponse {
  posts: KxPostItem[];
  totalCount: number;
  page: number;
  totalPages: number;
}

export interface InstructorAtRiskReason {
  detail: string;
  code?: string;
}

export interface InstructorAtRiskEntry {
  studentId: string;
  name: string;
  courseTitle: string;
  courseId: string;
  riskLevel: 'HIGH';
  reasons: InstructorAtRiskReason[];
}

export interface InstructorAtRiskSummaryResponse {
  entries: InstructorAtRiskEntry[];
}

export interface CourseParticipationStudentRow {
  studentId: string;
  name: string;
  email: string;
  studentNumber?: string | null;
  avatarUrl: string | null;
  engagementScore: number;
  trend: 'UP' | 'DOWN' | 'STABLE' | 'improving' | 'declining' | 'stable';
  lastActivityAt: string | null;
  overdueCount: number;
  daysInactive?: number;
  gradeAvg: number | null;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  riskScore: number;
  suggestedAction?: string;
  reasons: Array<{ code?: string; type?: string; detail: string; severity?: string; suggestedAction?: string }>;
  dailySeries: Array<{ date: string; count: number }>;
  computedAt: string | null;
}

export interface CourseParticipationKpis {
  activeThisWeek: number;
  avgEngagement: number;
  highCount: number;
  mediumCount: number;
}

export interface CourseParticipationDetailResponse {
  students: CourseParticipationStudentRow[];
  kpis: CourseParticipationKpis;
  courseDaily: Array<{ date: string; count: number }>;
  computedAt: string | null;
}

export interface CourseBroadcastItem {
  id: string;
  senderId: string;
  message: string;
  category: string;
  scope: string;
  scopeLabel?: string;
  recipientCount: number;
  createdAt: string;
  senderName?: string;
  senderAvatar?: string | null;
}

export interface CourseBroadcastEnrolledStudent {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
}

export interface CourseBroadcastResponse {
  broadcasts: CourseBroadcastItem[];
  enrolledStudents: CourseBroadcastEnrolledStudent[];
}

export interface CreateBroadcastResponse {
  success: boolean;
  broadcast: CourseBroadcastItem;
}

export interface CourseFormItem {
  id: string;
  title: string;
  description: string | null;
  type: string;
  status: string;
  timeLimitMinutes: number | null;
  maxAttempts: number | null;
  passingScore: number | null;
  dueDate: string | null;
  createdAt: string;
  _count?: {
    questions: number;
    attempts: number;
  };
}

export interface CourseFormsResponse {
  forms: CourseFormItem[];
}

export interface FormAttemptUser {
  id: string;
  name: string;
  email: string;
  studentNumber: string | null;
  avatarUrl: string | null;
}

export interface FormAttemptItem {
  id: string;
  formId: string;
  userId: string;
  status: string;
  score: number | null;
  maxScore: number | null;
  percentage: number | null;
  startedAt: string;
  submittedAt: string | null;
  user: FormAttemptUser;
}

export interface FormResponsesResponse {
  attempts: FormAttemptItem[];
}

export type IteLectureSourceType = 'UPLOAD' | 'YOUTUBE' | 'DRIVE';

export interface IteLectureCourseSummary {
  id: string;
  code: string;
  title: string;
  section: string;
  displayLabel: string;
}

export interface IteLectureProgressSummary {
  lastPositionSeconds: number;
  watchedSeconds: number;
  durationSeconds: number;
  percentWatched: number;
  completedAt: string | null;
  lastWatchedAt: string | null;
  status: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
}

export interface IteLectureVideoItem {
  id: string;
  title: string;
  description: string | null;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  courseSection: string;
  courseLabel: string;
  sourceType: IteLectureSourceType;
  sourceLabel: 'Uploaded' | 'YouTube' | 'Google Drive';
  externalVideoId: string | null;
  externalUrl: string | null;
  embedUrl: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSize: number | null;
  durationSeconds: number;
  uploadedById: string;
  uploadedByName: string;
  createdAt: string;
  updatedAt: string;
  streamUrl: string | null;
  isProgressTracked: boolean;
  canManage: boolean;
  canViewProgress: boolean;
  myProgress: IteLectureProgressSummary | null;
}

export interface IteLectureVideosListResponse {
  lectures: IteLectureVideoItem[];
  courses: IteLectureCourseSummary[];
}

export interface CreateIteLectureVideoInput {
  title: string;
  description?: string;
  courseId: string;
  sourceType: 'YOUTUBE' | 'DRIVE';
  externalUrl: string;
  durationSeconds?: number;
}




export class ApiClientError extends Error {
  constructor(
    public status: number,
    message: string,
    public errors?: Record<string, string[]>,
    public data?: any
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export type ApiClient = ReturnType<typeof createApiClient>;
