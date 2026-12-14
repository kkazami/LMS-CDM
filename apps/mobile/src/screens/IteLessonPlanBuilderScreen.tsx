import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FileText,
  GraduationCap,
  PenTool,
  RotateCcw,
  Share2,
  Sparkles,
  Trash2,
  WifiOff,
} from 'lucide-react-native';
import {
  AppHeader,
  Card,
  ErrorBanner,
  Screen,
  SegmentedControl,
} from '../components/ui';
import { Text } from '../components/ui/Text';
import { useTheme } from '../hooks/useTheme';
import { useAuthStore } from '../stores/auth-store';
import { useFloatingTabBarHeight } from '../lib/design-system';
import { iteInk, iteSemantics, iteTint, iteType } from '../lib/ite-design';
import { evaluateIteProgramToolAccess } from '../lib/ite-program-guard';
import {
  getLessonPlanHeaderMeta,
  resolveLessonPlanBack,
} from '../lib/ite-tool-back';
import { useIteToolBackNavigation } from '../hooks/useIteToolBackNavigation';
import {
  deleteIteToolStorage,
  readIteToolStorage,
  writeIteToolStorage,
} from '../lib/ite-tool-storage';
import {
  LESSON_PLAN_FRAMEWORKS,
  getDefaultFramework,
  getFrameworkById,
} from '../data/ite-lesson-plans/frameworks';
import {
  MAX_FIELD_LENGTH,
  MAX_TOTAL_PLAN_BYTES,
  buildPlanText,
  deserializeDraft,
  generateFilenameSlug,
  getDraftStorageKey,
  isDraftNonEmpty,
  parseLessonFramework,
  serializeDraft,
  validatePlan,
} from '../data/ite-lesson-plans/rules';
import type {
  FrameworkId,
  LessonPlanFormValues,
  LessonPlanHeaderFields,
} from '../data/ite-lesson-plans/types';
import { showAlert } from '../components/ui/AppDialog';

type BuilderViewMode = 'learn' | 'build' | 'preview';

const HEADER_FIELDS: Array<{
  key: keyof LessonPlanHeaderFields;
  label: string;
  placeholder: string;
  multiline?: boolean;
}> = [
  { key: 'subject', label: 'Subject / Learning Area', placeholder: 'e.g. Science, Mathematics, English' },
  { key: 'gradeLevel', label: 'Grade / Year Level', placeholder: 'e.g. Grade 4, Grade 8' },
  { key: 'topic', label: 'Lesson Topic', placeholder: 'e.g. States of Matter, Perimeter of Quadrilaterals' },
  { key: 'date', label: 'Date', placeholder: 'YYYY-MM-DD' },
  { key: 'preparedBy', label: 'Prepared By', placeholder: 'Your name' },
  {
    key: 'learningCompetency',
    label: 'Learning Competency',
    placeholder: 'Paste or write the DepEd curriculum competency...',
    multiline: true,
  },
  {
    key: 'learningObjectives',
    label: 'Learning Objectives',
    placeholder: 'List specific, measurable learner objectives...',
    multiline: true,
  },
  {
    key: 'materials',
    label: 'Instructional Materials & Resources',
    placeholder: 'Visual aids, worksheets, lab tools, digital resources...',
    multiline: true,
  },
];

export function IteLessonPlanBuilderScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ framework?: string; topic?: string }>();
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const tabBarHeight = useFloatingTabBarHeight();

  const access = useMemo(
    () => evaluateIteProgramToolAccess(user, 'ALL_ITE_PROGRAMS'),
    [user]
  );

  const accent = iteInk(theme.isDark);
  const tint = iteTint(theme.isDark);
  const sem = iteSemantics[theme.isDark ? 'dark' : 'light'];

  const rawFrameworkParam = typeof params.framework === 'string' ? params.framework : undefined;
  const rawTopicParam = typeof params.topic === 'string' ? params.topic.trim() : '';

  const [activeFrameworkId, setActiveFrameworkId] = useState<FrameworkId | null>(() => {
    const parsed = parseLessonFramework(rawFrameworkParam);
    if (parsed) return parsed;
    if (rawTopicParam) return getDefaultFramework().id;
    return null;
  });
  const [activeMode, setActiveMode] = useState<BuilderViewMode>('build');
  const [draftStatus, setDraftStatus] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const hydratedFrameworkRef = useRef<FrameworkId | null>(null);

  const createEmptyFormValues = useCallback(
    (fwId: FrameworkId, topicOverride?: string): LessonPlanFormValues => ({
      frameworkId: fwId,
      headers: {
        subject: '',
        gradeLevel: '',
        topic: topicOverride || '',
        learningCompetency: '',
        learningObjectives: '',
        materials: '',
        date: new Date().toISOString().split('T')[0] ?? '',
        preparedBy: user?.name || '',
      },
      stages: {},
    }),
    [user?.name]
  );

  const [formValues, setFormValues] = useState<LessonPlanFormValues>(() =>
    createEmptyFormValues(activeFrameworkId ?? 'ilaw', rawTopicParam)
  );

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOffline(state.isConnected === false);
    });
    return () => unsubscribe();
  }, []);

  const refreshDraftStatus = useCallback(async () => {
    if (!user?.id || !access.allowed) return;
    try {
      setError(null);
      const next: Record<string, boolean> = {};
      for (const fw of LESSON_PLAN_FRAMEWORKS) {
        const raw = await readIteToolStorage(
          user.id,
          user.institute?.code,
          getDraftStorageKey(fw.id)
        );
        const draft = deserializeDraft(raw, fw.id);
        next[fw.id] = isDraftNonEmpty(draft);
      }
      setDraftStatus(next);
    } catch {
      setError('Could not load saved lesson plan drafts.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id, user?.institute?.code, access.allowed]);

  useEffect(() => {
    void refreshDraftStatus();
  }, [refreshDraftStatus]);

  // Load draft whenever activeFrameworkId changes
  useEffect(() => {
    if (!activeFrameworkId || !user?.id || !access.allowed) return;
    let active = true;
    hydratedFrameworkRef.current = null;
    (async () => {
      try {
        const raw = await readIteToolStorage(
          user.id,
          user.institute?.code,
          getDraftStorageKey(activeFrameworkId)
        );
        if (!active) return;
        const draft = deserializeDraft(raw, activeFrameworkId);
        if (draft) {
          if (rawTopicParam) {
            draft.headers.topic = rawTopicParam;
          }
          setFormValues(draft);
          setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        } else {
          setFormValues(createEmptyFormValues(activeFrameworkId, rawTopicParam));
          setLastSavedAt(null);
        }
        hydratedFrameworkRef.current = activeFrameworkId;
      } catch {
        if (!active) return;
        setFormValues(createEmptyFormValues(activeFrameworkId, rawTopicParam));
        hydratedFrameworkRef.current = activeFrameworkId;
      }
    })();
    return () => {
      active = false;
    };
  }, [activeFrameworkId, user?.id, user?.institute?.code, access.allowed, rawTopicParam, createEmptyFormValues]);

  // Autosave whenever formValues changes after hydration
  useEffect(() => {
    if (
      !activeFrameworkId ||
      hydratedFrameworkRef.current !== activeFrameworkId ||
      !user?.id ||
      !access.allowed
    ) {
      return;
    }
    const timer = setTimeout(() => {
      const serialized = serializeDraft(formValues);
      void writeIteToolStorage(
        user.id,
        user.institute?.code,
        getDraftStorageKey(activeFrameworkId),
        serialized
      ).then((ok) => {
        if (ok) {
          setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
          setDraftStatus((prev) => ({
            ...prev,
            [activeFrameworkId]: isDraftNonEmpty(formValues),
          }));
        }
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [formValues, activeFrameworkId, user?.id, user?.institute?.code, access.allowed]);

  const framework = useMemo(
    () => (activeFrameworkId ? getFrameworkById(activeFrameworkId) ?? getDefaultFramework() : getDefaultFramework()),
    [activeFrameworkId]
  );

  const validation = useMemo(() => validatePlan(formValues), [formValues]);
  const previewText = useMemo(() => buildPlanText(framework, formValues), [framework, formValues]);

  const handleUpdateHeader = useCallback(
    (field: keyof LessonPlanHeaderFields, value: string) => {
      setFormValues((prev) => ({
        ...prev,
        headers: { ...prev.headers, [field]: value },
      }));
    },
    []
  );

  const handleUpdateStage = useCallback((stageId: string, value: string) => {
    setFormValues((prev) => ({
      ...prev,
      stages: { ...prev.stages, [stageId]: value },
    }));
  }, []);

  const handleLoadSample = useCallback(() => {
    const sample = framework.samplePlan;
    const stageMap: Record<string, string> = {};
    for (const sec of sample.sections) {
      stageMap[sec.stageId] = sec.content;
    }
    setFormValues({
      frameworkId: framework.id,
      headers: {
        subject: sample.subject,
        gradeLevel: sample.gradeLevel,
        topic: sample.topic,
        learningCompetency: sample.learningCompetency,
        learningObjectives: sample.learningObjectives,
        materials: sample.materials,
        date: new Date().toISOString().split('T')[0] ?? '',
        preparedBy: user?.name || 'Pre-Service Teacher',
      },
      stages: stageMap,
    });
    setActiveMode('build');
  }, [framework, user?.name]);

  const handleClearDraft = useCallback(() => {
    if (!activeFrameworkId) return;
    showAlert(
      'Clear Lesson Plan Draft?',
      `Reset all fields in your ${framework.name} draft?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear Draft',
          style: 'destructive',
          onPress: () => {
            void deleteIteToolStorage(
              user?.id,
              user?.institute?.code,
              getDraftStorageKey(activeFrameworkId)
            );
            setFormValues(createEmptyFormValues(activeFrameworkId));
            setLastSavedAt(null);
            setDraftStatus((prev) => ({ ...prev, [activeFrameworkId]: false }));
          },
        },
      ]
    );
  }, [activeFrameworkId, framework.name, user?.id, user?.institute?.code, createEmptyFormValues]);

  const handleShareText = useCallback(async () => {
    try {
      await Share.share({
        title: formValues.headers.topic || `${framework.name} Lesson Plan`,
        message: previewText,
      });
    } catch {
      showAlert('Share Failed', 'Could not open the share sheet.');
    }
  }, [formValues.headers.topic, framework.name, previewText]);

  const handleExportFile = useCallback(
    async (format: 'md' | 'txt') => {
      try {
        const filename = generateFilenameSlug(formValues.headers.topic, framework.id, format);
        if (Platform.OS === 'web') {
          await Share.share({ title: filename, message: previewText });
          return;
        }
        const dir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
        if (!dir) {
          await handleShareText();
          return;
        }
        const fileUri = `${dir}${filename}`;
        await FileSystem.writeAsStringAsync(fileUri, previewText);
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(fileUri, {
            mimeType: format === 'md' ? 'text/markdown' : 'text/plain',
            dialogTitle: `Export ${filename}`,
          });
          setExportStatus(`Exported ${filename}`);
          setTimeout(() => setExportStatus(null), 2500);
        } else {
          await handleShareText();
        }
      } catch {
        showAlert('Export Error', 'Unable to export lesson plan file right now.');
      }
    },
    [formValues.headers.topic, framework.id, previewText, handleShareText]
  );

  const openExternalLink = useCallback(async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      showAlert('Unable to Open Link', url);
    }
  }, []);

  const flushPendingDraft = useCallback(() => {
    if (
      !activeFrameworkId ||
      hydratedFrameworkRef.current !== activeFrameworkId ||
      !user?.id ||
      !access.allowed
    ) {
      return;
    }
    const serialized = serializeDraft(formValues);
    void writeIteToolStorage(
      user.id,
      user.institute?.code,
      getDraftStorageKey(activeFrameworkId),
      serialized
    );
  }, [activeFrameworkId, formValues, user?.id, user?.institute?.code, access.allowed]);

  const backAction = useMemo(
    () => resolveLessonPlanBack({ activeFrameworkId, activeMode }),
    [activeFrameworkId, activeMode]
  );

  const headerMeta = useMemo(
    () =>
      getLessonPlanHeaderMeta(
        { activeFrameworkId, activeMode },
        activeFrameworkId ? framework.name : undefined
      ),
    [activeFrameworkId, activeMode, framework.name]
  );

  const handleStepBack = useCallback(() => {
    flushPendingDraft();
    if (backAction.type === 'to-build') {
      setActiveMode('build');
    } else if (backAction.type === 'to-hub') {
      setActiveFrameworkId(null);
      setActiveMode('build');
    }
  }, [backAction.type, flushPendingDraft]);

  const { handleBack, allowImmediateRedirect } = useIteToolBackNavigation({
    hasInToolStep: backAction.type !== 'exit',
    onStepBack: handleStepBack,
    onBeforeExit: flushPendingDraft,
  });

  useEffect(() => {
    if (!access.allowed) {
      allowImmediateRedirect();
      router.replace('/student/(tabs)/dashboard' as never);
    }
  }, [access.allowed, allowImmediateRedirect, router]);

  if (!access.allowed) {
    return null;
  }

  return (
    <Screen>
      <AppHeader
        title={headerMeta.title}
        subtitle={
          activeFrameworkId
            ? `${access.programCode} · ${framework.count} ${framework.unitLabel}`
            : `ITE ${access.programCode} · DepEd ILAW, 4A\u2019s, 5E\u2019s & 6E\u2019s`
        }
        showBack={true}
        backAccessibilityLabel={headerMeta.backLabel}
        onBack={handleBack}
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: tabBarHeight.contentPaddingBottom + 16 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void refreshDraftStatus();
              }}
              tintColor={accent}
            />
          }
        >
          {isOffline && (
            <View
              style={[
                styles.noticeBanner,
                { backgroundColor: tint, borderColor: `${accent}35` },
              ]}
              accessibilityRole="text"
            >
              <WifiOff size={16} color={accent} />
              <Text style={[iteType.footnote, { color: theme.colors.text, flex: 1 }]}>
                Offline mode: all frameworks and drafts work locally on your device. External DepEd links require internet.
              </Text>
            </View>
          )}

          {error && (
            <ErrorBanner
              message={error}
              onRetry={() => {
                setLoading(true);
                void refreshDraftStatus();
              }}
            />
          )}

          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={accent} />
              <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 10 }]}>
                Loading Lesson Plan Builder...
              </Text>
            </View>
          ) : !activeFrameworkId ? (
            /* ── HUB VIEW: FRAMEWORK PICKER ── */
            <View style={styles.sectionGap}>
              <Card
                style={[
                  styles.heroCard,
                  { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                ]}
              >
                <View style={styles.badgeRow}>
                  <View style={[styles.pill, { backgroundColor: tint }]}>
                    <GraduationCap size={14} color={accent} />
                    <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
                      ITE · {access.programCode}
                    </Text>
                  </View>
                </View>
                <Text style={[iteType.title, { color: theme.colors.text, marginTop: 8 }]}>
                  Choose a Lesson Framework
                </Text>
                <Text style={[iteType.subhead, { color: theme.colors.textSecondary, marginTop: 4 }]}>
                  Learn each instructional model, draft plans with autosave, and export to Markdown or plain text.
                </Text>
              </Card>

              {LESSON_PLAN_FRAMEWORKS.map((fw) => {
                const hasDraft = Boolean(draftStatus[fw.id]);
                return (
                  <Pressable
                    key={fw.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${fw.name}. ${fw.count} ${fw.unitLabel}${hasDraft ? '. Draft saved' : ''}`}
                    onPress={() => {
                      setActiveFrameworkId(fw.id);
                      setActiveMode('build');
                    }}
                    style={({ pressed }) => [
                      styles.frameworkCard,
                      {
                        backgroundColor: theme.colors.card,
                        borderColor: hasDraft ? accent : theme.colors.border,
                        opacity: pressed ? 0.92 : 1,
                      },
                    ]}
                  >
                    <View style={styles.frameworkTopRow}>
                      <View style={[styles.iconTile, { backgroundColor: tint }]}>
                        <FileText size={20} color={accent} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[iteType.headline, { color: theme.colors.text }]}>
                          {fw.name}
                        </Text>
                        <Text style={[iteType.caption, { color: theme.colors.textSecondary, marginTop: 2 }]}>
                          {fw.count} {fw.unitLabel} · {fw.originNote.split('.')[0]}
                        </Text>
                      </View>
                      <ChevronRight size={20} color={theme.colors.textMuted} />
                    </View>

                    <Text
                      style={[iteType.subhead, { color: theme.colors.textSecondary, marginTop: 10 }]}
                    >
                      {fw.shortDescription}
                    </Text>

                    <View style={styles.frameworkFooter}>
                      <View style={styles.stageChipsRow}>
                        {fw.stages.slice(0, 4).map((st) => (
                          <View
                            key={st.id}
                            style={[styles.stageChip, { backgroundColor: theme.colors.surfaceAlt }]}
                          >
                            <Text style={[iteType.caption, { color: theme.colors.textSecondary }]}>
                              {st.name}
                            </Text>
                          </View>
                        ))}
                        {fw.stages.length > 4 && (
                          <View style={[styles.stageChip, { backgroundColor: theme.colors.surfaceAlt }]}>
                            <Text style={[iteType.caption, { color: theme.colors.textSecondary }]}>
                              +{fw.stages.length - 4} more
                            </Text>
                          </View>
                        )}
                      </View>

                      {hasDraft && (
                        <View style={[styles.draftBadge, { backgroundColor: `${sem.success}1F` }]}>
                          <Check size={12} color={sem.success} />
                          <Text style={[iteType.caption, { color: sem.success, fontWeight: '700' }]}>
                            Draft saved
                          </Text>
                        </View>
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            /* ── FRAMEWORK WORKSPACE ── */
            <View style={styles.sectionGap}>
              <SegmentedControl<BuilderViewMode>
                accessibilityLabel="Lesson plan view mode"
                value={activeMode}
                onChange={setActiveMode}
                options={[
                  { value: 'build', label: 'Build' },
                  { value: 'learn', label: 'Learn' },
                  { value: 'preview', label: 'Preview' },
                ]}
              />

              {/* ── BUILD MODE ── */}
              {activeMode === 'build' && (
                <View style={styles.sectionGap}>
                  {/* Toolbar */}
                  <View style={styles.toolbarRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Load sample lesson plan"
                      onPress={handleLoadSample}
                      style={[
                        styles.actionBtn,
                        { backgroundColor: tint, borderColor: `${accent}35` },
                      ]}
                    >
                      <Sparkles size={16} color={accent} />
                      <Text style={[iteType.footnote, { color: accent, fontWeight: '700' }]}>
                        Load Sample
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Clear current lesson plan draft"
                      onPress={handleClearDraft}
                      style={[
                        styles.actionBtn,
                        { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                      ]}
                    >
                      <Trash2 size={16} color={sem.danger} />
                      <Text style={[iteType.footnote, { color: sem.danger, fontWeight: '600' }]}>
                        Clear Draft
                      </Text>
                    </Pressable>
                  </View>

                  {/* Status & Size Limit */}
                  <View style={styles.metaBar}>
                    <Text style={[iteType.caption, { color: theme.colors.textSecondary }]}>
                      {lastSavedAt ? `Autosaved at ${lastSavedAt}` : 'Changes autosave locally'}
                    </Text>
                    <Text
                      style={[
                        iteType.caption,
                        {
                          color:
                            validation.totalBytes > MAX_TOTAL_PLAN_BYTES
                              ? sem.danger
                              : theme.colors.textSecondary,
                          fontWeight: '600',
                        },
                      ]}
                    >
                      {(validation.totalBytes / 1024).toFixed(1)} / 60 KB
                    </Text>
                  </View>

                  {!validation.valid && (
                    <View
                      style={[
                        styles.errorCallout,
                        { backgroundColor: `${sem.danger}16`, borderColor: `${sem.danger}45` },
                      ]}
                      accessibilityRole="alert"
                    >
                      <AlertCircle size={16} color={sem.danger} />
                      <Text style={[iteType.footnote, { color: sem.danger, flex: 1 }]}>
                        {validation.errors._total ||
                          'One or more fields exceed the 4,000-character limit. Shorten highlighted sections.'}
                      </Text>
                    </View>
                  )}

                  {/* Section I & II: Header Details */}
                  <Card
                    style={[
                      styles.formCard,
                      { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                    ]}
                  >
                    <View style={styles.cardHeaderRow}>
                      <PenTool size={16} color={accent} />
                      <Text style={[iteType.headline, { color: theme.colors.text }]}>
                        Lesson Details & Objectives
                      </Text>
                    </View>

                    {HEADER_FIELDS.map((field) => {
                      const val = formValues.headers[field.key] ?? '';
                      const errMsg = validation.errors[`header_${field.key}`];
                      return (
                        <View key={field.key} style={styles.fieldGroup}>
                          <View style={styles.fieldLabelRow}>
                            <Text style={[iteType.footnote, { color: theme.colors.text, fontWeight: '600' }]}>
                              {field.label}
                            </Text>
                            {val.length > 0 && (
                              <Text
                                style={[
                                  iteType.caption,
                                  { color: errMsg ? sem.danger : theme.colors.textMuted },
                                ]}
                              >
                                {val.length}/{MAX_FIELD_LENGTH}
                              </Text>
                            )}
                          </View>
                          <TextInput
                            accessibilityLabel={field.label}
                            value={val}
                            onChangeText={(txt) => handleUpdateHeader(field.key, txt)}
                            placeholder={field.placeholder}
                            placeholderTextColor={theme.colors.textMuted}
                            multiline={Boolean(field.multiline)}
                            textAlignVertical={field.multiline ? 'top' : 'center'}
                            style={[
                              styles.input,
                              field.multiline && styles.multilineInput,
                              {
                                color: theme.colors.text,
                                backgroundColor: theme.colors.surfaceAlt,
                                borderColor: errMsg ? sem.danger : theme.colors.border,
                              },
                            ]}
                          />
                          {errMsg && (
                            <Text style={[iteType.caption, { color: sem.danger, marginTop: 4 }]}>
                              {errMsg}
                            </Text>
                          )}
                        </View>
                      );
                    })}
                  </Card>

                  {/* Section III: Dynamic Framework Stages */}
                  <Card
                    style={[
                      styles.formCard,
                      { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                    ]}
                  >
                    <View style={styles.cardHeaderRow}>
                      <BookOpen size={16} color={accent} />
                      <Text style={[iteType.headline, { color: theme.colors.text }]}>
                        Instructional Procedure ({framework.name})
                      </Text>
                    </View>

                    {framework.stages.map((stage, idx) => {
                      const val = formValues.stages[stage.id] ?? '';
                      const errMsg = validation.errors[`stage_${stage.id}`];
                      return (
                        <View key={stage.id} style={styles.fieldGroup}>
                          <View style={styles.fieldLabelRow}>
                            <Text style={[iteType.subhead, { color: theme.colors.text, fontWeight: '700', flex: 1 }]}>
                              {idx + 1}. {stage.name}
                            </Text>
                            <Text
                              style={[
                                iteType.caption,
                                { color: errMsg ? sem.danger : theme.colors.textMuted },
                              ]}
                            >
                              {val.length}/{MAX_FIELD_LENGTH}
                            </Text>
                          </View>
                          <Text style={[iteType.caption, { color: theme.colors.textSecondary, marginBottom: 6 }]}>
                            {stage.purpose}
                          </Text>
                          <TextInput
                            accessibilityLabel={`${stage.name} procedure`}
                            value={val}
                            onChangeText={(txt) => handleUpdateStage(stage.id, txt)}
                            placeholder={stage.guideQuestions[0]}
                            placeholderTextColor={theme.colors.textMuted}
                            multiline
                            textAlignVertical="top"
                            style={[
                              styles.input,
                              styles.stageInput,
                              {
                                color: theme.colors.text,
                                backgroundColor: theme.colors.surfaceAlt,
                                borderColor: errMsg ? sem.danger : theme.colors.border,
                              },
                            ]}
                          />
                          <Text style={[iteType.caption, { color: accent, marginTop: 4 }]}>
                            Tip: {stage.writingTip}
                          </Text>
                          {errMsg && (
                            <Text style={[iteType.caption, { color: sem.danger, marginTop: 4 }]}>
                              {errMsg}
                            </Text>
                          )}
                        </View>
                      );
                    })}
                  </Card>
                </View>
              )}

              {/* ── LEARN MODE ── */}
              {activeMode === 'learn' && (
                <View style={styles.sectionGap}>
                  <Card
                    style={[
                      styles.formCard,
                      { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                    ]}
                  >
                    <Text style={[iteType.title, { color: theme.colors.text }]}>
                      About {framework.name}
                    </Text>
                    <Text style={[iteType.subhead, { color: theme.colors.textSecondary, marginTop: 6 }]}>
                      {framework.shortDescription}
                    </Text>
                    <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 10 }]}>
                      <Text style={{ fontWeight: '700', color: theme.colors.text }}>Origin: </Text>
                      {framework.originNote}
                    </Text>
                    <Text style={[iteType.caption, { color: theme.colors.textMuted, marginTop: 6 }]}>
                      {framework.sourceCitation}
                    </Text>

                    {framework.sourceLinks && framework.sourceLinks.length > 0 && (
                      <View style={{ marginTop: 12, gap: 8 }}>
                        {framework.sourceLinks.map((lnk) => (
                          <Pressable
                            key={lnk.url}
                            accessibilityRole="link"
                            accessibilityLabel={`Open ${lnk.label}`}
                            onPress={() => void openExternalLink(lnk.url)}
                            style={[styles.linkRow, { backgroundColor: tint }]}
                          >
                            <Text style={[iteType.footnote, { color: accent, fontWeight: '600', flex: 1 }]}>
                              {lnk.label}
                            </Text>
                            <ExternalLink size={15} color={accent} />
                          </Pressable>
                        ))}
                      </View>
                    )}
                  </Card>

                  {framework.stages.map((stage, idx) => (
                    <Card
                      key={stage.id}
                      style={[
                        styles.formCard,
                        { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                      ]}
                    >
                      <Text style={[iteType.headline, { color: accent }]}>
                        {idx + 1}. {stage.name}
                      </Text>
                      <Text style={[iteType.subhead, { color: theme.colors.text, marginTop: 4 }]}>
                        {stage.purpose}
                      </Text>

                      <Text style={[iteType.footnote, { color: theme.colors.text, fontWeight: '700', marginTop: 10 }]}>
                        Teacher does:
                      </Text>
                      {stage.teacherDoes.map((line, i) => (
                        <Text key={i} style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 3 }]}>
                          • {line}
                        </Text>
                      ))}

                      <Text style={[iteType.footnote, { color: theme.colors.text, fontWeight: '700', marginTop: 10 }]}>
                        Learners do:
                      </Text>
                      {stage.learnersDo.map((line, i) => (
                        <Text key={i} style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 3 }]}>
                          • {line}
                        </Text>
                      ))}

                      <View style={[styles.tipBox, { backgroundColor: tint, marginTop: 10 }]}>
                        <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
                          Guide Questions
                        </Text>
                        {stage.guideQuestions.map((q, i) => (
                          <Text key={i} style={[iteType.footnote, { color: theme.colors.text, marginTop: 3 }]}>
                            {i + 1}. {q}
                          </Text>
                        ))}
                      </View>
                    </Card>
                  ))}

                  {/* Sample Exemplar */}
                  <Card
                    style={[
                      styles.formCard,
                      { backgroundColor: theme.colors.card, borderColor: accent },
                    ]}
                  >
                    <Text style={[iteType.headline, { color: theme.colors.text }]}>
                      Exemplar Sample: {framework.samplePlan.topic}
                    </Text>
                    <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 4 }]}>
                      {framework.samplePlan.subject} · {framework.samplePlan.gradeLevel}
                    </Text>
                    <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 8 }]}>
                      <Text style={{ fontWeight: '700', color: theme.colors.text }}>Competency: </Text>
                      {framework.samplePlan.learningCompetency}
                    </Text>

                    {framework.samplePlan.sections.map((sec) => (
                      <View
                        key={sec.stageId}
                        style={[styles.sampleStageBox, { borderTopColor: theme.colors.border }]}
                      >
                        <Text style={[iteType.footnote, { color: accent, fontWeight: '700' }]}>
                          {sec.stageName}
                        </Text>
                        <Text style={[iteType.footnote, { color: theme.colors.text, marginTop: 4 }]}>
                          {sec.content}
                        </Text>
                        <Text style={[iteType.caption, { color: theme.colors.textSecondary, marginTop: 4, fontStyle: 'italic' }]}>
                          Why this works: {sec.annotation}
                        </Text>
                      </View>
                    ))}

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Use this sample plan in Build mode"
                      onPress={handleLoadSample}
                      style={[styles.primaryBtn, { backgroundColor: accent, marginTop: 14 }]}
                    >
                      <Sparkles size={16} color="#FFFFFF" />
                      <Text style={[iteType.headline, { color: '#FFFFFF' }]}>
                        Use Sample in Build Mode
                      </Text>
                    </Pressable>
                  </Card>
                </View>
              )}

              {/* ── PREVIEW & EXPORT MODE ── */}
              {activeMode === 'preview' && (
                <View style={styles.sectionGap}>
                  <View style={styles.toolbarRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Share lesson plan text"
                      onPress={() => void handleShareText()}
                      style={[styles.actionBtn, { backgroundColor: accent, borderColor: accent }]}
                    >
                      <Share2 size={16} color="#FFFFFF" />
                      <Text style={[iteType.footnote, { color: '#FFFFFF', fontWeight: '700' }]}>
                        Share
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Export lesson plan as Markdown file"
                      onPress={() => void handleExportFile('md')}
                      style={[
                        styles.actionBtn,
                        { backgroundColor: tint, borderColor: `${accent}35` },
                      ]}
                    >
                      <Download size={16} color={accent} />
                      <Text style={[iteType.footnote, { color: accent, fontWeight: '700' }]}>
                        Export .md
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Export lesson plan as plain text file"
                      onPress={() => void handleExportFile('txt')}
                      style={[
                        styles.actionBtn,
                        { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                      ]}
                    >
                      <Download size={16} color={theme.colors.text} />
                      <Text style={[iteType.footnote, { color: theme.colors.text, fontWeight: '600' }]}>
                        Export .txt
                      </Text>
                    </Pressable>
                  </View>

                  {exportStatus && (
                    <View style={[styles.noticeBanner, { backgroundColor: `${sem.success}18`, borderColor: `${sem.success}40` }]}>
                      <Check size={16} color={sem.success} />
                      <Text style={[iteType.footnote, { color: sem.success, fontWeight: '600' }]}>
                        {exportStatus}
                      </Text>
                    </View>
                  )}

                  <Card
                    style={[
                      styles.formCard,
                      { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                    ]}
                  >
                    <View style={styles.cardHeaderRow}>
                      <Eye size={16} color={accent} />
                      <Text style={[iteType.headline, { color: theme.colors.text }]}>
                        Formatted Lesson Plan Preview
                      </Text>
                    </View>

                    <Text
                      selectable
                      style={[
                        iteType.footnote,
                        {
                          color: theme.colors.text,
                          marginTop: 10,
                          lineHeight: 21,
                        },
                      ]}
                    >
                      {previewText}
                    </Text>
                  </Card>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Return to Build Mode"
                    onPress={() => setActiveMode('build')}
                    style={[
                      styles.actionBtn,
                      {
                        alignSelf: 'flex-start',
                        backgroundColor: theme.colors.card,
                        borderColor: theme.colors.border,
                      },
                    ]}
                  >
                    <RotateCcw size={15} color={accent} />
                    <Text style={[iteType.footnote, { color: accent, fontWeight: '600' }]}>
                      Back to Editor
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  sectionGap: {
    gap: 14,
  },
  centerBox: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  errorCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  heroCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  frameworkCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    minHeight: 44,
  },
  frameworkTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconTile: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frameworkFooter: {
    marginTop: 12,
    gap: 8,
  },
  stageChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  stageChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  draftBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  toolbarRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  actionBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtn: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  metaBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 2,
  },
  formCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  fieldGroup: {
    marginTop: 14,
  },
  fieldLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    gap: 8,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  multilineInput: {
    minHeight: 84,
  },
  stageInput: {
    minHeight: 112,
  },
  linkRow: {
    minHeight: 44,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tipBox: {
    padding: 12,
    borderRadius: 12,
  },
  sampleStageBox: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
