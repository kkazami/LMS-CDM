import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { fetch as expoFetch } from 'expo/fetch';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowUp, ChevronLeft, History, Plus, Sparkles, Square, Trash2, X } from 'lucide-react-native';
import { PERSONAS, companionInfo, pick } from '@lms/companions';
import {
  ASSISTANT_MESSAGE_LIMIT,
  type AssistantAction,
  type AssistantConversationSummary,
  type AssistantMessageDTO,
  type AssistantSource,
  type AssistantStreamEvent,
} from '@lms/types';
import { useTheme } from '../../hooks/useTheme';
import { icsInk, icsTint, tapHaptic } from '../../lib/ics-design';
import { useAuthStore } from '../../stores/auth-store';
import { selectedCompanion, useCompanionStore } from '../../stores/companion-store';
import { SheetDragHandle, SheetModal } from '../ui/SheetModal';
import { Text } from '../ui/Text';
import { TextInput } from '../ui/TextInput';
import { CompanionSprite, type SpriteReaction } from './CompanionSprite';
import { Markdown } from './Markdown';
import { actionRoute } from './actions';
import { showAlert } from '../ui/AppDialog';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: AssistantSource[];
  actions?: AssistantAction[];
  error?: string;
  streaming?: boolean;
}

const SOURCE_LABEL: Record<AssistantSource, string> = {
  deadlines: 'your deadlines', grades: 'your grades', announcements: 'announcements', codelab: 'CodeLab progress',
  level: 'your level', help: 'LMS help guides', classes: 'your classes', to_grade: 'submissions to grade', at_risk: 'class performance',
};

const PROMPTS = {
  STUDENT: ["What's due this week?", 'How am I doing in my classes?', 'Help me plan my study week', 'How do I unlock the next companion?'],
  INSTRUCTOR: ['What do I need to grade?', 'Which students might need help?', 'Draft a reminder for an upcoming deadline', 'Give me 5 quiz questions on loops in Python'],
} as const;

const streamingFetch = (Platform.OS === 'web' ? fetch : expoFetch) as unknown as typeof fetch;

function toChat(m: AssistantMessageDTO): ChatMessage {
  return { id: m.id, role: m.role, content: m.content, sources: m.meta?.sources, actions: m.meta?.actions };
}

function ago(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  return days < 7 ? `${days}d` : new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function AssistantSheet() {
  const theme = useTheme();
  const router = useRouter();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const api = useAuthStore(s => s.api);
  const user = useAuthStore(s => s.user);
  const teacher = (user?.role ?? '').toUpperCase() !== 'STUDENT';
  const open = useCompanionStore(s => s.assistantOpen);
  const state = useCompanionStore(s => s.state);
  const busy = useCompanionStore(s => s.busy);
  const pendingPrompt = useCompanionStore(s => s.pendingPrompt);
  const id = selectedCompanion(state);
  const info = companionInfo(id);
  const role = state?.role ?? (teacher ? 'INSTRUCTOR' : 'STUDENT');

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [view, setView] = useState<'chat' | 'history'>('chat');
  const [history, setHistory] = useState<AssistantConversationSummary[] | null>(null);
  const [historyError, setHistoryError] = useState(false);
  const [reaction, setReaction] = useState<SpriteReaction | null>(null);
  const [greeting, setGreeting] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => { setGreeting(pick(PERSONAS[id].greetings)); }, [id]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const close = () => {
    abortRef.current?.abort();
    useCompanionStore.getState().closeAssistant();
  };

  const loadHistory = useCallback(async () => {
    setHistoryError(false);
    try { setHistory((await api.assistant.listConversations()).conversations); }
    catch { setHistoryError(true); }
  }, [api]);

  const newChat = () => {
    abortRef.current?.abort();
    setConversationId(null);
    setMessages([]);
    setView('chat');
    setInput('');
  };

  const openConversation = async (cid: string) => {
    abortRef.current?.abort();
    setView('chat');
    setConversationId(cid);
    setMessages([]);
    try { setMessages((await api.assistant.getConversation(cid)).messages.map(toChat)); }
    catch { setMessages([{ id: 'load-error', role: 'assistant', content: '', error: "I couldn't open that chat. Try again." }]); }
  };

  const deleteConversation = (cid: string, title: string) => {
    showAlert('Delete chat?', `“${title}” will be removed from the app and the website.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => {
        setHistory(h => h?.filter(c => c.id !== cid) ?? h);
        if (cid === conversationId) newChat();
        void api.assistant.deleteConversation(cid).catch(() => {});
      } },
    ]);
  };

  const clearAll = () => {
    showAlert('Delete all chats?', "This can't be undone.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete all', style: 'destructive', onPress: () => { setHistory([]); newChat(); void api.assistant.clearHistory().catch(() => {}); } },
    ]);
  };

  const send = useCallback(async (raw: string) => {
    const text = raw.trim().slice(0, ASSISTANT_MESSAGE_LIMIT);
    if (!text || streaming) return;
    tapHaptic('light');
    const replyId = `a-${Date.now()}`;
    setMessages(m => [...m, { id: `u-${Date.now()}`, role: 'user', content: text }, { id: replyId, role: 'assistant', content: '', streaming: true }]);
    setInput('');
    setStreaming(true);
    const store = useCompanionStore.getState();
    store.setBusy('thinking');
    const controller = new AbortController();
    abortRef.current = controller;
    const patch = (fn: (m: ChatMessage) => ChatMessage) => setMessages(all => all.map(m => (m.id === replyId ? fn(m) : m)));
    let talking = false;
    const onEvent = (event: AssistantStreamEvent) => {
      switch (event.type) {
        case 'start': setConversationId(event.conversationId); break;
        case 'sources': patch(m => ({ ...m, sources: event.sources })); break;
        case 'delta':
          if (!talking) { talking = true; store.setBusy('talking'); }
          patch(m => ({ ...m, content: m.content + event.text }));
          break;
        case 'actions': patch(m => ({ ...m, actions: event.actions })); break;
        case 'error': patch(m => ({ ...m, error: event.message })); break;
        case 'done': patch(m => ({ ...m, streaming: false, id: event.messageId || m.id })); setHistory(null); break;
      }
    };
    try {
      await api.assistant.chat({ message: text, conversationId: conversationId ?? undefined, companionId: id }, onEvent, { signal: controller.signal, fetchImpl: streamingFetch });
    } catch (error) {
      if (!controller.signal.aborted) {
        const status = (error as { status?: number })?.status;
        const message = status === 429
          ? "You're sending messages quickly. Take a breath and try again in a minute."
          : (error as Error)?.message || 'Connection lost. Check your internet and try again.';
        patch(m => ({ ...m, error: message }));
      }
    } finally {
      patch(m => ({ ...m, streaming: false }));
      setStreaming(false);
      abortRef.current = null;
      useCompanionStore.getState().setBusy('idle');
      setReaction({ id: 'hop', nonce: Date.now() });
    }
  }, [api, conversationId, id, streaming]);

  useEffect(() => {
    if (!open || !pendingPrompt) return;
    const prompt = useCompanionStore.getState().takePendingPrompt();
    if (prompt) void send(prompt);
  }, [open, pendingPrompt, send]);

  const runAction = (action: AssistantAction) => {
    tapHaptic('selection');
    const route = actionRoute(action, teacher);
    if (!route) { useCompanionStore.getState().setPickerOpen(true); return; }
    close();
    router.push(route as never);
  };

  const accent = icsInk(theme.isDark);
  const tint = icsTint(theme.isDark);
  const status = streaming ? busy : 'idle';
  const bubbleBg = theme.colors.card;
  const mdColors = { text: theme.colors.text, strong: theme.colors.text, muted: theme.colors.textSecondary, link: accent, codeBg: theme.colors.cardSecondary };

  return (
    <SheetModal visible={open} onClose={close} closeAccessibilityLabel={`Close chat with ${info.name}`}>
      <View style={[styles.sheet, { height: Math.round(height * 0.92), backgroundColor: theme.colors.background, paddingBottom: Math.max(insets.bottom, 10) }]}>
        <SheetDragHandle>
          <View style={styles.grabberWrap}><View style={[styles.grabber, { backgroundColor: theme.colors.border }]} /></View>
          <View style={styles.header}>
            {view === 'history' ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Back to chat" onPress={() => setView('chat')} style={styles.iconBtn}>
                <ChevronLeft size={24} color={accent} />
              </Pressable>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel={`${info.name}. Change companion`} onPress={() => useCompanionStore.getState().setPickerOpen(true)}>
                <CompanionSprite id={id} size={42} mode={status === 'idle' ? 'idle' : status} reaction={reaction} />
              </Pressable>
            )}
            <View style={styles.headerText}>
              <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.text }]}>{view === 'history' ? 'Chats' : info.name}</Text>
              {view === 'chat' ? (
                <Text accessibilityLiveRegion="polite" numberOfLines={1} style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
                  {status === 'thinking' ? 'Looking through your LMS…' : status === 'talking' ? 'Typing…' : role === 'STUDENT' ? 'Your ICS study companion' : 'Your ICS teaching companion'}
                </Text>
              ) : null}
            </View>
            {view === 'chat' ? (
              <>
                <Pressable accessibilityRole="button" accessibilityLabel="Chat history" onPress={() => { setView('history'); if (!history) void loadHistory(); }} style={styles.iconBtn}>
                  <History size={20} color={theme.colors.text} />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="New chat" disabled={!messages.length} onPress={newChat} style={[styles.iconBtn, !messages.length && { opacity: 0.35 }]}>
                  <Plus size={22} color={theme.colors.text} />
                </Pressable>
              </>
            ) : history?.length ? (
              <Pressable accessibilityRole="button" onPress={clearAll} style={styles.clearBtn}>
                <Text style={[styles.clearText, { color: theme.colors.danger }]}>Clear all</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Close chat" onPress={close} style={styles.iconBtn}>
              <X size={22} color={theme.colors.text} />
            </Pressable>
          </View>
        </SheetDragHandle>

        {view === 'history' ? (
          <ScrollView contentContainerStyle={styles.historyContent}>
            {history === null && !historyError ? (
              <ActivityIndicator style={{ marginTop: 32 }} color={theme.colors.textSecondary} />
            ) : historyError ? (
              <Pressable accessibilityRole="button" onPress={() => void loadHistory()} style={styles.empty}>
                <Text style={{ color: theme.colors.textSecondary, textAlign: 'center' }}>Couldn't load your chats. Tap to retry.</Text>
              </Pressable>
            ) : !history?.length ? (
              <Text style={[styles.empty, { color: theme.colors.textSecondary }]}>No saved chats yet. Your chats sync between the app and the website.</Text>
            ) : (
              <View style={[styles.group, { backgroundColor: theme.colors.card }]}>
                {history.map((c, i) => (
                  <View key={c.id} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.border }]}>
                    <Pressable accessibilityRole="button" onPress={() => void openConversation(c.id)} style={({ pressed }) => [styles.rowMain, pressed && { opacity: 0.6 }]}>
                      <View style={styles.rowTop}>
                        <Text numberOfLines={1} style={[styles.rowTitle, { color: theme.colors.text }]}>{c.title}</Text>
                        <Text style={[styles.rowTime, { color: theme.colors.textSecondary }]}>{ago(c.updatedAt)}</Text>
                      </View>
                      {c.preview ? <Text numberOfLines={1} style={[styles.rowPreview, { color: theme.colors.textSecondary }]}>{c.preview}</Text> : null}
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Delete “${c.title}”`} onPress={() => deleteConversation(c.id, c.title)} style={styles.iconBtn}>
                      <Trash2 size={17} color={theme.colors.textSecondary} />
                    </Pressable>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        ) : (
          <>
            <ScrollView
              ref={scrollRef}
              style={styles.flex}
              contentContainerStyle={[styles.messages, !messages.length && styles.messagesEmpty]}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: !reduced })}
            >
              {!messages.length ? (
                <View style={styles.welcome}>
                  <View style={styles.welcomeHead}>
                    <CompanionSprite id={id} size={92} reaction={reaction} />
                    <Text style={[styles.welcomeTitle, { color: theme.colors.text }]}>{greeting || `Hi, I'm ${info.name}!`}</Text>
                    <Text style={[styles.welcomeBody, { color: theme.colors.textSecondary }]}>
                      {role === 'STUDENT'
                        ? "I can see your deadlines, grades, CodeLab progress and level, and I'll help you learn — not do it for you."
                        : 'I can see your classes, what needs grading and who might need help, and I can draft announcements and quizzes.'}
                    </Text>
                  </View>
                  {PROMPTS[role].map(p => (
                    <Pressable key={p} accessibilityRole="button" onPress={() => void send(p)} style={({ pressed }) => [styles.prompt, { backgroundColor: theme.colors.card, opacity: pressed ? 0.7 : 1 }]}>
                      <Sparkles size={16} color="#FF7517" />
                      <Text style={[styles.promptText, { color: theme.colors.text }]}>{p}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : messages.map(m => (
                <Animated.View key={m.id} entering={reduced ? undefined : FadeInDown.duration(180)} style={m.role === 'user' ? styles.userRow : styles.botRow}>
                  {m.role === 'user' ? (
                    <View style={styles.userBubble}><Text selectable style={styles.userText}>{m.content}</Text></View>
                  ) : (
                    <>
                      {m.content || m.error ? (
                        <View style={[styles.botBubble, { backgroundColor: bubbleBg }]}>
                          {m.content ? <Markdown text={m.content} colors={mdColors} /> : null}
                          {m.error ? <Text accessibilityRole="alert" style={{ color: theme.colors.danger, marginTop: m.content ? 8 : 0 }}>{m.error}</Text> : null}
                        </View>
                      ) : (
                        <View accessibilityLabel="Thinking" style={[styles.botBubble, styles.typing, { backgroundColor: bubbleBg }]}>
                          <ActivityIndicator size="small" color={theme.colors.textSecondary} />
                        </View>
                      )}
                      {m.sources?.length && !m.streaming ? (
                        <Text style={[styles.sources, { color: theme.colors.textSecondary }]}>Based on {m.sources.map(s => SOURCE_LABEL[s]).join(', ')}</Text>
                      ) : null}
                      {m.actions?.length && !m.streaming ? (
                        <View style={styles.actions}>
                          {m.actions.map((a, i) => (
                            <Pressable key={i} accessibilityRole="button" onPress={() => runAction(a)} style={({ pressed }) => [styles.action, { backgroundColor: tint, opacity: pressed ? 0.7 : 1 }]}>
                              <Text style={[styles.actionText, { color: accent }]}>{a.label}</Text>
                            </Pressable>
                          ))}
                        </View>
                      ) : null}
                    </>
                  )}
                </Animated.View>
              ))}
            </ScrollView>

            <View style={styles.composerWrap}>
              <View style={[styles.composer, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                <TextInput
                  accessibilityLabel={`Message ${info.name}`}
                  value={input}
                  onChangeText={setInput}
                  placeholder={`Ask ${info.name} anything…`}
                  placeholderTextColor={theme.colors.textSecondary}
                  multiline
                  maxLength={ASSISTANT_MESSAGE_LIMIT}
                  style={[styles.input, { color: theme.colors.text }]}
                />
                {streaming ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Stop generating" onPress={() => abortRef.current?.abort()} style={[styles.send, { backgroundColor: theme.colors.text }]}>
                    <Square size={13} color={theme.colors.background} fill={theme.colors.background} />
                  </Pressable>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!input.trim()} onPress={() => void send(input)} style={[styles.send, { backgroundColor: '#FF7517', opacity: input.trim() ? 1 : 0.35 }]}>
                    <ArrowUp size={19} color="#fff" strokeWidth={2.6} />
                  </Pressable>
                )}
              </View>
              <Text style={[styles.disclaimer, { color: theme.colors.textSecondary }]}>{info.name} can make mistakes. Check important info in your classes.</Text>
            </View>
          </>
        )}
      </View>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  grabberWrap: { alignItems: 'center', paddingTop: 8 },
  grabber: { width: 38, height: 5, borderRadius: 3 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, gap: 6 },
  headerText: { flex: 1, minWidth: 0, marginLeft: 2 },
  title: { fontSize: 17, fontWeight: '700' },
  subtitle: { fontSize: 12.5, marginTop: 1 },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  clearBtn: { paddingHorizontal: 10, height: 40, justifyContent: 'center' },
  clearText: { fontSize: 14, fontWeight: '600' },
  historyContent: { padding: 16, paddingTop: 4 },
  empty: { padding: 32, textAlign: 'center', fontSize: 14 },
  group: { borderRadius: 18, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: 4 },
  rowMain: { flex: 1, paddingHorizontal: 16, paddingVertical: 12, minWidth: 0 },
  rowTop: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  rowTitle: { flex: 1, fontSize: 15, fontWeight: '600' },
  rowTime: { fontSize: 12 },
  rowPreview: { fontSize: 13, marginTop: 2 },
  messages: { paddingHorizontal: 16, paddingVertical: 10, gap: 12 },
  messagesEmpty: { flexGrow: 1, justifyContent: 'flex-end' },
  welcome: { gap: 8 },
  welcomeHead: { alignItems: 'center', marginBottom: 10 },
  welcomeTitle: { fontSize: 17, fontWeight: '700', marginTop: 6, textAlign: 'center' },
  welcomeBody: { fontSize: 14, lineHeight: 19, textAlign: 'center', maxWidth: 300, marginTop: 4 },
  prompt: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, paddingHorizontal: 14, minHeight: 48 },
  promptText: { fontSize: 15, flex: 1 },
  userRow: { alignItems: 'flex-end' },
  botRow: { alignItems: 'flex-start', gap: 6 },
  userBubble: { maxWidth: '85%', backgroundColor: '#FF7517', borderRadius: 20, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 9 },
  userText: { color: '#fff', fontSize: 15, lineHeight: 21 },
  botBubble: { maxWidth: '92%', borderRadius: 20, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 10 },
  typing: { paddingVertical: 12, paddingHorizontal: 18 },
  sources: { fontSize: 11.5, paddingHorizontal: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  action: { borderRadius: 999, paddingHorizontal: 13, minHeight: 34, justifyContent: 'center' },
  actionText: { fontSize: 13, fontWeight: '700' },
  composerWrap: { paddingHorizontal: 12, paddingTop: 4 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, paddingLeft: 14, padding: 5, gap: 6 },
  input: { flex: 1, fontSize: 16, maxHeight: 120, minHeight: 38, paddingTop: Platform.OS === 'ios' ? 10 : 6, paddingBottom: Platform.OS === 'ios' ? 10 : 6 },
  send: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  disclaimer: { fontSize: 11, textAlign: 'center', marginTop: 6 },
});
