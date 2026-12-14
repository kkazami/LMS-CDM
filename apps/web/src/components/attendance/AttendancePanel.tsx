'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { AttendanceCode, AttendanceLocation, AttendanceMode, AttendanceMutation, AttendanceMutationResult, AttendanceOverview, AttendanceRecord, AttendanceSession, AttendanceStatus, CreateAttendanceSession } from '@lms/types';
import { AttendanceSettings, actionClass, primaryActionClass, fieldClass } from './AttendanceSettings';
import { appConfirm, appPrompt } from "@/components/common/AppDialogs";
import { isReadableError } from '@/lib/readable-error';
const Scanner = dynamic(() => import('./AttendanceScanner'), { ssr: false });
const labels: Record<string, string> = { IN_PERSON: 'In person', LIVE_REMOTE: 'Live remote', ASYNCHRONOUS: 'Asynchronous', PRESENT: 'Present', TARDY: 'Tardy', ABSENT: 'Absent', EXCUSED: 'Excused', QR_SCANNED: 'QR scanned', SELF_REPORTED: 'Self-reported', REMOTE_CODE: 'Remote code · self-reported', INSTRUCTOR_APPROVED: 'Instructor approved', MANUAL: 'Instructor marked', AUTOMATIC: 'Automatic', NOT_CHECKED: 'Location not checked', NEARBY: 'Nearby location', OUTSIDE: 'Outside allowed area', UNCLEAR: 'Location unclear', DECLINED: 'Location not provided', MOCK_REPORTED: 'Device reported mock location' };
export const attendanceLabel = (value: string) => labels[value] ?? value;
const surface = 'rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 sm:p-6 shadow-[3px_5px_12px_rgba(0,0,0,0.05)]';
function date(value: string, timezone: string) { return new Intl.DateTimeFormat('en-GB', { timeZone: timezone, dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)); }
async function json<T>(url: string, init?: RequestInit): Promise<T> { const response = await fetch(url, { ...init, cache: 'no-store', headers: { 'Content-Type': 'application/json', ...init?.headers } }); const body = await response.json(); if (!response.ok) throw new Error(typeof body.message === 'string' ? body.message : 'Attendance unavailable. Please retry.'); return body as T; }

export default function AttendancePanel({ courseId, admin = false }: { courseId: string; admin?: boolean }) {
  const root = `/api/courses/${encodeURIComponent(courseId)}/attendance`;
  const [data, setData] = useState<AttendanceOverview>(); const [page, setPage] = useState(1);
  const [message, setMessage] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const [scanner, setScanner] = useState<string>(); const location = useRef<{ challenge?: string; location?: AttendanceLocation }>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [create, setCreate] = useState(false); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const load = useCallback(async () => { try { setData(await json<AttendanceOverview>(`${root}?page=${page}`)); setError(''); } catch (e) { setError(isReadableError(e) ? e.message : 'Attendance unavailable.'); } }, [root, page]);
  useEffect(() => { void load(); const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 15000); return () => clearInterval(timer); }, [load]);
  const act = async (input: AttendanceMutation) => { setBusy(true); setError(''); try { const result = await json<AttendanceMutationResult>(root, { method: 'POST', body: JSON.stringify(input) }); setMessage(result.message); if (input.action === 'CREATE_SESSION') setCreate(false); await load(); } catch (e) { setError(isReadableError(e) ? e.message : 'Please retry.'); } finally { setBusy(false); } };
  const locate = async (s: AttendanceSession) => {
    if (!s.requiresLocation) return {};
    if (!(await appConfirm({ title: 'Nearby attendance check', message: 'Allow one nearby-location check for this attendance submission? Your coordinates are used for the check and are not stored. You can request instructor approval without sharing location. See Privacy for retention details.', confirmLabel: 'Check location', cancelLabel: 'Not now' }))) return {};
    setMessage('Checking nearby location. You can request approval if location is unavailable.');
    try {
      const challenge = await json<{ challenge: string }>(`${root}/${s.id}/challenge`, { method: 'POST' });
      const position = await new Promise<GeolocationPosition>((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }));
      return { challenge: challenge.challenge, location: { latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy, timestamp: position.timestamp } };
    } catch { return {}; }
  };
  const checkIn = async (s: AttendanceSession) => {
    setBusy(true); location.current = await locate(s); setBusy(false);
    if (s.mode === 'IN_PERSON') setScanner(s.id);
    else { const code = s.liveCodeEnabled ? await appPrompt({ title: 'Enter attendance code', message: 'Enter the current eight-character code shared by your instructor.', label: 'Attendance code', confirmLabel: 'Check in' }) : undefined; if (code !== null) await act({ action: 'CHECK_IN', sessionId: s.id, code: code ?? undefined, ...location.current }); }
  };
  const exportCsv = async () => { setBusy(true); try { const response = await fetch(`${root}/export?${new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) })}`, { cache: 'no-store' }); if (!response.ok) throw new Error('Attendance export failed.'); const url = URL.createObjectURL(await response.blob()); const link = document.createElement('a'); link.href = url; link.download = 'attendance.csv'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); } catch (e) { setError(isReadableError(e) ? e.message : 'Export unavailable.'); } finally { setBusy(false); } };
  return <div className="mx-auto max-w-5xl space-y-6 text-[var(--text-primary)]">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-2xl font-bold tracking-tight">Attendance</h1><p className="mt-1 text-sm text-[var(--text-secondary)]">{data?.role === 'STUDENT' ? 'Check in and review your attendance in this class.' : data?.role === 'HELPER' ? 'Check in, and help take attendance while a session is open.' : 'Take attendance, review requests and keep class records clear.'}</p></div>{data?.enabled && data.role === 'MANAGER' && !data.course.archived && <button className={create ? actionClass : primaryActionClass} onClick={() => setCreate(!create)}>{create ? 'Close session form' : 'Start attendance'}</button>}</div>
    {message && <p role="status" className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-3 text-sm">{message}</p>}
    {error && <div role="alert" className="rounded-xl border border-red-400 p-3 text-sm"><p>{error}</p><button className={`${actionClass} mt-2`} onClick={() => void load()}>Retry</button></div>}
    {!data && !error && <p role="status">Loading attendance…</p>}
    {data && <>
      {!data.enabled && <div className={surface}><h2 className="font-semibold">Attendance is paused for this class</h2><p className="mt-2 text-sm text-[var(--text-secondary)]">Existing records remain available.</p></div>}
      {data.course.archived && <p className="text-sm">This class is archived. Attendance is read-only.</p>}
      {create && data.enabled && <CreateSession busy={busy} locationEnabled={data.phase >= 2 && data.policy.locationEnabled} timezone={data.policy.timezone} onCreate={async input => { await act({ action: 'CREATE_SESSION', input }); }} />}
      {data.sessions.length === 0 && <div className={surface}><h2 className="font-semibold">No attendance sessions yet</h2><p className="mt-2 text-sm text-[var(--text-secondary)]">Only sessions your instructor starts count toward attendance.</p></div>}
      {data.sessions.map(s => { const own = data.role === 'STUDENT' ? s.records : s.records.filter(r => r.studentId === data.viewerId); return <section key={s.id} className={surface} aria-label={s.title}>
        <div className="flex flex-wrap justify-between gap-3"><div><h2 className="text-lg font-bold">{s.title}</h2><p className="mt-1 text-sm text-[var(--text-secondary)]">{attendanceLabel(s.mode)} · {s.state === 'OPEN' ? 'Open' : s.state === 'CLOSED' ? 'Closed' : 'Cancelled'}</p></div>{s.mode !== 'IN_PERSON' && <span className="self-start rounded-lg border border-[var(--border-color)] px-3 py-1 text-sm">Self-reported</span>}</div>
        <p className="mt-3 text-sm">{date(s.opensAt, s.timezone)} – {date(s.closesAt, s.timezone)} · {s.timezone}</p>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">Tardy from {date(data.role === 'MANAGER' ? s.presentUntil : own[0]?.presentUntil ?? s.presentUntil, s.timezone)}. {s.requiresLocation ? `Nearby location required (${s.radius} m).` : 'Location is not checked.'}</p>
        {s.instructions && <p className="mt-3 whitespace-pre-wrap text-sm">{s.instructions}</p>}
        {data.role !== 'MANAGER' ? <><div className="mt-4 space-y-3">{own.map(r => <div key={r.id}><p className="font-semibold">{r.status ? attendanceLabel(r.status) : r.required ? 'Not marked' : 'Not required'}{r.markedAt && <span className="ml-2 text-sm font-normal">{date(r.markedAt, s.timezone)}</span>}</p>{r.source && <p className="mt-1 text-sm text-[var(--text-secondary)]">{attendanceLabel(r.source)} · {attendanceLabel(r.verification)}</p>}{!r.required && <p className="text-sm">{r.eligibilityReason}</p>}{r.approvedArrangement && <p className="text-sm">Approved arrangement: you can request instructor approval without an explanation.</p>}</div>)}
          {s.requests.map(r => <p key={r.id} className="text-sm">Request: {r.state.toLowerCase()}{r.decisionReason ? ` — ${r.decisionReason}` : ''}</p>)}
          {s.state === 'OPEN' && data.enabled && !data.course.archived && own.some(r => r.required && !r.status) && <div className="flex flex-wrap gap-3"><button className={primaryActionClass} disabled={busy} onClick={() => void checkIn(s)}>{s.mode === 'IN_PERSON' ? 'Scan QR code' : 'Check in'}</button>{data.phase >= 2 && !s.requests.length && <><details className="w-full text-sm"><summary className="min-h-11 cursor-pointer py-3">Optional note for instructor</summary><label htmlFor={`request-note-${s.id}`} className="sr-only">Optional attendance request note</label><textarea id={`request-note-${s.id}`} className={fieldClass} maxLength={500} rows={2} value={notes[s.id] ?? ''} onChange={e => setNotes({ ...notes, [s.id]: e.target.value })} /></details><button className={actionClass} disabled={busy} onClick={async () => { const payload = await locate(s); await act({ action: 'REQUEST', sessionId: s.id, reason: notes[s.id]?.trim() || undefined, ...payload }); }}>Request attendance approval</button>{s.requiresLocation && <button className={actionClass} disabled={busy} onClick={() => void act({ action: 'REQUEST', sessionId: s.id, reason: notes[s.id]?.trim() || undefined })}>Request approval without location</button>}</>}</div>}
        </div>{data.role === 'HELPER' && s.state === 'OPEN' && data.enabled && !data.course.archived && <><CodeDisplay root={root} session={s} /><SessionRoster session={s} role={data.role} viewerId={data.viewerId} archived={data.course.archived} busy={busy} act={act} /></>}</> : <>
          {s.state === 'OPEN' && data.enabled && !data.course.archived && <><CodeDisplay root={root} session={s} /><div className="mt-3 flex flex-wrap gap-2"><button disabled={busy} className={actionClass} onClick={async () => { if (await appConfirm({ title: 'Close attendance now?', message: 'Unmarked required students become absent.', confirmLabel: 'End attendance', destructive: true })) void act({ action: 'END', sessionId: s.id }); }}>End attendance</button>{(s.mode === 'IN_PERSON' || s.liveCodeEnabled) && <button disabled={busy} className={actionClass} onClick={() => void act({ action: 'REGENERATE', sessionId: s.id })}>Invalidate old codes</button>}</div></>}
          {admin && <button className={actionClass} disabled={busy} onClick={async () => { const reason = await appPrompt({ title: s.legalHold ? 'Release retention hold' : 'Place retention hold', message: s.legalHold ? 'Reason for releasing this retention hold' : 'Reason for placing a retention hold', label: 'Reason' }); if (reason) void act({ action: 'HOLD', sessionId: s.id, enabled: !s.legalHold, reason }); }}>{s.legalHold ? 'Release retention hold' : 'Place retention hold'}</button>}
          {data.role === 'MANAGER' && !data.course.archived && <button className={`${actionClass} mt-3`} disabled={busy} onClick={async () => { if (await appConfirm({ title: 'Cancel this session?', message: 'It will be excluded from attendance totals.', confirmLabel: 'Cancel session', cancelLabel: 'Keep session', destructive: true })) void act({ action: 'CANCEL', sessionId: s.id }); }}>Cancel session</button>}
          <SessionRoster session={s} role={data.role} viewerId={data.viewerId} archived={data.course.archived} busy={busy} act={act} />
          {data.role === 'MANAGER' && s.state === 'OPEN' && <label className="mt-4 block text-sm">Add an enrolled student to this session<select className={fieldClass} defaultValue="" disabled={busy} onChange={async e => { const select = e.target, studentId = select.value; if (studentId) { const reason = await appPrompt({ title: 'Add student to session', message: 'Why is this student being added?', label: 'Reason', confirmLabel: 'Add student' }); if (reason) void act({ action: 'ADD_STUDENT', sessionId: s.id, studentId, reason }); } select.value = ''; }}><option value="">Choose a student</option>{data.students.filter(student => !s.records.some(r => r.studentId === student.id && r.required)).map(student => <option key={student.id} value={student.id}>{student.name}</option>)}</select></label>}
          {data.phase >= 2 && s.requests.some(r => r.state === 'PENDING') && <div className="mt-6 border-t border-[var(--border-color)] pt-4"><h3 className="font-bold">Attendance requests</h3><button disabled={busy || data.course.archived || !s.requests.some(r => r.state === 'PENDING' && r.bulkEligible)} className={`${actionClass} my-3`} onClick={async () => { const requests = s.requests.filter(r => r.state === 'PENDING' && r.bulkEligible).map(r => ({ id: r.id, revision: r.revision })); if (await appConfirm({ title: 'Approve all requests?', message: `Approve these ${requests.length} requests? ${s.requiresLocation ? 'Location exceptions are excluded.' : 'Location was not checked.'}`, confirmLabel: 'Accept all' })) void act({ action: 'ACCEPT_ALL', sessionId: s.id, requests, acknowledgeUnverified: true }); }}>Accept All</button>{s.requests.filter(r => r.state === 'PENDING').map(r => <div key={r.id} className="border-t border-[var(--border-color)] py-4"><p className="font-semibold">{r.name}</p><p className="mt-1 text-sm">{date(r.submittedAt, s.timezone)} · {attendanceLabel(r.verification)}{r.approvedArrangement ? ' · Approved arrangement' : ''}</p>{r.reason && <p className="mt-1 text-sm">{r.reason}</p>}<div className="mt-3 flex gap-2"><button disabled={busy || data.course.archived} className={actionClass} onClick={async () => { let status: AttendanceStatus | undefined; let reason: string | undefined; if (!r.bulkEligible) { const answer = await appPrompt({ title: 'Location exception', message: 'Choose PRESENT, TARDY, ABSENT or EXCUSED for this location exception.', label: 'Status' }); if (!answer || !['PRESENT', 'TARDY', 'ABSENT', 'EXCUSED'].includes(answer.toUpperCase())) return; status = answer.toUpperCase() as AttendanceStatus; reason = await appPrompt({ title: 'Approve exception', message: 'Reason for approving this exception', label: 'Reason', confirmLabel: 'Approve', defaultValue: r.approvedArrangement ? 'Approved arrangement' : '' }) ?? undefined; if (!reason) return; } void act({ action: 'DECIDE', sessionId: s.id, requestId: r.id, revision: r.revision, accept: true, status, reason }); }}>Accept</button><button disabled={busy || data.course.archived} className={actionClass} onClick={async () => void act({ action: 'DECIDE', sessionId: s.id, requestId: r.id, revision: r.revision, accept: false, reason: await appPrompt({ title: 'Decline request', message: 'Optional explanation for the student. The request is declined either way.', label: 'Explanation', confirmLabel: 'Decline with note', cancelLabel: 'Decline without note' }) ?? undefined })}>Decline</button></div></div>)}</div>}
        </>}
      </section>; })}
      <div className="flex items-center justify-between gap-3"><button className={actionClass} disabled={page === 1} onClick={() => setPage(page - 1)}>Newer history</button><span className="text-sm">Page {page}</span><button className={actionClass} disabled={!data.hasMore} onClick={() => setPage(page + 1)}>Older history</button></div>
      {data.role === 'MANAGER' && data.phase >= 3 && data.summaries.length > 0 && <section className={surface}><h2 className="text-lg font-bold">Class summary</h2><p className="mt-1 text-sm text-[var(--text-secondary)]">Completed, required sessions only. Pending requests may change these records.</p>{data.summaries.map(s => <div key={s.studentId} className="border-b border-[var(--border-color)] py-3 text-sm"><p className="font-semibold">{s.name}</p><p>{s.present} present · {s.tardy} tardy · {s.absent} absent · {s.excused} excused</p>{s.absenceStreak >= data.settings.absenceThreshold && <p>{s.absenceStreak} absences in a row</p>}{s.tardyStreak >= data.settings.tardyThreshold && <p>{s.tardyStreak} tardies in a row</p>}{s.pending > 0 && <p>{s.pending} requests awaiting review</p>}</div>)}</section>}
      {data.role === 'MANAGER' && <section className={surface}><h2 className="font-bold">Export attendance</h2><p className="mt-1 text-sm text-[var(--text-secondary)]">Filter by the session opening date in its institute timezone.</p><div className="mt-3 flex flex-wrap items-end gap-3"><label className="text-sm">From<input type="date" className={fieldClass} value={from} onChange={e => setFrom(e.target.value)} /></label><label className="text-sm">To<input type="date" className={fieldClass} value={to} onChange={e => setTo(e.target.value)} /></label><button className={actionClass} disabled={busy} onClick={() => void exportCsv()}>Download CSV</button></div></section>}
      <AttendanceSettings data={data} admin={admin} busy={busy} act={act} />
    </>}
    {scanner && <Scanner onClose={() => setScanner(undefined)} onScan={(token: string) => { const sessionId = scanner; setScanner(undefined); void act({ action: 'CHECK_IN', sessionId, token, ...location.current }); }} />}
  </div>;
}

function SessionRoster({ session, role, viewerId, archived, busy, act }: { session: AttendanceSession; role: AttendanceOverview['role']; viewerId?: string; archived: boolean; busy: boolean; act: (input: AttendanceMutation) => Promise<void> }) {
  const [search, setSearch] = useState(''); const [page, setPage] = useState(0);
  const query = search.trim().toLocaleLowerCase();
  const matches = query ? session.records.filter(r => `${r.name} ${r.studentNumber ?? ''}`.toLocaleLowerCase().includes(query)) : [];
  const lastPage = Math.max(0, Math.ceil(matches.length / 5) - 1); const current = Math.min(page, lastPage);
  return <div className="mt-5 space-y-3">
    <label className="block text-sm font-semibold" htmlFor={`student-search-${session.id}`}>Find a student</label>
    <input id={`student-search-${session.id}`} type="search" className={fieldClass} placeholder="Type a name or student ID" value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} />
    <p role="status" className="text-sm text-[var(--text-secondary)]">{!query ? `${session.records.length} students. Search to view or mark attendance.` : !matches.length ? 'No students match your search.' : `${current * 5 + 1}–${Math.min((current + 1) * 5, matches.length)} of ${matches.length} matching students`}</p>
    <div className="divide-y divide-[var(--border-color)]">{matches.slice(current * 5, (current + 1) * 5).map(r => <RecordRow key={r.id} record={r} session={session} writable={!archived && session.state !== 'CANCELLED' && (role === 'MANAGER' || session.state === 'OPEN' && r.studentId !== viewerId && r.required && (!r.status || r.source === 'AUTOMATIC'))} canExcuse={role === 'MANAGER'} busy={busy} act={act} />)}</div>
    {matches.length > 5 && <div className="flex items-center justify-between gap-3"><button className={actionClass} disabled={current === 0} onClick={() => setPage(current - 1)}>Previous students</button><button className={actionClass} disabled={current === lastPage} onClick={() => setPage(current + 1)}>Next students</button></div>}
  </div>;
}
function RecordRow({ record: r, session, writable, canExcuse, busy, act }: { record: AttendanceRecord; session: AttendanceSession; writable: boolean; canExcuse: boolean; busy: boolean; act: (input: AttendanceMutation) => Promise<void> }) {
  const [status, setStatus] = useState<AttendanceStatus>(r.status ?? 'PRESENT'); const [reason, setReason] = useState('');
  return <div className="py-4"><div className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-semibold">{r.name}</span><span className="text-sm">{r.status ? attendanceLabel(r.status) : r.required ? 'Not marked' : 'Not required'}</span></div><p className="mt-1 text-sm text-[var(--text-secondary)]">{r.source && `${attendanceLabel(r.source)} · `}{attendanceLabel(r.verification)}{r.approvedArrangement ? ' · Approved arrangement' : ''}</p>{writable && <details className="mt-3"><summary className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-[var(--border-color)] px-4 text-sm font-semibold">Mark attendance</summary><form className="mt-3 flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); void act({ action: 'MARK', sessionId: session.id, recordId: r.id, status, reason, revision: r.revision }); }}><label className="sr-only" htmlFor={`status-${r.id}`}>Status for {r.name}</label><select id={`status-${r.id}`} className={`${fieldClass} w-auto`} value={status} onChange={e => setStatus(e.target.value as AttendanceStatus)}>{(['PRESENT', 'TARDY', 'ABSENT', 'EXCUSED'] as const).filter(value => canExcuse || value !== 'EXCUSED').map(value => <option key={value} value={value}>{attendanceLabel(value)}</option>)}</select><label className="sr-only" htmlFor={`reason-${r.id}`}>Reason for marking {r.name}</label><input id={`reason-${r.id}`} className={`${fieldClass} min-w-0 flex-1`} required maxLength={500} placeholder="Reason for this mark" value={reason} onChange={e => setReason(e.target.value)} /><button className={actionClass} disabled={busy}>Save</button></form></details>}</div>;
}
function CodeDisplay({ root, session }: { root: string; session: AttendanceSession }) {
  const container = useRef<HTMLDivElement>(null); const [code, setCode] = useState<AttendanceCode>(); const [error, setError] = useState('');
  const usesCode = session.mode === 'IN_PERSON' || session.liveCodeEnabled;
  const [clock, setClock] = useState(Date.now()); const offset = useRef(0);
  useEffect(() => { const timer = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    if (!usesCode) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        if (document.hidden) {
          setCode(undefined);
          return;
        }
        const result = await json<AttendanceCode>(`${root}/${session.id}/codes`, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        });
        if (controller.signal.aborted) return;
        const receivedAt = Date.now();
        offset.current = receivedAt - Date.parse(result.serverTime);
        setClock(receivedAt);
        setCode(result);
        setError('');
      } catch (cause) {
        if (controller.signal.aborted) return;
        setCode(undefined);
        setError(cause instanceof Error && cause.name === 'Error' ? cause.message : 'Code unavailable. Reconnecting…');
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(() => void load(), 5000);
      }
    };
    void load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [root, session.id, usesCode]);
  const fresh = code && clock - offset.current < Date.parse(code.expiresAt);
  const seconds = Math.max(0, Math.ceil((Date.parse(session.closesAt) - (clock - offset.current)) / 1000));
  if (!usesCode) return <p className="mt-3 text-sm">Students can check in directly during this window. Attendance is self-reported.</p>;
  return <div ref={container} className="mt-4 flex flex-col items-center gap-3 rounded-xl bg-[var(--bg-surface)] p-4 text-[var(--text-primary)] fullscreen:justify-center fullscreen:[&_img]:max-w-[min(70vh,70vw)]">
    {error || code && !fresh ? <p role="alert">{error || 'Code unavailable. Reconnecting…'}</p> : code ? <>{code.qrImage && <img src={code.qrImage} width={224} height={224} alt="Current attendance QR" className="h-auto w-full max-w-56 rounded-lg bg-white" />}{code.code && <p className="font-mono text-3xl font-bold tracking-widest">{code.code}</p>}<p className="text-center text-sm">{session.title} · Codes refresh automatically.<br />Closes in {Math.floor(seconds / 60)}m {seconds % 60}s · {date(session.closesAt, session.timezone)}</p><button className={actionClass} onClick={() => document.fullscreenElement ? void document.exitFullscreen() : void container.current?.requestFullscreen()}>Toggle fullscreen</button></> : <p role="status">Loading code…</p>}
  </div>;
}
function CreateSession({ busy, locationEnabled, timezone, onCreate }: { busy: boolean; locationEnabled: boolean; timezone: string; onCreate: (input: CreateAttendanceSession) => Promise<void> }) {
  const [mode, setMode] = useState<AttendanceMode>('IN_PERSON');
  return <form className={`${surface} grid gap-4 sm:grid-cols-2`} onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); void onCreate({ title: String(f.get('title')), instructions: String(f.get('instructions')), mode, durationMinutes: Number(f.get('duration')), presentMinutes: f.get('present') ? Number(f.get('present')) : undefined, qrGraceSeconds: Number(f.get('grace') || 30), liveCodeEnabled: f.get('code') === 'on', requiresLocation: f.get('location') === 'on', radius: Number(f.get('radius') || 150) }); }}>
    <h2 className="font-bold sm:col-span-2">Start attendance · {timezone}</h2><label className="text-sm">Session title<input name="title" required maxLength={120} className={fieldClass} placeholder="e.g. Monday laboratory" /></label><label className="text-sm">Mode<select aria-label="Mode" className={fieldClass} value={mode} onChange={e => setMode(e.target.value as AttendanceMode)}><option value="IN_PERSON">In person</option><option value="LIVE_REMOTE">Live remote</option><option value="ASYNCHRONOUS">Asynchronous</option></select></label>
    <label className="text-sm">Open for (minutes)<input key={mode} name="duration" type="number" min={1} max={mode === 'ASYNCHRONOUS' ? 10080 : 480} defaultValue={mode === 'ASYNCHRONOUS' ? 1440 : 30} required className={fieldClass} /></label><label className="text-sm">Tardy after (minutes, optional)<input key={mode} name="present" type="number" min={0} max={10080} defaultValue={mode === 'ASYNCHRONOUS' ? '' : 10} className={fieldClass} /><span className="mt-1 block text-[var(--text-secondary)]">Blank uses the session default.</span></label>
    <label className="text-sm sm:col-span-2">Instructions<textarea name="instructions" maxLength={1000} className={fieldClass} rows={2} /></label>{mode === 'IN_PERSON' && <label className="text-sm">QR transmission grace (seconds)<input name="grace" type="number" min={3} max={60} defaultValue={30} className={fieldClass} /></label>}
    {mode === 'LIVE_REMOTE' && <label className="flex min-h-11 items-center gap-2 text-sm"><input name="code" type="checkbox" />Require a live code shared during class</label>}
    {mode === 'IN_PERSON' && locationEnabled && <><label className="flex min-h-11 items-center gap-2 text-sm"><input name="location" type="checkbox" />Require nearby location (saved class location)</label><label className="text-sm">Radius (metres)<input name="radius" type="number" min={100} max={500} defaultValue={150} className={fieldClass} /></label></>}
    <button className={primaryActionClass} disabled={busy}>Start this session</button>
  </form>;
}
