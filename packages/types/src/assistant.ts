/** ICS companion + assistant contracts shared by web, mobile and the API. */

export interface CompanionState {
  role: 'STUDENT' | 'INSTRUCTOR';
  level: number;
  exp: number;
  /** 0–100 progress toward the next level (students). */
  progressPercent: number;
  /** XP still needed to reach the next level (students). */
  expToNextLevel: number;
  selectedId: string;
  unlockedIds: string[];
  nextUnlock: { id: string; name: string; level: number } | null;
  /** Unlocks not yet celebrated. */
  newlyUnlocked: string[];
  hidden: boolean;
  /** Short LMS-aware nudges the companion may say. */
  nudges: CompanionNudge[];
}

export interface CompanionNudge {
  id: string;
  text: string;
  action?: AssistantAction;
}

/** A deep link the client renders as a button. Clients map `kind` to their own routes. */
export type AssistantAction =
  | { kind: 'assignment'; label: string; courseId: string; itemId: string }
  | { kind: 'submissions'; label: string; courseId: string; itemId: string }
  | { kind: 'course'; label: string; courseId: string }
  | { kind: 'grades'; label: string }
  | { kind: 'calendar'; label: string }
  | { kind: 'announcements'; label: string }
  | { kind: 'codelab'; label: string }
  | { kind: 'companions'; label: string }
  | { kind: 'help'; label: string };

export type AssistantSource = 'deadlines' | 'grades' | 'announcements' | 'codelab' | 'level' | 'help' | 'classes' | 'to_grade' | 'at_risk';

export interface AssistantMessageMeta {
  sources?: AssistantSource[];
  actions?: AssistantAction[];
}

export interface AssistantMessageDTO {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  meta?: AssistantMessageMeta | null;
}

export interface AssistantConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
  preview: string;
}

/** Server-sent events from POST /api/assistant/chat (one JSON object per `data:` line). */
export type AssistantStreamEvent =
  | { type: 'start'; conversationId: string; userMessageId: string }
  | { type: 'sources'; sources: AssistantSource[] }
  | { type: 'delta'; text: string }
  | { type: 'actions'; actions: AssistantAction[] }
  | { type: 'done'; messageId: string; title: string }
  | { type: 'error'; message: string; rateLimited?: boolean };

export const ASSISTANT_MESSAGE_LIMIT = 2000;
