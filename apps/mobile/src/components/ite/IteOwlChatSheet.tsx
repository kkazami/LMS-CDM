import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowUp, RotateCcw, WifiOff } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { useAuthStore } from '../../stores/auth-store';
import { useIteOwlStore, type IteOwlChatMessage } from '../../stores/ite-owl-store';
import { iteInk, iteTint, iteType, tapHaptic } from '../../lib/ite-design';
import { SheetDragHandle, SheetModal } from '../ui/SheetModal';
import { SurfacePressable } from '../motion/SurfacePressable';
import { Text } from '../ui/Text';
import { TextInput } from '../ui/TextInput';
import { IteLazyOwl } from './IteLazyOwl';

const STUDENT_STARTERS = [
  'What deadlines do I have this week?',
  'How are my grades so far?',
  'Help me plan a study schedule',
  'Summarize my recent class announcements',
] as const;

const TEACHER_STARTERS = [
  'Which submissions need grading?',
  'Which students need attention right now?',
  'Draft a class reminder announcement',
  'Help me outline a short quiz rubric',
] as const;

const USER_BUBBLE_BG = '#1D4ED8';
const USER_BUBBLE_FG = '#FFFFFF';

export function IteOwlChatSheet() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { isOffline } = useNetworkStatus();

  const api = useAuthStore((s) => s.api);
  const user = useAuthStore((s) => s.user);
  const chatOpen = useIteOwlStore((s) => s.chatOpen);
  const messages = useIteOwlStore((s) => s.messages);
  const owlStatus = useIteOwlStore((s) => s.status);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const happyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeqRef = useRef(0);

  const role = (user?.role ?? '').trim().toUpperCase();
  const isTeacher = role === 'TEACHER' || role === 'PROFESSOR';
  const accent = iteInk(theme.isDark);
  const tint = iteTint(theme.isDark);
  const starters = isTeacher ? TEACHER_STARTERS : STUDENT_STARTERS;

  useEffect(() => {
    return () => {
      if (happyTimerRef.current) clearTimeout(happyTimerRef.current);
    };
  }, []);

  // Scroll smoothly to the newest message whenever messages or sending state updates.
  useEffect(() => {
    if (!chatOpen) return;
    const timer = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 80);
    return () => clearTimeout(timer);
  }, [chatOpen, messages.length, sending]);

  const close = () => {
    requestSeqRef.current += 1;
    setSending(false);
    useIteOwlStore.getState().closeChat();
  };

  const handleClear = () => {
    requestSeqRef.current += 1;
    setSending(false);
    setInput('');
    useIteOwlStore.getState().clearMessages();
  };

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sending) return;

    const store = useIteOwlStore.getState();
    const requestOwner = store.ownerKey;
    const seq = ++requestSeqRef.current;

    const history = store.messages
      .filter((m) => !m.isError)
      .map((m) => ({ role: m.role, text: m.text }));

    const userMsg: IteOwlChatMessage = {
      id: `ite-u-${Date.now()}-${seq}`,
      role: 'user',
      text,
    };

    store.appendMessage(userMsg);
    setInput('');

    if (isOffline) {
      store.appendMessage({
        id: `ite-err-${Date.now()}-${seq}`,
        role: 'bot',
        text: 'You appear to be offline. Reconnect to the internet and try again.',
        isError: true,
      });
      return;
    }

    setSending(true);
    store.setStatus('thinking');
    tapHaptic('light');

    try {
      const res = await api.chatbot.sendMessage(text, history);

      // Ignore stale responses if the user cleared chat, logged out, or switched accounts.
      if (
        requestSeqRef.current !== seq ||
        useIteOwlStore.getState().ownerKey !== requestOwner
      ) {
        return;
      }

      const replyText =
        typeof res?.reply === 'string' && res.reply.trim().length > 0
          ? res.reply.trim()
          : 'The assistant returned an empty response. Please try again.';

      useIteOwlStore.getState().appendMessage({
        id: `ite-b-${Date.now()}-${seq}`,
        role: 'bot',
        text: replyText,
      });

      useIteOwlStore.getState().setStatus('happy');
      if (happyTimerRef.current) clearTimeout(happyTimerRef.current);
      happyTimerRef.current = setTimeout(() => {
        if (useIteOwlStore.getState().status === 'happy') {
          useIteOwlStore.getState().setStatus('idle');
        }
      }, 1700);
    } catch (err: unknown) {
      if (
        requestSeqRef.current !== seq ||
        useIteOwlStore.getState().ownerKey !== requestOwner
      ) {
        return;
      }

      const errorObj = err as { status?: number; message?: string; data?: { reply?: string } } | null;
      const is429 =
        errorObj?.status === 429 ||
        Boolean(errorObj?.message?.includes('429')) ||
        Boolean(errorObj?.message?.toLowerCase().includes('rate'));

      const errorText = is429
        ? errorObj?.data?.reply ||
          'You are sending messages a bit fast. Wait a moment and try again.'
        : errorObj?.status === 401
          ? 'Your session has expired. Please sign in again to continue.'
          : errorObj?.message && !errorObj.message.startsWith('HTTP ')
            ? errorObj.message
            : 'Unable to reach the ITE assistant right now. Check your connection and try again.';

      useIteOwlStore.getState().appendMessage({
        id: `ite-err-${Date.now()}-${seq}`,
        role: 'bot',
        text: errorText,
        isError: true,
      });
      useIteOwlStore.getState().setStatus('idle');
    } finally {
      if (requestSeqRef.current === seq) {
        setSending(false);
      }
    }
  };

  const firstName = (user?.name ?? '').trim().split(/\s+/)[0] || (isTeacher ? 'Professor' : 'there');
  const title = isTeacher ? 'ITE Faculty Owl' : 'ITE Study Owl';
  const greeting = isTeacher
    ? `Hi ${firstName}. Ask me about your classes, submissions awaiting grading, at-risk students, or drafting class notices.`
    : `Hi ${firstName}. Ask me about your upcoming deadlines, grades, recent announcements, or study planning.`;

  const canSend = input.trim().length > 0 && !sending;

  return (
    <SheetModal
      visible={chatOpen}
      onClose={close}
      closeAccessibilityLabel="Close ITE Owl chat"
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.kav}
      >
        <View
          testID="ite-owl-chat-sheet"
          accessibilityViewIsModal
          onAccessibilityEscape={close}
          style={[
            styles.sheet,
            {
              backgroundColor: theme.colors.background,
              height: Math.min(height - insets.top - 24, Math.round(height * 0.84)),
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <SheetDragHandle>
            <View style={[styles.handle, { backgroundColor: theme.colors.border }]} />
            <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
              <View style={[styles.headerOwlWrap, { backgroundColor: tint }]}>
                <IteLazyOwl
                  size={40}
                  mood={owlStatus === 'idle' ? 'idle' : owlStatus}
                  isDark={theme.isDark}
                />
              </View>
              <View style={styles.headerText}>
                <Text
                  accessibilityRole="header"
                  numberOfLines={1}
                  style={[iteType.headline, { color: theme.colors.text }]}
                >
                  {title}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[iteType.caption, { color: theme.colors.textSecondary }]}
                >
                  {sending ? 'Thinking...' : 'Institute of Teacher Education'}
                </Text>
              </View>
              {messages.length > 0 && (
                <SurfacePressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear conversation"
                  onPress={handleClear}
                  hitSlop={8}
                  style={styles.headerIconBtn}
                >
                  <RotateCcw size={18} color={theme.colors.textSecondary} aria-hidden />
                </SurfacePressable>
              )}
              <SurfacePressable
                accessibilityRole="button"
                accessibilityLabel="Close ITE Owl chat"
                onPress={close}
                hitSlop={10}
                style={styles.doneBtn}
              >
                <Text style={[iteType.headline, { color: accent }]}>Done</Text>
              </SurfacePressable>
            </View>
          </SheetDragHandle>

          {isOffline && (
            <View
              accessibilityRole="alert"
              style={[
                styles.offlineBanner,
                {
                  backgroundColor: theme.colors.card,
                  borderBottomColor: theme.colors.border,
                },
              ]}
            >
              <WifiOff size={15} color={theme.colors.warning} aria-hidden />
              <Text style={[iteType.footnote, { color: theme.colors.text, flex: 1 }]}>
                Offline — reconnect to ask the ITE Owl a question.
              </Text>
            </View>
          )}

          <ScrollView
            ref={scrollRef}
            style={styles.messagesScroll}
            contentContainerStyle={styles.messagesContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {messages.length === 0 ? (
              <View style={styles.emptyWrap}>
                <View style={[styles.welcomeCard, { backgroundColor: theme.colors.card }]}>
                  <IteLazyOwl size={72} mood="idle" isDark={theme.isDark} />
                  <Text style={[iteType.body, styles.welcomeText, { color: theme.colors.text }]}>
                    {greeting}
                  </Text>
                </View>

                <Text
                  style={[
                    iteType.caption,
                    styles.starterLabel,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  TRY ASKING
                </Text>
                <View style={styles.starterGrid}>
                  {starters.map((prompt) => (
                    <Pressable
                      key={prompt}
                      accessibilityRole="button"
                      accessibilityLabel={`Ask: ${prompt}`}
                      disabled={sending}
                      onPress={() => void sendMessage(prompt)}
                      style={({ pressed }) => [
                        styles.starterChip,
                        {
                          backgroundColor: tint,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      <Text style={[iteType.footnote, { color: accent, fontWeight: '600' }]}>
                        {prompt}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <View
                    key={msg.id}
                    style={[
                      styles.bubbleRow,
                      isUser ? styles.bubbleRowUser : styles.bubbleRowBot,
                    ]}
                  >
                    <View
                      style={[
                        styles.bubble,
                        isUser
                          ? [styles.userBubble, { backgroundColor: USER_BUBBLE_BG }]
                          : [
                              styles.botBubble,
                              {
                                backgroundColor: theme.colors.card,
                                borderColor: msg.isError
                                  ? theme.colors.danger
                                  : theme.colors.border,
                              },
                            ],
                      ]}
                    >
                      <Text
                        selectable
                        style={[
                          iteType.body,
                          {
                            color: isUser
                              ? USER_BUBBLE_FG
                              : msg.isError
                                ? theme.colors.danger
                                : theme.colors.text,
                          },
                        ]}
                      >
                        {msg.text}
                      </Text>
                    </View>
                  </View>
                );
              })
            )}

            {sending && (
              <View style={[styles.bubbleRow, styles.bubbleRowBot]}>
                <View
                  style={[
                    styles.bubble,
                    styles.botBubble,
                    styles.thinkingBubble,
                    {
                      backgroundColor: theme.colors.card,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <ActivityIndicator size="small" color={accent} />
                  <Text style={[iteType.footnote, { color: theme.colors.textSecondary }]}>
                    Thinking...
                  </Text>
                </View>
              </View>
            )}
          </ScrollView>

          <View
            style={[
              styles.inputBar,
              {
                backgroundColor: theme.colors.card,
                borderTopColor: theme.colors.border,
              },
            ]}
          >
            <TextInput
              accessibilityLabel="Message ITE Owl Assistant"
              placeholder={isTeacher ? 'Ask about your classes...' : 'Ask about your courses...'}
              placeholderTextColor={theme.colors.textMuted}
              value={input}
              onChangeText={setInput}
              onSubmitEditing={() => void sendMessage(input)}
              returnKeyType="send"
              editable={!sending}
              multiline={false}
              style={[
                styles.input,
                {
                  color: theme.colors.text,
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.border,
                },
              ]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send message"
              disabled={!canSend}
              onPress={() => void sendMessage(input)}
              style={[
                styles.sendBtn,
                {
                  backgroundColor: canSend ? USER_BUBBLE_BG : theme.colors.border,
                },
              ]}
            >
              <ArrowUp
                size={19}
                color={canSend ? USER_BUBBLE_FG : theme.colors.textMuted}
                aria-hidden
              />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  kav: {
    width: '100%',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 640,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  handle: {
    width: 36,
    height: 5,
    borderRadius: 3,
    marginTop: 6,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 16,
    paddingRight: 12,
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerOwlWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    gap: 1,
  },
  headerIconBtn: {
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  doneBtn: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  messagesScroll: {
    flex: 1,
  },
  messagesContent: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 12,
  },
  emptyWrap: {
    gap: 14,
  },
  welcomeCard: {
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    gap: 10,
  },
  welcomeText: {
    textAlign: 'center',
  },
  starterLabel: {
    fontWeight: '600',
    letterSpacing: 0.4,
    marginLeft: 4,
  },
  starterGrid: {
    gap: 8,
  },
  starterChip: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 44,
    justifyContent: 'center',
  },
  bubbleRow: {
    flexDirection: 'row',
  },
  bubbleRowUser: {
    justifyContent: 'flex-end',
  },
  bubbleRowBot: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '84%',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  userBubble: {
    borderBottomRightRadius: 4,
  },
  botBubble: {
    borderBottomLeftRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  thinkingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    minHeight: 44,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    fontSize: 15,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
