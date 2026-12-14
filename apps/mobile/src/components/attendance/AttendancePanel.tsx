import { TextInput } from '../ui/TextInput';
import { Text } from '../ui/Text';
import React, { useCallback, useRef, useState } from 'react';
import { AppState, Image, Share, StyleSheet, Switch, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useFocusEffect } from 'expo-router';
import { useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import type { AttendanceCode, AttendanceLocation, AttendanceMutation, AttendanceOverview, AttendanceRecord, AttendanceRequest, AttendanceSession, AttendanceStatus } from '@lms/types';
import { useAuthStore } from '../../stores/auth-store';
import { useTheme } from '../../hooks/useTheme';
import { Button } from '../common/Button';
import { FormModal } from '../ui/FormModal';
import { AttendanceForm } from './AttendanceForm';
import { AttendanceScanner } from './AttendanceScanner';
import { MoreHorizontal, Ban, RefreshCw, Square } from 'lucide-react-native';
import { useMobilePresentation } from '../presentation/MobilePresentation';
import { isIcsUser } from '../../lib/ite-eligibility';
import { ActionMenu } from '../ui/ActionMenu';
import { SurfacePressable } from '../motion/SurfacePressable';
import { showAlert } from '../ui/AppDialog';

const label = (value: string) => ({ IN_PERSON: 'In person', LIVE_REMOTE: 'Live remote', ASYNCHRONOUS: 'Asynchronous', SELF_REPORTED: 'Self-reported', QR_SCANNED: 'QR scanned', REMOTE_CODE: 'Remote code · self-reported', MANUAL: 'Instructor marked', INSTRUCTOR_APPROVED: 'Instructor approved', AUTOMATIC: 'Automatic', NOT_CHECKED: 'Location not checked', NEARBY: 'Nearby location', OUTSIDE: 'Outside allowed area', UNCLEAR: 'Location unclear', DECLINED: 'Location not provided', MOCK_REPORTED: 'Device reported mock location', PRESENT: 'Present', TARDY: 'Tardy', ABSENT: 'Absent', EXCUSED: 'Excused' }[value] ?? value);
const date = (value: string, timezone: string) => new Intl.DateTimeFormat('en-GB', { timeZone: timezone, dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const shortTime = (value: string, timezone: string) => new Intl.DateTimeFormat('en-US', { timeZone: timezone, hour: 'numeric', minute: '2-digit' }).format(new Date(value));
const shortDay = (value: string, timezone: string) => new Intl.DateTimeFormat('en-US', { timeZone: timezone, month: 'short', day: 'numeric' }).format(new Date(value));
/** "Dec 4, 6:52 – 8:22 PM", or with both days when it spans days. */
function shortRange(start: string, end: string, timezone: string) {
  const sameDay = shortDay(start, timezone) === shortDay(end, timezone);
  return sameDay ? `${shortDay(start, timezone)}, ${shortTime(start, timezone)} – ${shortTime(end, timezone)}`
    : `${shortDay(start, timezone)}, ${shortTime(start, timezone)} – ${shortDay(end, timezone)}, ${shortTime(end, timezone)}`;
}
const STATUS_COLORS: Record<string, string> = { PRESENT: '#16A34A', TARDY: '#D97706', ABSENT: '#DC2626', EXCUSED: '#2563EB', OPEN: '#16A34A' };
function StatusPill({ text, tone }: { text: string; tone?: string }) {
  const theme = useTheme();
  const color = tone ?? theme.colors.textSecondary;
  return <Text style={[styles.pill, { color, backgroundColor: `${color}1A` }]}>{text}</Text>;
}
function confirm(title: string, action: () => void) { showAlert(title, undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Confirm', onPress: action }]); }

export function AttendancePanel({ courseId }: { courseId: string }) {
  const api = useAuthStore(s => s.api); const theme = useTheme(); const me = useAuthStore(s => s.user?.id);
  const { isIcsV2 } = useMobilePresentation(); const calm = isIcsV2 && isIcsUser(useAuthStore(s => s.user));
  const [data, setData] = useState<AttendanceOverview>(); const [page, setPage] = useState(1); const [busy, setBusy] = useState(false); const [message, setMessage] = useState(''); const [error, setError] = useState(''); const [creating, setCreating] = useState(false);
  const [scan, setScan] = useState<string>(); const [codes, setCodes] = useState<{ sessionId: string; value: AttendanceCode }>(); const [codeSession, setCodeSession] = useState<string>(); const [code, setCode] = useState('');
  const [editing, setEditing] = useState<{ session: AttendanceSession; record: AttendanceRecord }>(); const [exception, setException] = useState<{ session: AttendanceSession; request: AttendanceRequest }>(); const [reason, setReason] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({}); const [noteSession, setNoteSession] = useState<string>();
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [showSettings, setShowSettings] = useState(false);
  const [clock, setClock] = useState(Date.now()); const clockOffset = useRef(0);
  const [permission, requestPermission] = useCameraPermissions(); const location = useRef<{ challenge?: string; location?: AttendanceLocation }>({});
  const load = useCallback(async () => { try { setData(await api.attendance.overview(courseId, page)); setError(''); } catch (e) { setError(e instanceof Error ? e.message : 'Attendance unavailable.'); } }, [api, courseId, page]);
  useFocusEffect(useCallback(() => { void load(); const timer = setInterval(() => { if (AppState.currentState === 'active') void load(); }, 15000); return () => { clearInterval(timer); setScan(undefined); setCodes(undefined); }; }, [load]));
  useFocusEffect(useCallback(() => { if (!codes) return; const id = codes.sessionId; const tick = setInterval(() => setClock(Date.now()), 1000); const timer = setInterval(() => { if (AppState.currentState !== 'active') { setCodes(undefined); return; } void api.attendance.codes(courseId, id).then(value => { clockOffset.current = Date.now() - Date.parse(value.serverTime); setCodes({ sessionId: id, value }); }).catch(() => setCodes(undefined)); }, 5000); return () => { clearInterval(timer); clearInterval(tick); }; }, [api, courseId, codes?.sessionId]));
  const act = async (input: AttendanceMutation) => { setBusy(true); setError(''); try { const result = await api.attendance.mutate(courseId, input); setMessage(result.message); if (input.action === 'CREATE_SESSION') setCreating(false); await load(); } catch (e) { setError(e instanceof Error ? e.message : 'Attendance unavailable.'); } finally { setBusy(false); } };
  const locate = async (s: AttendanceSession) => {
    if (!s.requiresLocation) return {};
    const consent = await new Promise<boolean>(resolve => showAlert('Nearby attendance check', 'Allow one location check? Coordinates are used to check distance and are not stored. You can request approval without sharing location. See Privacy for retention details.', [{ text: 'Not now', onPress: () => resolve(false) }, { text: 'Check location', onPress: () => resolve(true) }], { cancelable: true, onDismiss: () => resolve(false) }));
    if (!consent) return {};
    setMessage('Checking nearby location…');
    try { const challenge = await api.attendance.challenge(courseId, s.id); const allowed = await Location.requestForegroundPermissionsAsync(); if (!allowed.granted) return {}; const p = await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Location timed out.')), 20000))]); return { challenge: challenge.challenge, location: { latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy ?? 100001, timestamp: p.timestamp, mocked: p.mocked } }; } catch { return {}; }
  };
  const checkIn = async (s: AttendanceSession) => { setBusy(true); location.current = await locate(s); setBusy(false); if (s.mode === 'IN_PERSON') { const granted = permission?.granted || (await requestPermission()).granted; if (!granted) { showAlert('Camera unavailable', 'Use Request attendance approval instead.'); return; } setScan(s.id); } else if (s.liveCodeEnabled) { setCode(''); setCodeSession(s.id); } else await act({ action: 'CHECK_IN', sessionId: s.id }); };
  const card = [styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }, calm && styles.calmCard]; const ink = { color: theme.colors.text }; const muted = { color: theme.colors.textSecondary }; const input = [styles.input, { color: theme.colors.text, borderColor: theme.colors.border }];
  const closeAttendanceAction = () => { setCodeSession(undefined); setEditing(undefined); setException(undefined); };
  return <View style={styles.root}>{!calm && <><Text style={[styles.title, ink]}>Attendance</Text><Text style={muted}>Check in and keep your class attendance clear.</Text></>}{message ? <Text accessibilityLiveRegion="polite" style={ink}>{message}</Text> : null}{error ? <View style={card}><Text accessibilityRole="alert" style={ink}>{error}</Text><Button title="Retry" onPress={() => void load()} /></View> : null}{!data && !error ? <Text style={ink}>Loading attendance…</Text> : null}
    {data && <>{!data.enabled && <Text style={ink}>Attendance is not enabled for this class. Existing history remains available.</Text>}{data.course.archived && <Text style={ink}>Archived class — attendance is read-only.</Text>}{data.role === 'MANAGER' && data.enabled && !data.course.archived && <Button title={creating ? 'Close session form' : 'Start attendance'} onPress={() => setCreating(!creating)} />}{creating && <AttendanceForm busy={busy} locationEnabled={data.phase >= 2 && data.policy.locationEnabled} onCreate={input => act({ action: 'CREATE_SESSION', input })} />}
      {!data.sessions.length && <Text style={muted}>No sessions yet. Only sessions your instructor starts count.</Text>}
      {data.sessions.map(s => <View key={s.id} style={card}>{calm ? <View style={{ gap: 4 }}>
          <View style={styles.headRow}><Text numberOfLines={2} style={[styles.calmHeading, ink]}>{s.title}</Text><StatusPill text={s.state.charAt(0) + s.state.slice(1).toLowerCase()} tone={STATUS_COLORS[s.state]} /></View>
          <Text style={[styles.calmMeta, ink]}>{shortRange(s.opensAt, s.closesAt, s.timezone)}</Text>
          <Text style={[styles.calmMeta, muted]}>{label(s.mode)}{s.mode !== 'IN_PERSON' ? ' · Self-reported' : ''} · Tardy after {shortTime(data.role === 'STUDENT' ? s.records[0]?.presentUntil ?? s.presentUntil : s.presentUntil, s.timezone)} · {s.requiresLocation ? `Within ${s.radius} m` : 'No location check'}</Text>
        </View> : <><Text style={[styles.heading, ink]}>{s.title}</Text><Text style={muted}>{label(s.mode)} · {s.state.toLowerCase()}{s.mode !== 'IN_PERSON' ? ' · Self-reported' : ''}</Text><Text style={ink}>{date(s.opensAt, s.timezone)} – {date(s.closesAt, s.timezone)}</Text><Text style={muted}>{s.timezone} · Tardy from {date(data.role === 'STUDENT' ? s.records[0]?.presentUntil ?? s.presentUntil : s.presentUntil, s.timezone)}</Text><Text style={muted}>{s.requiresLocation ? `Nearby location required (${s.radius} m)` : 'Location not checked'}</Text></>}{s.instructions ? <Text style={ink}>{s.instructions}</Text> : null}
        <NativeRoster records={s.records} searchable={data.role === 'MANAGER' || data.role === 'HELPER' && s.state === 'OPEN'}>{r => <View key={r.id} style={[styles.record, { borderColor: theme.colors.border }, calm && styles.calmRecord]}>{calm ? <>
          <View style={styles.headRow}><Text numberOfLines={1} style={[styles.name, ink, { flex: 1 }]}>{data.role === 'STUDENT' ? 'Your attendance' : r.name}</Text><StatusPill text={r.status ? label(r.status) : r.required ? 'Not marked' : 'Not required'} tone={r.status ? STATUS_COLORS[r.status] : undefined} /></View>
          <Text style={[styles.calmMeta, muted]}>{r.source ? `${label(r.source)} · ` : ''}{r.markedAt ? shortRange(r.markedAt, r.markedAt, s.timezone).split(' – ')[0] : label(r.verification)}</Text>
        </> : <><Text style={[styles.name, ink]}>{data.role === 'STUDENT' ? 'Your attendance' : r.name}: {r.status ? label(r.status) : r.required ? 'Not marked' : 'Not required'}</Text><Text style={muted}>{r.source ? `${label(r.source)} · ` : ''}{label(r.verification)}</Text>{r.markedAt && <Text style={muted}>{date(r.markedAt, s.timezone)}</Text>}</>}{r.approvedArrangement && <Text style={muted}>Approved arrangement</Text>}{r.eligibilityReason ? <Text style={muted}>{r.eligibilityReason}</Text> : null}{data.role !== 'STUDENT' && !data.course.archived && s.state !== 'CANCELLED' && (data.role === 'MANAGER' || s.state === 'OPEN' && r.studentId !== me && r.required && (!r.status || r.source === 'AUTOMATIC')) && <Button title="Mark attendance" variant="outline" disabled={busy} onPress={() => { setReason(''); setEditing({ session: s, record: r }); }} />}</View>}</NativeRoster>
        {data.role !== 'MANAGER' && s.state === 'OPEN' && data.enabled && !data.course.archived && s.records.some(r => (data.role === 'STUDENT' || r.studentId === me) && r.required && !r.status) && <><Button title={s.mode === 'IN_PERSON' ? 'Scan QR code' : 'Check in'} loading={busy} onPress={() => void checkIn(s)} />{data.phase >= 2 && !s.requests.length && <><Button title="Optional note for instructor" variant="outline" onPress={() => setNoteSession(noteSession === s.id ? undefined : s.id)} />{noteSession === s.id && <TextInput accessibilityLabel="Optional attendance request note" multiline maxLength={500} style={input} value={notes[s.id] ?? ''} onChangeText={value => setNotes({ ...notes, [s.id]: value })} />}<Button title="Request attendance approval" variant="outline" disabled={busy} onPress={async () => { const verified = await locate(s); await act({ action: 'REQUEST', sessionId: s.id, reason: notes[s.id]?.trim() || undefined, ...verified }); }} />{s.requiresLocation && <Button title="Request approval without location" variant="outline" disabled={busy} onPress={() => void act({ action: 'REQUEST', sessionId: s.id, reason: notes[s.id]?.trim() || undefined })} />}</>}</>}
        {calm && data.role !== 'STUDENT' && s.state === 'OPEN' && data.enabled && !data.course.archived ? <View style={styles.actionRow}>
          {(s.mode === 'IN_PERSON' || s.liveCodeEnabled) && <View style={{ flex: 1 }}><Button title="Show code" disabled={busy} onPress={() => { void api.attendance.codes(courseId, s.id).then(value => { clockOffset.current = Date.now() - Date.parse(value.serverTime); setClock(Date.now()); setCodes({ sessionId: s.id, value }); }).catch(e => setError(e instanceof Error ? e.message : 'Code unavailable.')); }} /></View>}
          {data.role === 'MANAGER' && <ActionMenu title={s.title} items={[
            { label: 'End Attendance', icon: Square, disabled: busy, onPress: () => confirm('Close attendance? Unmarked required students become absent.', () => void act({ action: 'END', sessionId: s.id })) },
            ...((s.mode === 'IN_PERSON' || s.liveCodeEnabled) ? [{ label: 'Invalidate Old Codes', icon: RefreshCw, disabled: busy, onPress: () => void act({ action: 'REGENERATE', sessionId: s.id }) }] : []),
            { label: 'Cancel Session', icon: Ban, destructive: true, disabled: busy, onPress: () => confirm('Exclude this session from attendance totals?', () => void act({ action: 'CANCEL', sessionId: s.id })) },
          ]} trigger={open => <SurfacePressable accessibilityRole="button" accessibilityLabel={`More actions for ${s.title}`} onPress={open} style={[styles.moreButton, { backgroundColor: theme.colors.cardSecondary }]}><MoreHorizontal size={20} color={theme.colors.text} /></SurfacePressable>} />}
        </View> : <>{data.role !== 'STUDENT' && s.state === 'OPEN' && data.enabled && !data.course.archived && <>{(s.mode === 'IN_PERSON' || s.liveCodeEnabled) && <Button title="Show attendance code" disabled={busy} onPress={() => { void api.attendance.codes(courseId, s.id).then(value => { clockOffset.current = Date.now() - Date.parse(value.serverTime); setClock(Date.now()); setCodes({ sessionId: s.id, value }); }).catch(e => setError(e instanceof Error ? e.message : 'Code unavailable.')); }} />}{data.role === 'MANAGER' && <Button title="End attendance" variant="outline" disabled={busy} onPress={() => confirm('Close attendance? Unmarked required students become absent.', () => void act({ action: 'END', sessionId: s.id }))} />}{data.role === 'MANAGER' && (s.mode === 'IN_PERSON' || s.liveCodeEnabled) && <Button title="Invalidate old codes" variant="outline" disabled={busy} onPress={() => void act({ action: 'REGENERATE', sessionId: s.id })} />}</>}
        {data.role === 'MANAGER' && s.state !== 'CANCELLED' && !data.course.archived && <Button title="Cancel session" variant="outline" disabled={busy} onPress={() => confirm('Exclude this session from attendance totals?', () => void act({ action: 'CANCEL', sessionId: s.id }))} />}</>}
        {s.requests.map(r => <View key={r.id} style={styles.record}><Text style={[styles.name, ink]}>{data.role !== 'STUDENT' ? `${r.name} — ` : ''}Request {r.state.toLowerCase()}</Text><Text style={muted}>{date(r.submittedAt, s.timezone)} · {label(r.verification)}{r.approvedArrangement ? ' · Approved arrangement' : ''}</Text>{r.reason && <Text style={ink}>{r.reason}</Text>}{r.decisionReason && <Text style={ink}>{r.decisionReason}</Text>}{data.role === 'MANAGER' && r.state === 'PENDING' && !data.course.archived && <View style={styles.row}><Button title="Accept" disabled={busy} onPress={() => { if (!r.bulkEligible) { setReason(r.approvedArrangement ? 'Approved arrangement' : ''); setException({ session: s, request: r }); } else void act({ action: 'DECIDE', sessionId: s.id, requestId: r.id, revision: r.revision, accept: true }); }} /><Button title="Decline" variant="outline" disabled={busy} onPress={() => void act({ action: 'DECIDE', sessionId: s.id, requestId: r.id, revision: r.revision, accept: false })} /></View>}</View>)}
        {data.role === 'MANAGER' && s.requests.some(r => r.state === 'PENDING' && r.bulkEligible) && !data.course.archived && <Button title="Accept All" disabled={busy} onPress={() => { const requests = s.requests.filter(r => r.state === 'PENDING' && r.bulkEligible).map(r => ({ id: r.id, revision: r.revision })); confirm(`Approve these ${requests.length} requests? ${s.requiresLocation ? 'Location exceptions are excluded.' : 'Location was not checked.'}`, () => void act({ action: 'ACCEPT_ALL', sessionId: s.id, requests, acknowledgeUnverified: true })); }} />}
        {data.role === 'MANAGER' && s.state === 'OPEN' && <>{data.students.filter(student => !s.records.some(r => r.studentId === student.id && r.required)).map(student => <Button key={student.id} title={`Add ${student.name} to roster`} variant="outline" disabled={busy} onPress={() => { setReason(''); setEditing({ session: s, record: { id: '', studentId: student.id, name: student.name, studentNumber: null, required: false, eligibilityReason: '', status: null, source: '', verification: 'NOT_CHECKED', markedAt: null, presentUntil: s.presentUntil, revision: 0, approvedArrangement: student.approvedArrangement } }); }} />)}</>}
      </View>)}
      {(!calm || page > 1 || data.hasMore) && <View style={styles.row}><Button title="Newer history" variant="outline" disabled={page === 1} onPress={() => setPage(page - 1)} /><Text style={ink}>Page {page}</Text><Button title="Older history" variant="outline" disabled={!data.hasMore} onPress={() => setPage(page + 1)} /></View>}
      {data.role !== 'STUDENT' && data.phase >= 3 && data.summaries.length > 0 && <View style={card}><Text style={[styles.heading, ink]}>Class summary</Text>{data.summaries.map(s => <View key={s.studentId} style={styles.record}><Text style={[styles.name, ink]}>{s.name}</Text><Text style={muted}>{s.present} present · {s.tardy} tardy · {s.absent} absent · {s.excused} excused</Text>{s.absenceStreak >= data.settings.absenceThreshold && <Text style={ink}>{s.absenceStreak} absences in a row</Text>}{s.tardyStreak >= data.settings.tardyThreshold && <Text style={ink}>{s.tardyStreak} tardies in a row</Text>}{s.pending > 0 && <Text style={ink}>{s.pending} requests awaiting review</Text>}</View>)}</View>}
      {data.role === 'MANAGER' && <><View style={card}><Text style={[styles.heading, ink]}>Export attendance</Text><TextInput accessibilityLabel="From session date YYYY-MM-DD" placeholder="From YYYY-MM-DD" placeholderTextColor={theme.colors.textSecondary} style={input} value={from} onChangeText={setFrom} /><TextInput accessibilityLabel="To session date YYYY-MM-DD" placeholder="To YYYY-MM-DD" placeholderTextColor={theme.colors.textSecondary} style={input} value={to} onChangeText={setTo} /><Button title="Share attendance CSV" disabled={busy} onPress={() => { void api.attendance.exportCsv(courseId, from, to).then(async csv => { if (!await Sharing.isAvailableAsync()) return Share.share({ message: csv, title: 'Attendance CSV' }); const file = new File(Paths.cache, `attendance-${Date.now()}.csv`); file.write(csv); try { await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Attendance CSV' }); } finally { file.delete(); } }).catch(e => setError(e instanceof Error ? e.message : 'Export unavailable.')); }} /></View><Button title={showSettings ? 'Hide class settings' : 'Class settings and access'} variant="outline" onPress={() => setShowSettings(!showSettings)} />{showSettings && <NativeSettings data={data} busy={busy} act={act} />}</>}
    </>}
    {scan && <AttendanceScanner onClose={() => setScan(undefined)} onScan={token => { const sessionId = scan; setScan(undefined); void act({ action: 'CHECK_IN', sessionId, token, ...location.current }); }} />}
    <FormModal visible={!!codes} title="Current attendance code" onClose={() => setCodes(undefined)} contentContainerStyle={styles.dialogContent} actions={<Button title="Close code" onPress={() => setCodes(undefined)} />}>
      {codes && clock - clockOffset.current >= Date.parse(codes.value.expiresAt) ? <Text style={ink}>Code expired. Reconnecting…</Text> : codes?.value.qrImage && <Image source={{ uri: codes.value.qrImage }} style={styles.qr} resizeMode="contain" accessibilityLabel="Current attendance QR" />}
      {codes?.value.code && clock - clockOffset.current < Date.parse(codes.value.expiresAt) && <Text selectable style={[styles.code, ink]}>{codes.value.code}</Text>}
      <Text style={muted}>Refreshes automatically. Old codes expire.</Text>
    </FormModal>
    <FormModal
      visible={!!codeSession || !!editing || !!exception}
      title={codeSession ? 'Live class code' : editing ? editing.record.name : 'Review location exception'}
      onClose={closeAttendanceAction}
      contentContainerStyle={styles.dialogContent}
      actions={<Button title="Close" variant="outline" onPress={closeAttendanceAction} />}
    >
      {codeSession ? <>
        <TextInput accessibilityLabel="Live class code" autoCapitalize="characters" maxLength={8} style={input} value={code} onChangeText={setCode} />
        <Button title="Check in" disabled={busy} onPress={async () => { setCodeSession(undefined); await act({ action: 'CHECK_IN', sessionId: codeSession, code }); }} />
      </> : <>
        <TextInput accessibilityLabel="Reason" placeholder="Reason for this decision" placeholderTextColor={theme.colors.textSecondary} style={input} maxLength={500} value={reason} onChangeText={setReason} />
        {editing && !editing.record.id ? <Button title="Add to session" disabled={busy || !reason.trim()} onPress={() => { void act({ action: 'ADD_STUDENT', sessionId: editing.session.id, studentId: editing.record.studentId, reason }); setEditing(undefined); }} /> : (
          <View style={styles.row}>{(['PRESENT', 'TARDY', 'ABSENT', 'EXCUSED'] as const).filter(status => data?.role === 'MANAGER' || status !== 'EXCUSED').map(status => (
            <Button key={status} title={label(status)} disabled={busy || !reason.trim()} onPress={() => {
              if (editing) void act({ action: 'MARK', sessionId: editing.session.id, recordId: editing.record.id, status, reason, revision: editing.record.revision });
              if (exception) void act({ action: 'DECIDE', sessionId: exception.session.id, requestId: exception.request.id, revision: exception.request.revision, accept: true, status, reason });
              closeAttendanceAction();
            }} />
          ))}</View>
        )}
      </>}
    </FormModal>
  </View>;
}

function NativeRoster({ records, searchable, children }: { records: AttendanceRecord[]; searchable: boolean; children: (record: AttendanceRecord) => React.ReactNode }) {
  const theme = useTheme(); const [search, setSearch] = useState(''); const [page, setPage] = useState(0);
  if (!searchable) return <>{records.map(r => <React.Fragment key={r.id}>{children(r)}</React.Fragment>)}</>;
  const query = search.trim().toLocaleLowerCase();
  const matches = query ? records.filter(r => `${r.name} ${r.studentNumber ?? ''}`.toLocaleLowerCase().includes(query)) : [];
  const lastPage = Math.max(0, Math.ceil(matches.length / 5) - 1); const current = Math.min(page, lastPage);
  return <View style={{ gap: 10 }}>
    <Text style={[styles.name, { color: theme.colors.text }]}>Find a student</Text>
    <TextInput accessibilityLabel="Find a student by name or student ID" placeholder="Type a name or student ID" placeholderTextColor={theme.colors.textSecondary} style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]} value={search} onChangeText={value => { setSearch(value); setPage(0); }} autoCapitalize="none" autoCorrect={false} />
    <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.textSecondary }}>{!query ? `${records.length} students. Search to view or mark attendance.` : !matches.length ? 'No students match your search.' : `${current * 5 + 1}–${Math.min((current + 1) * 5, matches.length)} of ${matches.length} matching students`}</Text>
    {matches.slice(current * 5, (current + 1) * 5).map(r => <React.Fragment key={r.id}>{children(r)}</React.Fragment>)}
    {matches.length > 5 && <View style={styles.row}><Button title="Previous students" variant="outline" disabled={current === 0} onPress={() => setPage(current - 1)} /><Button title="Next students" variant="outline" disabled={current === lastPage} onPress={() => setPage(current + 1)} /></View>}
  </View>;
}
/** Shows the tapped value at once; binding straight to server data makes the thumb snap back until the save returns. */
function ArrangementRow({ student, act }: { student: AttendanceOverview['students'][number]; act: (input: AttendanceMutation) => Promise<void> }) {
  const theme = useTheme(); const [pending, setPending] = useState<boolean>(); const queue = useRef(Promise.resolve()); const latest = useRef(0);
  const toggle = (enabled: boolean) => {
    setPending(enabled); const turn = ++latest.current;
    // Saves run in tap order. A failed save falls back to the server value.
    queue.current = queue.current.then(() => act({ action: 'ARRANGEMENT', studentId: student.id, enabled })).then(() => { if (turn === latest.current) setPending(undefined); });
  };
  return <View style={styles.row}><Text style={[{ flex: 1 }, { color: theme.colors.text }]}>{student.name}</Text><Switch accessibilityLabel={`Approved arrangement for ${student.name}`} value={pending ?? student.approvedArrangement} onValueChange={toggle} trackColor={{ false: theme.colors.border, true: theme.colors.primary }} thumbColor="#FFFFFF" /></View>;
}
function HelperPicker({ data, busy, act }: { data: AttendanceOverview; busy: boolean; act: (input: AttendanceMutation) => Promise<void> }) {
  const theme = useTheme(); const [search, setSearch] = useState(''); const muted = { color: theme.colors.textSecondary };
  const query = search.trim().toLocaleLowerCase();
  const matches = query ? data.staff.filter(s => !data.helpers.some(h => h.userId === s.id) && s.name.toLocaleLowerCase().includes(query)) : [];
  return <View style={{ gap: 10 }}>
    <Text style={muted}>Choose your class mayor or president. While a session is open, they can show the code and mark unmarked classmates.</Text>
    {data.helpers.map(h => <Button key={h.id} title={`Remove ${h.name}`} variant="outline" disabled={busy} onPress={() => void act({ action: 'REVOKE', grantId: h.id })} />)}
    <TextInput accessibilityLabel="Find a student to add as helper" placeholder="Type a student name" placeholderTextColor={theme.colors.textSecondary} style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]} value={search} onChangeText={setSearch} autoCorrect={false} />
    {matches.slice(0, 5).map(s => <Button key={s.id} title={`Add ${s.name} as helper`} variant="outline" disabled={busy} onPress={() => confirm(`Let ${s.name} take attendance for this class?`, () => { setSearch(''); void act({ action: 'GRANT', userId: s.id }); })} />)}
    {!!query && !matches.length && <Text style={muted}>No students match your search.</Text>}
    {matches.length > 5 && <Text style={muted}>Keep typing to narrow {matches.length} matches.</Text>}
  </View>;
}
function NativeSettings({ data, busy, act }: { data: AttendanceOverview; busy: boolean; act: (input: AttendanceMutation) => Promise<void> }) {
  const theme = useTheme(); const [settings, setSettings] = useState(data.settings); const ink = { color: theme.colors.text };
  return <View style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}><Text style={[styles.heading, ink]}>Class settings</Text>{(['liveLimit', 'asyncLimit', 'absenceThreshold', 'tardyThreshold'] as const).map(key => <View key={key}><Text style={ink}>{{ liveLimit: 'Live sessions at once', asyncLimit: 'Async sessions at once', absenceThreshold: 'Absences in a row before flag', tardyThreshold: 'Tardies in a row before flag' }[key]}</Text><TextInput accessibilityLabel={key} style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]} keyboardType="number-pad" value={String(settings[key])} onChangeText={value => setSettings({ ...settings, [key]: Number(value) })} /></View>)}<Button title="Use my current class location" variant="outline" onPress={async () => { try { const allowed = await Location.requestForegroundPermissionsAsync(); if (!allowed.granted) return; const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }); if (p.coords.accuracy === null || p.coords.accuracy > 100) { showAlert('Location unclear', 'Retry or keep nearby location disabled.'); return; } setSettings({ ...settings, latitude: p.coords.latitude, longitude: p.coords.longitude, locationLabel: 'Saved class location' }); } catch { showAlert('Location unavailable'); } }} /><Button title="Save class settings" disabled={busy || !data.enabled} onPress={() => void act({ action: 'SETTINGS', settings })} />{data.phase >= 2 && <><Text style={[styles.name, ink]}>Approved arrangements</Text>{data.students.map(s => <ArrangementRow key={s.id} student={s} act={act} />)}</>}{data.phase >= 3 && <><Text style={[styles.name, ink]}>Attendance helpers</Text><HelperPicker data={data} busy={busy} act={act} /></>}</View>;
}
const styles = StyleSheet.create({
  calmCard: { borderWidth: 0, borderRadius: 16, padding: 16, gap: 10, shadowOpacity: 0, elevation: 0 },
  calmRecord: { gap: 4, paddingVertical: 6, borderBottomWidth: 0 },
  calmHeading: { fontSize: 17, lineHeight: 23, fontWeight: '700', flex: 1 },
  calmMeta: { fontSize: 13, lineHeight: 18 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pill: { fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  moreButton: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  root: { gap: 16, paddingVertical: 16 }, title: { fontSize: 24, fontWeight: '700' }, heading: { fontSize: 19, fontWeight: '700' }, name: { fontSize: 15, fontWeight: '600' }, card: { padding: 18, borderWidth: 1, borderRadius: 18, gap: 12, shadowColor: '#000000', shadowOffset: { width: 2, height: 4 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2 }, record: { gap: 8, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth }, row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }, input: { minHeight: 48, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 16 }, dialogContent: { gap: 16 }, qr: { width: '100%', maxWidth: 280, aspectRatio: 1, alignSelf: 'center', backgroundColor: '#FFFFFF' }, code: { fontSize: 32, fontWeight: '700', letterSpacing: 4, textAlign: 'center' } });
