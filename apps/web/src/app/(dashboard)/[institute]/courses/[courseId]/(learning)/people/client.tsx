"use client";

import { useRef, useState, useTransition } from "react";
import type { InstituteTheme } from "@/lib/theme";
import Button from "@/components/common/Button";
import Input from "@/components/common/Input";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import Modal from "@/components/common/Modal";
import Badge from "@/components/common/Badge";
import UserAvatar from "@/components/common/UserAvatar";
import UserMiniCard from "@/components/common/UserMiniCard";
import { toast } from "@/components/common/Toast";
import PrivateCommentDrawer from "@/components/courses/PrivateCommentDrawer";
import { canOpenFeedbackDrawer, getFeedbackDrawerCopy } from "@/lib/ite/people-drawer-rules";
import {
  approveEnrollment,
  declineEnrollment,
  approveAllPending,
  removeStudent,
  sendPrivateComment,
  getPrivateComments,
  createStudentGroup,
  deleteStudentGroup,
} from "./actions";
import {
  Check,
  X,
  MessageSquare,
  Users,
  Plus,
  Trash2,
  UserMinus,
  CheckCircle2,
  Clock,
  Crown,
} from "lucide-react";
import { appConfirm } from "@/components/common/AppDialogs";

interface Student {
  enrollmentId: string;
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
}

interface PendingRequest {
  enrollmentId: string;
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  createdAt: string;
}

interface StudentGroupData {
  id: string;
  groupName: string;
  members: { id: string; name: string }[];
}

interface Comment {
  id: string;
  content: string;
  sentiment: string | null;
  createdAt: string | Date;
  sender: { id: string; name: string };
}

const studentsPerPage = 30;

export default function PeopleClient({
  courseId,
  instituteCode,
  theme,
  instructor,
  enrolledStudents,
  pendingRequests,
  studentGroups,
  canManage,
  canMessageInstructor,
  initialThread,
  currentUserId,
}: {
  courseId: string;
  instituteCode: string;
  theme: InstituteTheme;
  instructor: { id: string; name: string; email: string; avatarUrl: string | null } | null;
  enrolledStudents: Student[];
  pendingRequests: PendingRequest[];
  studentGroups: StudentGroupData[];
  canManage: boolean;
  canMessageInstructor: boolean;
  initialThread: Comment[] | null;
  currentUserId: string;
}) {
  const isIte = instituteCode?.toLowerCase() === "ite";
  const [studentSearch, setStudentSearch] = useState("");
  const [studentPage, setStudentPage] = useState(1);
  const studentsHeading = useRef<HTMLHeadingElement>(null);
  const search = studentSearch.trim().toLowerCase();
  const matchingStudents = search
    ? enrolledStudents.filter(({ name, email }) => name.toLowerCase().includes(search) || email.toLowerCase().includes(search))
    : enrolledStudents;
  const pageCount = Math.max(1, Math.ceil(matchingStudents.length / studentsPerPage));
  const currentPage = Math.min(studentPage, pageCount);
  const firstStudent = (currentPage - 1) * studentsPerPage;
  const visibleStudents = matchingStudents.slice(firstStudent, firstStudent + studentsPerPage);
  const [studentToRemove, setStudentToRemove] = useState<Student | null>(null);
  const [removalError, setRemovalError] = useState("");
  const [removing, startRemoval] = useTransition();
  // Private comment drawer state
  const [drawerOpen, setDrawerOpen] = useState(initialThread !== null);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [drawerTarget, setDrawerTarget] = useState<{
    id: string;
    name: string;
    avatarUrl: string | null;
    role: "STUDENT" | "PROFESSOR";
  } | null>(initialThread && instructor ? { ...instructor, role: "PROFESSOR" } : null);
  const [comments, setComments] = useState<Comment[]>(initialThread ?? []);
  const [sendingComment, setSendingComment] = useState(false);

  // Group creation modal state
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(
    new Set()
  );

  // MiniCard state
  const [miniCard, setMiniCard] = useState<{
    userId: string;
    anchorRect: DOMRect;
    anchorElement?: HTMLElement;
  } | null>(null);

  const openCommentDrawer = async (student: Student) => {
    if (
      !canOpenFeedbackDrawer({
        userRole: canManage ? "PROFESSOR" : "STUDENT",
        targetRole: "STUDENT",
        instituteCode,
        action: "message_button",
      })
    ) {
      return;
    }
    setSelectedStudent(student);
    setDrawerTarget({
      id: student.id,
      name: student.name,
      avatarUrl: student.avatarUrl,
      role: "STUDENT",
    });
    setDrawerOpen(true);
    // Fetch comments
    const fetchedComments = await getPrivateComments(courseId, student.id, instituteCode);
    setComments(
      fetchedComments.map((c) => ({
        ...c,
        createdAt:
          c.createdAt instanceof Date
            ? c.createdAt.toISOString()
            : c.createdAt,
      }))
    );
  };

  const openInstructorDrawer = async (inst: {
    id: string;
    name: string;
    avatarUrl: string | null;
  }) => {
    if (!canMessageInstructor) return;
    setSelectedStudent(null);
    setDrawerTarget({
      id: inst.id,
      name: inst.name,
      avatarUrl: inst.avatarUrl,
      role: "PROFESSOR",
    });
    setDrawerOpen(true);
    // Fetch comments
    const fetchedComments = await getPrivateComments(courseId, inst.id, instituteCode);
    setComments(
      fetchedComments.map((c) => ({
        ...c,
        createdAt:
          c.createdAt instanceof Date
            ? c.createdAt.toISOString()
            : c.createdAt,
      }))
    );
  };

  const handleCloseDrawer = () => {
    setDrawerOpen(false);
    setSelectedStudent(null);
    setDrawerTarget(null);
  };

  const handleSendComment = async (content: string) => {
    const recipientId = drawerTarget?.id || selectedStudent?.id;
    if (!recipientId) return false;
    setSendingComment(true);
    try {
      await sendPrivateComment(
        courseId,
        recipientId,
        content,
        instituteCode
      );
    } catch {
      toast.error("Message could not send", "Try again in a moment.");
      setSendingComment(false);
      return false;
    }
    try {
      const updated = await getPrivateComments(courseId, recipientId, instituteCode);
      setComments(
        updated.map((c) => ({
          ...c,
          createdAt:
            c.createdAt instanceof Date
              ? c.createdAt.toISOString()
              : c.createdAt,
        }))
      );
    } catch {
      toast.error("Message sent", "Reopen the conversation to refresh your messages.");
    } finally {
      setSendingComment(false);
    }
    return true;
  };

  const handleApprove = async (enrollmentId: string) => {
    await approveEnrollment(enrollmentId, courseId, instituteCode);
  };

  const handleDecline = async (enrollmentId: string) => {
    await declineEnrollment(enrollmentId, courseId, instituteCode);
  };

  const handleRemoveStudent = () => {
    if (!studentToRemove || removing) return;
    const student = studentToRemove;
    setRemovalError("");
    startRemoval(async () => {
      try {
        const result = await removeStudent(student.enrollmentId, courseId);
        if (!result.success) {
          setRemovalError(result.error);
          return;
        }
        setSelectedStudentIds((ids) => new Set([...ids].filter((id) => id !== student.id)));
        setStudentToRemove(null);
        toast.success("Student removed", `${student.name} no longer has access to this class.`);
      } catch {
        setRemovalError("Could not remove the student. Please try again.");
      }
    });
  };

  const handleApproveAll = async () => {
    if (
      await appConfirm({ title: 'Approve requests?', message: `Approve all ${pendingRequests.length} pending requests?`, confirmLabel: 'Approve all' })
    ) {
      await approveAllPending(courseId, instituteCode);
    }
  };

  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) return;
    if (selectedStudentIds.size === 0) {
      toast.error("Choose group members", "Select at least one student for the group.");
      return;
    }

    const result = await createStudentGroup(
      courseId,
      newGroupName.trim(),
      Array.from(selectedStudentIds),
      instituteCode
    );
    if (!result.success) {
      toast.error("Group could not be created", result.error);
      setSelectedStudentIds(new Set());
      return;
    }

    setGroupModalOpen(false);
    setNewGroupName("");
    setSelectedStudentIds(new Set());
  };

  const handleDeleteGroup = async (groupId: string) => {
    if (await appConfirm({ title: 'Delete group?', message: "Students won't be removed from the course.", confirmLabel: 'Delete group', destructive: true })) {
      await deleteStudentGroup(groupId, courseId, instituteCode);
    }
  };

  const toggleStudentSelection = (studentId: string) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) {
        next.delete(studentId);
      } else {
        next.add(studentId);
      }
      return next;
    });
  };

  const changeStudentPage = (page: number) => {
    setStudentPage(page);
    studentsHeading.current?.focus({ preventScroll: true });
    studentsHeading.current?.scrollIntoView({ block: "start" });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* ─── Instructor Section ─── */}
      <section>
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#8B92A5] mb-3">
          Instructor
        </h2>
        {instructor ? (
          <div className="flex items-center justify-between gap-3.5 rounded-2xl border border-slate-200/80 dark:border-white/5 bg-white dark:bg-[#141721] p-5 shadow-xs">
            <div className="flex items-center gap-3.5 min-w-0">
              <UserAvatar
                name={instructor.name}
                avatarUrl={instructor.avatarUrl}
                size="md"
                color={theme.colors.primary}
                onClick={(e: React.MouseEvent<HTMLElement>) => {
                  e.stopPropagation();
                  const el = e.currentTarget;
                  setMiniCard({
                    userId: instructor.id,
                    anchorRect: el.getBoundingClientRect(),
                    anchorElement: el,
                  });
                }}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[15px] sm:text-sm font-semibold sm:font-bold text-slate-900 dark:text-[#F0F2F8] truncate">
                    {instructor.name}
                  </span>
                  <Crown className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                </div>
                <span className="text-xs text-slate-500 dark:text-[#8B92A5] truncate block">{instructor.email}</span>
              </div>
            </div>

            {canMessageInstructor && (
              <button
                type="button"
                onClick={() => openInstructorDrawer(instructor)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition cursor-pointer shrink-0 ${
                  isIte
                    ? "bg-blue-600/10 text-blue-600 hover:bg-blue-600/20 dark:bg-blue-500/15 dark:text-blue-400 dark:hover:bg-blue-500/25"
                    : "bg-orange-500/10 text-orange-600 hover:bg-orange-500/20 dark:bg-orange-500/15 dark:text-orange-400 dark:hover:bg-orange-500/25"
                }`}
                aria-label={`Message instructor ${instructor.name}`}
              >
                <MessageSquare className="h-4 w-4" />
                <span>Message instructor</span>
              </button>
            )}
          </div>
        ) : (
          <p className="text-sm text-slate-400 dark:text-slate-500 italic">No instructor assigned</p>
        )}
      </section>

      {/* ─── Pending Requests ─── */}
      {canManage && pendingRequests.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#8B92A5] flex items-center gap-2">
              Pending Requests
              <Badge theme={theme}>
                <span>{pendingRequests.length}</span>
              </Badge>
            </h2>
            <Button
              theme={theme}
              variant="secondary"
              onClick={handleApproveAll}
            >
              <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
              Approve All
            </Button>
          </div>
          <div className="space-y-2">
            {pendingRequests.map((req) => (
              <div
                key={req.enrollmentId}
                className="flex items-center justify-between rounded-2xl border border-amber-500/20 bg-amber-500/10 px-5 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <UserAvatar
                    name={req.name}
                    avatarUrl={req.avatarUrl}
                    size="sm"
                    color="#F59E0B"
                    onClick={(e: React.MouseEvent<HTMLElement>) => {
                      const el = e.currentTarget;
                      setMiniCard({
                        userId: req.id,
                        anchorRect: el.getBoundingClientRect(),
                        anchorElement: el,
                      });
                    }}
                  />
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-[#F0F2F8]">
                      {req.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#8B92A5]">{req.email}</p>
                  </div>
                  <span className="flex items-center gap-1 text-[11px] text-slate-400 dark:text-[#8B92A5]">
                    <Clock className="h-3 w-3" />
                    {new Date(req.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleApprove(req.enrollmentId)}
                    className="rounded-xl bg-green-600 p-3 sm:p-2 text-white hover:bg-green-700 transition cursor-pointer shadow-xs"
                    aria-label="Approve"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleDecline(req.enrollmentId)}
                    className="rounded-xl bg-red-500 p-3 sm:p-2 text-white hover:bg-red-600 transition cursor-pointer shadow-xs"
                    aria-label="Decline"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ─── Enrolled Students ─── */}
      <section aria-labelledby="class-students-heading" className="space-y-3">
        <h2 id="class-students-heading" ref={studentsHeading} tabIndex={-1} className="scroll-mt-24 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#8B92A5]">
          Students ({enrolledStudents.length})
        </h2>
        <div className="max-w-md">
          <Input
            id="class-student-search"
            type="search"
            label="Search students"
            placeholder="Name or email"
            theme={theme}
            value={studentSearch}
            onChange={(event) => {
              setStudentSearch(event.target.value);
              setStudentPage(1);
            }}
          />
        </div>
        {visibleStudents.length === 0 ? (
          <p role="status" className="text-sm text-secondary-theme py-6 text-center rounded-2xl border border-theme bg-surface">
            {search ? "No students match your search." : "No students enrolled yet."}
          </p>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-white/5 bg-white dark:bg-[#141721] divide-y divide-slate-100 dark:divide-white/5 shadow-xs">
            {visibleStudents.map((student) => (
              <div
                key={student.id}
                onClick={() => {
                  if (canManage) {
                    openCommentDrawer(student);
                  }
                }}
                className={`flex items-center justify-between px-5 py-3.5 transition-colors hover:bg-slate-50/50 dark:hover:bg-white/[0.02] ${
                  canManage ? "cursor-pointer" : ""
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <UserAvatar
                    name={student.name}
                    avatarUrl={student.avatarUrl}
                    size="sm"
                    color={theme.colors.primary}
                    className="shrink-0"
                    onClick={(e: React.MouseEvent<HTMLElement>) => {
                      e.stopPropagation();
                      const el = e.currentTarget;
                      setMiniCard({
                        userId: student.id,
                        anchorRect: el.getBoundingClientRect(),
                        anchorElement: el,
                      });
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] sm:text-sm font-semibold text-slate-900 dark:text-[#F0F2F8] truncate">
                      {student.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#8B92A5] truncate">{student.email}</p>
                  </div>
                </div>

                {canManage && (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openCommentDrawer(student);
                      }}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center sm:min-h-0 sm:min-w-0 rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/5 dark:hover:text-[#F0F2F8] transition cursor-pointer"
                      aria-label={`Private message ${student.name}`}
                    >
                      <MessageSquare className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRemovalError("");
                        setStudentToRemove(student);
                      }}
                      className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl text-sm font-semibold text-slate-600 transition hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 sm:px-2.5 dark:text-slate-300 dark:hover:bg-red-500/10 dark:hover:text-red-300"
                      aria-label={`Remove ${student.name} from class`}
                      title="Remove from class"
                    >
                      <UserMinus className="h-4 w-4" aria-hidden="true" />
                      <span className="hidden sm:inline">Remove</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {visibleStudents.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="text-sm text-secondary-theme">
              Showing {firstStudent + 1}–{firstStudent + visibleStudents.length} of {matchingStudents.length} students
            </p>
            {pageCount > 1 && (
              <nav aria-label="Student pages" className="flex flex-wrap items-center gap-2">
                <Button type="button" theme={theme} variant="secondary" disabled={currentPage === 1} onClick={() => changeStudentPage(currentPage - 1)}>
                  Previous
                </Button>
                <span className="px-1 text-sm text-secondary-theme">Page {currentPage} of {pageCount}</span>
                <Button type="button" theme={theme} variant="secondary" disabled={currentPage === pageCount} onClick={() => changeStudentPage(currentPage + 1)}>
                  Next
                </Button>
              </nav>
            )}
          </div>
        )}
      </section>

      {studentToRemove && (
        <ConfirmDialog
          title="Remove student from class?"
          description={`${studentToRemove.name} will lose access to this class and be removed from its groups. Their grades and submissions will be kept.`}
          onClose={() => { if (!removing) setStudentToRemove(null); }}
        >
          {removalError && <p role="alert" className="mb-4 text-sm text-red-700 dark:text-red-300">{removalError}</p>}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:justify-end">
            <Button type="button" theme={theme} variant="secondary" disabled={removing} onClick={() => setStudentToRemove(null)}>
              Cancel
            </Button>
            <button
              type="button"
              disabled={removing}
              aria-busy={removing}
              onClick={handleRemoveStudent}
              className="min-h-11 w-full sm:w-auto cursor-pointer rounded-xl bg-red-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:cursor-wait disabled:opacity-60"
            >
              {removing ? "Removing…" : "Remove student"}
            </button>
          </div>
        </ConfirmDialog>
      )}

      {/* ─── Student Groups ─── */}
      {canManage && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#8B92A5]">
              Student Groups
            </h2>
            <Button
              theme={theme}
              variant="secondary"
              onClick={() => setGroupModalOpen(true)}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              New Group
            </Button>
          </div>

          {studentGroups.length === 0 ? (
            <p className="text-sm text-slate-400 dark:text-slate-500 py-6 text-center rounded-2xl border border-slate-200/80 dark:border-white/5 bg-white dark:bg-[#141721]">
              No groups created. Create groups to target specific students with classwork.
            </p>
          ) : (
            <div className="space-y-3">
              {studentGroups.map((group) => (
                <div
                  key={group.id}
                  className="rounded-2xl border border-slate-200/80 dark:border-white/5 bg-white dark:bg-[#141721] p-5 shadow-xs"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-slate-400 dark:text-slate-500" />
                      <h3 className="text-sm font-bold text-slate-900 dark:text-[#F0F2F8]">
                        {group.groupName}
                      </h3>
                      <span className="text-xs text-slate-400 dark:text-[#8B92A5]">
                        ({group.members.length} students)
                      </span>
                    </div>
                    <button
                      onClick={() => handleDeleteGroup(group.id)}
                      className="rounded-lg p-3 sm:p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400 transition cursor-pointer"
                      aria-label={`Delete group ${group.groupName}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {group.members.map((m) => (
                      <span
                        key={m.id}
                        className="rounded-lg bg-slate-100 dark:bg-white/5 border border-slate-200/60 dark:border-white/5 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-[#8B92A5]"
                      >
                        {m.name}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ─── Create Group Modal ─── */}
      <Modal
        open={groupModalOpen}
        title="Create Student Group"
        onClose={() => {
          setGroupModalOpen(false);
          setNewGroupName("");
          setSelectedStudentIds(new Set());
        }}
      >
        <div className="space-y-4">
          <div className="grid gap-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-[#F0F2F8]">
              Group Name
            </label>
            <input
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="e.g. Project Team A"
              className={`w-full rounded-xl border border-slate-200 dark:border-[#3D4460] bg-white dark:bg-[#1E2132] px-3 py-2 text-sm text-slate-900 dark:text-[#F0F2F8] outline-none placeholder:text-slate-400 ${
                isIte ? "focus:border-blue-600" : "focus:border-orange-500"
              }`}
            />
          </div>

          <div className="grid gap-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-[#F0F2F8]">
              Select Students ({selectedStudentIds.size} selected)
            </label>
            <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 bg-slate-50/50 dark:bg-white/[0.02]">
              {enrolledStudents.map((student) => (
                <label
                  key={student.id}
                  className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-slate-100/60 dark:hover:bg-white/5 transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={selectedStudentIds.has(student.id)}
                    onChange={() => toggleStudentSelection(student.id)}
                    className={`rounded border-slate-300 dark:border-white/20 ${
                      isIte ? "text-blue-600" : "text-[#F97316]"
                    }`}
                  />

                  <span className="text-xs font-medium text-slate-800 dark:text-[#F0F2F8]">{student.name}</span>
                  <span className="text-[11px] text-slate-400 dark:text-[#8B92A5]">{student.email}</span>
                </label>
              ))}
              {enrolledStudents.length === 0 && (
                <p className="px-3 py-4 text-xs text-slate-400 dark:text-slate-500 text-center">
                  No students enrolled yet
                </p>
              )}
            </div>
          </div>

          <Button theme={theme} onClick={handleCreateGroup} className="w-full">
            Create Group
          </Button>
        </div>
      </Modal>

      {/* ─── Private Comment Drawer ─── */}
      {(() => {
        const drawerCopy = getFeedbackDrawerCopy({
          userRole: canManage ? "PROFESSOR" : "STUDENT",
          targetRole: drawerTarget?.role || "STUDENT",
          targetName: drawerTarget?.name,
          instituteCode,
        });

        return (
          <PrivateCommentDrawer
            open={drawerOpen}
            onClose={handleCloseDrawer}
            theme={theme}
            targetName={drawerCopy.displayName}
            studentName={drawerCopy.displayName}
            studentId={drawerTarget?.id || selectedStudent?.id || ""}
            studentAvatarUrl={drawerTarget?.avatarUrl ?? selectedStudent?.avatarUrl}
            comments={comments}
            currentUserId={currentUserId}
            onSend={handleSendComment}
            sending={sendingComment}
            subtitle={drawerCopy.subtitle}
            emptyStateSubtitle={drawerCopy.emptyStateSubtitle}
            inputPlaceholder={drawerCopy.inputPlaceholder}
          />
        );
      })()}

      {/* ─── MiniCard Popover ─── */}
      {miniCard && (
        <UserMiniCard
          userId={miniCard.userId}
          instituteCode={instituteCode}
          anchorRect={miniCard.anchorRect}
          anchorElement={miniCard.anchorElement}
          onClose={() => setMiniCard(null)}
          theme={theme}
        />
      )}
    </div>
  );
}
