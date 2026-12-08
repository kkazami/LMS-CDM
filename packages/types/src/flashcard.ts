export interface FlashcardDeck {
  id: string;
  title: string;
  description: string;
  tags: string[];
  color: string;
  courseId: string | null;
  courseTitle: string | null;
  creatorId: string;
  instituteId: string;
  isArchived: boolean;
  cardCount: number;
  correctCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface FlashcardCard {
  id: string;
  deckId: string;
  front: string;
  back: string;
  hint: string;
  attachments: FlashcardAttachment[];
  orderIndex: number;
  progress?: FlashcardCardProgress;
  createdAt: string;
  updatedAt: string;
}

export interface FlashcardAttachment {
  type: "image" | "code";
  url: string;
  label: string;
}

export type FlashcardStatus = "unseen" | "correct" | "incorrect";

export interface FlashcardCardProgress {
  status: FlashcardStatus;
  attemptCount: number;
  correctCount: number;
  lastAnswer: string;
  lastReviewedAt: string | null;
}

export interface FlashcardStudyStats {
  totalCards: number;
  correct: number;
  incorrect: number;
  unseen: number;
}

/** A student who can receive a shared deck (ICS). Email is never exposed. */
export interface FlashcardShareRecipient {
  id: string;
  name: string;
  section: string;
  avatarUrl: string | null;
  isClassmate: boolean;
  /** Status of this deck's share with them, when a deckId was given. */
  shareStatus: FlashcardShareStatus | null;
}

export type FlashcardShareStatus = "PENDING" | "ADDED" | "DISMISSED";

/** A deck a classmate sent you that you have not added or dismissed yet. */
export interface ReceivedFlashcardShare {
  id: string;
  deckId: string;
  title: string;
  description: string;
  color: string;
  tags: string[];
  cardCount: number;
  senderName: string;
  message: string;
  createdAt: string;
}

export interface FlashcardShareDetail extends ReceivedFlashcardShare {
  cards: Array<{ id: string; front: string; back: string; hint: string }>;
}

export interface SentFlashcardShare {
  id: string;
  recipientId: string;
  recipientName: string;
  status: FlashcardShareStatus;
  createdAt: string;
}

/** A card produced by file-to-flashcard generation, before it is saved. */
export interface GeneratedFlashcard {
  front: string;
  back: string;
  hint?: string;
}

/** Page/slide structure of a file chosen for flashcard generation. */
export interface FlashcardFileInfo {
  fileType: "pdf" | "pptx" | "unsupported";
  totalSlides: number | null;
  totalPages: number | null;
  slideTitles: string[] | null;
}
