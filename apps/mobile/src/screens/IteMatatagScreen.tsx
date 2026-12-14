import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
import { useRouter } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import {
  AlertTriangle,
  BookOpen,
  ExternalLink,
  FileText,
  GraduationCap,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react-native';
import {
  AppHeader,
  Card,
  Screen,
  SegmentedControl,
} from '../components/ui';
import { EmptyState } from '../components/common/EmptyState';
import { Text } from '../components/ui/Text';
import { useTheme } from '../hooks/useTheme';
import { useAuthStore } from '../stores/auth-store';
import { useFloatingTabBarHeight } from '../lib/design-system';
import { iteInk, iteSemantics, iteTint, iteType } from '../lib/ite-design';
import { evaluateIteProgramToolAccess } from '../lib/ite-program-guard';
import {
  getMatatagHeaderMeta,
  resolveMatatagBack,
} from '../lib/ite-tool-back';
import { useIteToolBackNavigation } from '../hooks/useIteToolBackNavigation';
import { getMatatagData } from '../data/ite-matatag/data';
import { BEED_COURSE_DESCRIPTIONS, type CompetencyItem, type MatatagDocument } from '../data/ite-matatag/types';
import {
  filterGuides,
  formatSecondaryGradesNote,
  getDocumentSourceBadgeInfo,
  getGradeOptions,
  getSubjectOptions,
  isAllowedGuideUrl,
  isAllowedMirrorUrl,
  isOfficialDepedUrl,
  searchCompetencies,
} from '../data/ite-matatag/rules';
import { showAlert } from '../components/ui/AppDialog';

type MatatagTab = 'guides' | 'competencies';

export function IteMatatagScreen() {
  const router = useRouter();
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const tabBarHeight = useFloatingTabBarHeight();

  const access = useMemo(
    () => evaluateIteProgramToolAccess(user, 'BEEd'),
    [user]
  );

  const accent = iteInk(theme.isDark);
  const tint = iteTint(theme.isDark);
  const sem = iteSemantics[theme.isDark ? 'dark' : 'light'];

  const data = useMemo(() => getMatatagData(), []);
  const [selectedGrade, setSelectedGrade] = useState<string>('');
  const [selectedSubject, setSelectedSubject] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeTab, setActiveTab] = useState<MatatagTab>('guides');
  const [refreshing, setRefreshing] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOffline(state.isConnected === false);
    });
    return () => unsubscribe();
  }, []);

  const gradeOptions = useMemo(() => getGradeOptions(data), [data]);
  const subjectOptions = useMemo(
    () => getSubjectOptions(selectedGrade, data),
    [selectedGrade, data]
  );

  const filteredGuides = useMemo(
    () =>
      filterGuides(
        data.documents,
        selectedGrade || null,
        selectedSubject || null,
        searchQuery || null
      ),
    [data.documents, selectedGrade, selectedSubject, searchQuery]
  );

  const matchedCompetencies = useMemo(
    () =>
      searchCompetencies(
        data.documents,
        selectedGrade || null,
        selectedSubject || null,
        searchQuery || null
      ),
    [data.documents, selectedGrade, selectedSubject, searchQuery]
  );

  const hasActiveFilters = Boolean(selectedGrade || selectedSubject || searchQuery.trim());

  const primarySourcePage = data.sourcePages.find(
    (p) => (p.sourceType ?? 'official') === 'official'
  );
  const mirrorSourcePage = data.sourcePages.find((p) => p.sourceType === 'mirror');

  const handleResetFilters = useCallback(() => {
    setSelectedGrade('');
    setSelectedSubject('');
    setSearchQuery('');
  }, []);

  const handleOpenExternal = useCallback(
    async (url: string, label: string) => {
      if (isOffline) {
        showAlert(
          'Offline',
          `You appear to be offline. Connect to the internet to open ${label}.`
        );
        return;
      }
      try {
        await Linking.openURL(url);
      } catch {
        showAlert('Unable to Open Document', url);
      }
    },
    [isOffline]
  );

  const handleOpenGuide = useCallback(
    (doc: MatatagDocument) => {
      if (!isAllowedGuideUrl(doc)) {
        showAlert('Invalid Source URL', 'This guide link failed security validation.');
        return;
      }
      void handleOpenExternal(doc.url, doc.title);
    },
    [handleOpenExternal]
  );

  const handleShareCompetency = useCallback(async (comp: CompetencyItem) => {
    const text = comp.code
      ? `[${comp.code}] ${comp.learningCompetency}`
      : comp.learningCompetency;
    try {
      await Share.share({ message: text });
    } catch {
      showAlert('Share Failed', 'Could not share competency text.');
    }
  }, []);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 300);
  }, []);

  const backAction = useMemo(() => resolveMatatagBack({ activeTab }), [activeTab]);
  const headerMeta = useMemo(() => getMatatagHeaderMeta({ activeTab }), [activeTab]);

  const handleStepBack = useCallback(() => {
    if (backAction.type === 'to-guides') {
      setActiveTab('guides');
    }
  }, [backAction.type]);

  const { handleBack, allowImmediateRedirect } = useIteToolBackNavigation({
    hasInToolStep: backAction.type !== 'exit',
    onStepBack: handleStepBack,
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
        subtitle="BEEd · DepEd Elementary Curriculum Guides"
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
              onRefresh={handleRefresh}
              tintColor={accent}
            />
          }
        >
          <View style={styles.sectionGap}>
            {isOffline && (
              <View
                style={[styles.noticeBanner, { backgroundColor: tint, borderColor: `${accent}35` }]}
                accessibilityRole="text"
              >
                <WifiOff size={16} color={accent} />
                <Text style={[iteType.footnote, { color: theme.colors.text, flex: 1 }]}>
                  Offline mode: you can browse and filter all references locally. Opening external DepEd PDFs requires internet.
                </Text>
              </View>
            )}

            {/* Hero Card */}
            <Card
              style={[
                styles.card,
                { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
              ]}
            >
              <View style={styles.heroTopRow}>
                <View style={[styles.pill, { backgroundColor: tint }]}>
                  <GraduationCap size={14} color={accent} />
                  <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
                    BEEd · Elementary Education
                  </Text>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Plan a lesson in Lesson Plan Builder"
                  onPress={() => router.push('/student/lesson-plans' as never)}
                  style={[styles.ctaPill, { backgroundColor: accent }]}
                >
                  <Sparkles size={14} color="#FFFFFF" />
                  <Text style={[iteType.caption, { color: '#FFFFFF', fontWeight: '700' }]}>
                    Plan a lesson
                  </Text>
                </Pressable>
              </View>

              <Text style={[iteType.title, { color: theme.colors.text, marginTop: 10 }]}>
                MATATAG Curriculum Reference Hub
              </Text>
              <Text style={[iteType.subhead, { color: theme.colors.textSecondary, marginTop: 4 }]}>
                Official DepEd MATATAG curriculum guides, competencies, and elementary teaching references (Kindergarten to Grade 6).
              </Text>

              {/* Official & Mirror Source Notice */}
              <View
                style={[
                  styles.disclaimerBox,
                  { backgroundColor: tint, borderColor: `${accent}35`, marginTop: 12 },
                ]}
              >
                <View style={styles.rowStart}>
                  <ShieldCheck size={16} color={accent} style={{ marginTop: 2 }} />
                  <Text style={[iteType.caption, { color: theme.colors.text, flex: 1 }]}>
                    Official DepEd documents open from deped.gov.ph. Documents marked Unofficial copy come from a third-party site not affiliated with DepEd.
                  </Text>
                </View>

                <View style={styles.portalLinksRow}>
                  {primarySourcePage && isOfficialDepedUrl(primarySourcePage.url) && (
                    <Pressable
                      accessibilityRole="link"
                      accessibilityLabel="Open DepEd K-1-4-7 Portal"
                      onPress={() =>
                        void handleOpenExternal(primarySourcePage.url, 'DepEd K-1-4-7 Portal')
                      }
                      style={[styles.portalLink, { backgroundColor: theme.colors.card }]}
                    >
                      <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
                        DepEd K-1-4-7 Portal
                      </Text>
                      <ExternalLink size={13} color={accent} />
                    </Pressable>
                  )}
                  {mirrorSourcePage && isAllowedMirrorUrl(mirrorSourcePage.url) && (
                    <Pressable
                      accessibilityRole="link"
                      accessibilityLabel="Open Unofficial Mirror Index"
                      onPress={() =>
                        void handleOpenExternal(mirrorSourcePage.url, 'Mirror Index')
                      }
                      style={[styles.portalLink, { backgroundColor: theme.colors.card }]}
                    >
                      <Text style={[iteType.caption, { color: sem.warning, fontWeight: '700' }]}>
                        Mirror Index
                      </Text>
                      <ExternalLink size={13} color={sem.warning} />
                    </Pressable>
                  )}
                </View>
              </View>
            </Card>

            {/* Filter Card */}
            <Card
              style={[
                styles.card,
                { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
              ]}
            >
              <View style={styles.filterHeader}>
                <Text style={[iteType.headline, { color: theme.colors.text }]}>
                  Filter References
                </Text>
                {hasActiveFilters && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Reset curriculum filters"
                    onPress={handleResetFilters}
                    style={styles.resetBtn}
                  >
                    <X size={14} color={accent} />
                    <Text style={[iteType.footnote, { color: accent, fontWeight: '700' }]}>
                      Reset
                    </Text>
                  </Pressable>
                )}
              </View>

              {/* Search Input */}
              <View style={styles.searchWrap}>
                <Search size={16} color={theme.colors.textSecondary} />
                <TextInput
                  accessibilityLabel="Search curriculum guides or competencies"
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Search by title, subject, or BEEd course..."
                  placeholderTextColor={theme.colors.textMuted}
                  style={[styles.searchInput, { color: theme.colors.text }]}
                />
                {searchQuery.length > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear search query"
                    onPress={() => setSearchQuery('')}
                    hitSlop={8}
                    style={styles.clearIconBtn}
                  >
                    <X size={16} color={theme.colors.textSecondary} />
                  </Pressable>
                )}
              </View>

              {/* Elementary Grade Chips (K - Grade 6 strictly) */}
              <Text style={[iteType.caption, { color: theme.colors.textSecondary, fontWeight: '700', marginTop: 12 }]}>
                Elementary Grade (K - 6)
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="All Elementary Grades"
                  accessibilityState={{ selected: selectedGrade === '' }}
                  onPress={() => setSelectedGrade('')}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selectedGrade === '' ? accent : theme.colors.surfaceAlt,
                      borderColor: selectedGrade === '' ? accent : theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      iteType.footnote,
                      {
                        color: selectedGrade === '' ? '#FFFFFF' : theme.colors.text,
                        fontWeight: selectedGrade === '' ? '700' : '500',
                      },
                    ]}
                  >
                    All K-6
                  </Text>
                </Pressable>
                {gradeOptions.map((opt) => {
                  const active = selectedGrade === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      disabled={!opt.enabled}
                      accessibilityRole="button"
                      accessibilityLabel={opt.label}
                      accessibilityState={{ selected: active, disabled: !opt.enabled }}
                      onPress={() => setSelectedGrade(active ? '' : opt.key)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? accent : theme.colors.surfaceAlt,
                          borderColor: active ? accent : theme.colors.border,
                          opacity: opt.enabled ? 1 : 0.45,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          iteType.footnote,
                          {
                            color: active ? '#FFFFFF' : theme.colors.text,
                            fontWeight: active ? '700' : '500',
                          },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Subject Chips */}
              <Text style={[iteType.caption, { color: theme.colors.textSecondary, fontWeight: '700', marginTop: 12 }]}>
                Subject
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="All Subjects"
                  accessibilityState={{ selected: selectedSubject === '' }}
                  onPress={() => setSelectedSubject('')}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selectedSubject === '' ? accent : theme.colors.surfaceAlt,
                      borderColor: selectedSubject === '' ? accent : theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      iteType.footnote,
                      {
                        color: selectedSubject === '' ? '#FFFFFF' : theme.colors.text,
                        fontWeight: selectedSubject === '' ? '700' : '500',
                      },
                    ]}
                  >
                    All Subjects
                  </Text>
                </Pressable>
                {subjectOptions.map((subj) => {
                  const active = selectedSubject === subj.name;
                  return (
                    <Pressable
                      key={subj.name}
                      disabled={!subj.enabled}
                      accessibilityRole="button"
                      accessibilityLabel={subj.name}
                      accessibilityState={{ selected: active, disabled: !subj.enabled }}
                      onPress={() => setSelectedSubject(active ? '' : subj.name)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? accent : theme.colors.surfaceAlt,
                          borderColor: active ? accent : theme.colors.border,
                          opacity: subj.enabled ? 1 : 0.45,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          iteType.footnote,
                          {
                            color: active ? '#FFFFFF' : theme.colors.text,
                            fontWeight: active ? '700' : '500',
                          },
                        ]}
                      >
                        {subj.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </Card>

            {/* Tabs */}
            <SegmentedControl<MatatagTab>
              accessibilityLabel="MATATAG reference tabs"
              value={activeTab}
              onChange={setActiveTab}
              options={[
                { value: 'guides', label: `Curriculum Guides (${filteredGuides.length})` },
                { value: 'competencies', label: `Competencies (${matchedCompetencies.length})` },
              ]}
            />

            {/* Tab 1: Curriculum Guides */}
            {activeTab === 'guides' &&
              (filteredGuides.length === 0 ? (
                <EmptyState
                  icon={BookOpen}
                  title="No Curriculum Guides Found"
                  message="Try clearing your grade, subject, or search filter."
                />
              ) : (
                filteredGuides.map((doc) => {
                  const sourceInfo = getDocumentSourceBadgeInfo(doc);
                  const secondaryNote = formatSecondaryGradesNote(doc.grades);
                  const elementaryGrades = doc.grades
                    .filter((g) => g >= 0 && g <= 6)
                    .map((g) => (g === 0 ? 'K' : `G${g}`))
                    .join(', ');

                  return (
                    <Card
                      key={doc.id}
                      style={[
                        styles.card,
                        {
                          backgroundColor: theme.colors.card,
                          borderColor: sourceInfo.isMirror ? `${sem.warning}50` : theme.colors.border,
                        },
                      ]}
                    >
                      <View style={styles.docMetaRow}>
                        <View style={[styles.pill, { backgroundColor: tint }]}>
                          <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
                            {doc.subject}
                          </Text>
                        </View>
                        {elementaryGrades ? (
                          <View style={[styles.pill, { backgroundColor: theme.colors.surfaceAlt }]}>
                            <Text style={[iteType.caption, { color: theme.colors.textSecondary, fontWeight: '600' }]}>
                              {elementaryGrades}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      <Text style={[iteType.headline, { color: theme.colors.text, marginTop: 8 }]}>
                        {doc.title}
                      </Text>

                      {/* Source Badge */}
                      <View
                        style={[
                          styles.sourceBadge,
                          {
                            backgroundColor: sourceInfo.isMirror
                              ? `${sem.warning}1A`
                              : `${sem.success}18`,
                            marginTop: 8,
                          },
                        ]}
                      >
                        {sourceInfo.isMirror ? (
                          <AlertTriangle size={14} color={sem.warning} />
                        ) : (
                          <ShieldCheck size={14} color={sem.success} />
                        )}
                        <Text
                          style={[
                            iteType.caption,
                            {
                              color: sourceInfo.isMirror ? sem.warning : sem.success,
                              fontWeight: '600',
                              flex: 1,
                            },
                          ]}
                        >
                          {sourceInfo.badgeText}
                        </Text>
                      </View>

                      {secondaryNote && (
                        <Text style={[iteType.caption, { color: theme.colors.textSecondary, marginTop: 6 }]}>
                          Note: {secondaryNote}.
                        </Text>
                      )}

                      {doc.supportsCourses.length > 0 && (
                        <View style={{ marginTop: 10 }}>
                          <Text style={[iteType.caption, { color: theme.colors.textSecondary, fontWeight: '700' }]}>
                            Supports BEEd Courses:
                          </Text>
                          <View style={styles.coursesWrap}>
                            {doc.supportsCourses.map((courseCode) => {
                              const desc = (BEED_COURSE_DESCRIPTIONS as Record<string, string>)[courseCode];
                              return (
                                <View
                                  key={courseCode}
                                  style={[styles.courseChip, { backgroundColor: theme.colors.surfaceAlt }]}
                                >
                                  <Text style={[iteType.caption, { color: theme.colors.text, fontWeight: '700' }]}>
                                    {courseCode}
                                  </Text>
                                  {desc ? (
                                    <Text style={[iteType.caption, { color: theme.colors.textSecondary }]}>
                                      {' · '}
                                      {desc}
                                    </Text>
                                  ) : null}
                                </View>
                              );
                            })}
                          </View>
                        </View>
                      )}

                      <Pressable
                        accessibilityRole="link"
                        accessibilityLabel={`${sourceInfo.buttonLabel} for ${doc.title}`}
                        onPress={() => handleOpenGuide(doc)}
                        style={[
                          styles.openPdfBtn,
                          {
                            backgroundColor: sourceInfo.isMirror ? theme.colors.surfaceAlt : accent,
                            borderColor: sourceInfo.isMirror ? theme.colors.border : accent,
                            marginTop: 12,
                          },
                        ]}
                      >
                        <FileText
                          size={16}
                          color={sourceInfo.isMirror ? theme.colors.text : '#FFFFFF'}
                        />
                        <Text
                          style={[
                            iteType.footnote,
                            {
                              color: sourceInfo.isMirror ? theme.colors.text : '#FFFFFF',
                              fontWeight: '700',
                            },
                          ]}
                        >
                          {sourceInfo.buttonLabel}
                        </Text>
                        <ExternalLink
                          size={14}
                          color={sourceInfo.isMirror ? theme.colors.textSecondary : '#FFFFFF'}
                        />
                      </Pressable>
                    </Card>
                  );
                })
              ))}

            {/* Tab 2: Competencies */}
            {activeTab === 'competencies' &&
              (matchedCompetencies.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="No Indexed Competencies Yet"
                  message="Open any official DepEd PDF guide above to view full grade-level learning competencies, or plan a lesson directly in Lesson Plan Builder."
                />
              ) : (
                matchedCompetencies.map((item) => (
                  <Card
                    key={`${item.documentId}-${item.competency.id}`}
                    style={[
                      styles.card,
                      { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                    ]}
                  >
                    <View style={styles.docMetaRow}>
                      <View style={[styles.pill, { backgroundColor: tint }]}>
                        <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
                          {item.documentSubject} · Grade {item.competency.grade}
                        </Text>
                      </View>
                      {item.competency.code && (
                        <View style={[styles.pill, { backgroundColor: theme.colors.surfaceAlt }]}>
                          <Text style={[iteType.caption, { color: theme.colors.text, fontWeight: '700' }]}>
                            {item.competency.code}
                          </Text>
                        </View>
                      )}
                    </View>

                    <Text style={[iteType.subhead, { color: theme.colors.text, marginTop: 8 }]}>
                      {item.competency.learningCompetency}
                    </Text>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Share competency ${item.competency.code || item.competency.id}`}
                      onPress={() => void handleShareCompetency(item.competency)}
                      style={[
                        styles.shareCompBtn,
                        { backgroundColor: tint, marginTop: 10 },
                      ]}
                    >
                      <Share2 size={14} color={accent} />
                      <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
                        Share / Copy Competency
                      </Text>
                    </Pressable>
                  </Card>
                ))
              ))}
          </View>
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
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  card: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  ctaPill: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  disclaimerBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  rowStart: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  portalLinksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  portalLink: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  filterHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  resetBtn: {
    minHeight: 44,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  searchWrap: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.35)',
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 10,
  },
  clearIconBtn: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipRow: {
    gap: 8,
    paddingVertical: 8,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  sourceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  coursesWrap: {
    marginTop: 6,
    gap: 6,
  },
  courseChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  openPdfBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  shareCompBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
  },
});
