import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import { WebView } from 'react-native-webview';
import {
  ArrowDown,
  ArrowUp,
  Edit2,
  ExternalLink,
  Film,
  GraduationCap,
  Heart,
  Link2,
  ListPlus,
  Music,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Unlink,
  WifiOff,
  X,
} from 'lucide-react-native';
import {
  AppHeader,
  Card,
  ErrorBanner,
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
  getNurseryLibraryHeaderMeta,
  resolveNurseryLibraryBack,
} from '../lib/ite-tool-back';
import { useIteToolBackNavigation } from '../hooks/useIteToolBackNavigation';
import { readIteToolStorage, writeIteToolStorage } from '../lib/ite-tool-storage';
import { getNurseryLibraryData } from '../data/ite-nursery-library/data';
import {
  MAX_PLAYLISTS,
  addToPlaylist,
  buildEmbedUrl,
  buildSearchUrl,
  createPlaylist,
  deletePlaylist,
  deserializePlaylists,
  filterItems,
  isValidYoutubeId,
  moveInPlaylist,
  removeFromPlaylist,
  renamePlaylist,
  serializePlaylists,
} from '../data/ite-nursery-library/rules';
import {
  MAX_CUSTOM_VIDEOS,
  STORAGE_KEY_ATTACHED_VIDEOS,
  STORAGE_KEY_CUSTOM_VIDEOS,
  deserializeAttachedVideos,
  deserializeCustomVideos,
  parseYouTubeUrl,
  sanitizeCustomNotes,
  sanitizeCustomTitle,
  serializeAttachedVideos,
  serializeCustomVideos,
  type AttachedVideoRecord,
  type CustomNurseryVideo,
} from '../data/ite-nursery-library/youtube';
import type { NurseryAgeRange, Playlist } from '../data/ite-nursery-library/types';
import { showAlert } from '../components/ui/AppDialog';

type NurseryTab = 'library' | 'videos' | 'playlists';

const STORAGE_KEY_FAVORITES = 'cdm_beced_favorites_v1';
const STORAGE_KEY_PLAYLISTS = 'cdm_beced_playlists_v1';

const LANGUAGES = ['all', 'Filipino', 'English'] as const;
const AGE_RANGES = ['all', '2-3', '3-4', '4-5', '5-6'] as const;
const ITEM_TYPES = [
  { id: 'all', label: 'All Types' },
  { id: 'song', label: 'Song' },
  { id: 'rhyme', label: 'Rhyme' },
  { id: 'lullaby', label: 'Lullaby' },
  { id: 'educational-video', label: 'Educational Video' },
] as const;

export function IteNurseryLibraryScreen() {
  const router = useRouter();
  const theme = useTheme();
  const user = useAuthStore((s) => s.user);
  const tabBarHeight = useFloatingTabBarHeight();

  const access = useMemo(
    () => evaluateIteProgramToolAccess(user, 'BECEd'),
    [user]
  );

  const accent = iteInk(theme.isDark);
  const tint = iteTint(theme.isDark);
  const sem = iteSemantics[theme.isDark ? 'dark' : 'light'];

  const data = useMemo(() => getNurseryLibraryData(), []);
  const categoryNameMap = useMemo(
    () => new Map(data.categories.map((c) => [c.id, c.name])),
    [data.categories]
  );

  const [activeTab, setActiveTab] = useState<NurseryTab>('library');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedLanguage, setSelectedLanguage] = useState('all');
  const [selectedAgeRange, setSelectedAgeRange] = useState('all');
  const [selectedType, setSelectedType] = useState('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  // Persisted student collections
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [customVideos, setCustomVideos] = useState<CustomNurseryVideo[]>([]);
  const [attachedVideos, setAttachedVideos] = useState<Record<string, AttachedVideoRecord>>({});
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);

  // Playlist creation / rename
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [playlistError, setPlaylistError] = useState<string | null>(null);
  const [renamingPlaylistId, setRenamingPlaylistId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  // Add/Edit/Attach Video Modal
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'add' | 'edit' | 'attach'>('add');
  const [editingVideoId, setEditingVideoId] = useState<string | null>(null);
  const [attachingCuratedId, setAttachingCuratedId] = useState<string | null>(null);
  const [formUrl, setFormUrl] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState('all');
  const [formAgeRange, setFormAgeRange] = useState<string>('all');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Add-to-playlist modal
  const [playlistPickerItemId, setPlaylistPickerItemId] = useState<string | null>(null);

  // In-app media player modal
  const [playingMedia, setPlayingMedia] = useState<{
    title: string;
    embedUrl: string;
    canonicalUrl: string;
  } | null>(null);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOffline(state.isConnected === false);
    });
    return () => unsubscribe();
  }, []);

  const loadPersisted = useCallback(async () => {
    if (!user?.id || !access.allowed) return;
    try {
      setError(null);
      const [rawFavs, rawVideos, rawAttached, rawPlaylists] = await Promise.all([
        readIteToolStorage(user.id, user.institute?.code, STORAGE_KEY_FAVORITES),
        readIteToolStorage(user.id, user.institute?.code, STORAGE_KEY_CUSTOM_VIDEOS),
        readIteToolStorage(user.id, user.institute?.code, STORAGE_KEY_ATTACHED_VIDEOS),
        readIteToolStorage(user.id, user.institute?.code, STORAGE_KEY_PLAYLISTS),
      ]);

      if (rawFavs) {
        try {
          const parsed = JSON.parse(rawFavs);
          if (Array.isArray(parsed)) {
            setFavorites(new Set(parsed.filter((id): id is string => typeof id === 'string')));
          }
        } catch {
          // ignore
        }
      }

      const loadedVideos = rawVideos ? deserializeCustomVideos(rawVideos) : [];
      setCustomVideos(loadedVideos);

      const loadedAttached = rawAttached ? deserializeAttachedVideos(rawAttached) : {};
      setAttachedVideos(loadedAttached);

      const validIds = new Set<string>(data.items.map((i) => i.id));
      for (const v of loadedVideos) validIds.add(v.id);

      const loadedPlaylists = rawPlaylists ? deserializePlaylists(rawPlaylists, validIds) : [];
      setPlaylists(loadedPlaylists);
      setActivePlaylistId((prev) =>
        prev && loadedPlaylists.some((p) => p.id === prev)
          ? prev
          : loadedPlaylists[0]?.id ?? null
      );
    } catch {
      setError('Could not load saved nursery videos and playlists.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id, user?.institute?.code, access.allowed, data.items]);

  useEffect(() => {
    void loadPersisted();
  }, [loadPersisted]);

  const filteredCurated = useMemo(
    () =>
      filterItems(
        data.items,
        {
          query: searchQuery,
          categoryId: selectedCategory,
          language: selectedLanguage,
          ageRange: selectedAgeRange,
          type: selectedType,
          onlyFavorites,
          favoriteIds: favorites,
        },
        data.categories
      ),
    [
      data.items,
      data.categories,
      searchQuery,
      selectedCategory,
      selectedLanguage,
      selectedAgeRange,
      selectedType,
      onlyFavorites,
      favorites,
    ]
  );

  const combinedItemMap = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        title: string;
        subtitle: string;
        embedUrl: string | null;
        canonicalUrl: string | null;
        searchQuery?: string;
        isCustom: boolean;
      }
    >();

    for (const item of data.items) {
      const att = attachedVideos[item.id];
      const hasDirect = isValidYoutubeId(item.youtubeId);
      map.set(item.id, {
        id: item.id,
        title: item.title,
        subtitle: `${categoryNameMap.get(item.categoryId) ?? item.categoryId} · Ages ${item.ageRange}`,
        embedUrl: att ? att.embedUrl : hasDirect ? buildEmbedUrl(item.youtubeId) : null,
        canonicalUrl: att
          ? att.canonicalUrl
          : hasDirect
            ? `https://www.youtube.com/watch?v=${item.youtubeId}`
            : null,
        searchQuery: item.searchQuery,
        isCustom: false,
      });
    }

    for (const v of customVideos) {
      map.set(v.id, {
        id: v.id,
        title: v.title,
        subtitle: v.kind === 'playlist' ? 'Saved YouTube Playlist' : 'Saved YouTube Video',
        embedUrl: v.embedUrl,
        canonicalUrl: v.canonicalUrl,
        isCustom: true,
      });
    }

    return map;
  }, [data.items, attachedVideos, customVideos, categoryNameMap]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      selectedCategory !== 'all' ||
      selectedLanguage !== 'all' ||
      selectedAgeRange !== 'all' ||
      selectedType !== 'all' ||
      onlyFavorites
  );

  const resetFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedLanguage('all');
    setSelectedAgeRange('all');
    setSelectedType('all');
    setOnlyFavorites(false);
  }, []);

  const persistPlaylists = useCallback(
    (next: Playlist[]) => {
      setPlaylists(next);
      void writeIteToolStorage(
        user?.id,
        user?.institute?.code,
        STORAGE_KEY_PLAYLISTS,
        serializePlaylists(next)
      );
    },
    [user?.id, user?.institute?.code]
  );

  const toggleFavorite = useCallback(
    (itemId: string) => {
      setFavorites((prev) => {
        const next = new Set(prev);
        if (next.has(itemId)) next.delete(itemId);
        else next.add(itemId);
        void writeIteToolStorage(
          user?.id,
          user?.institute?.code,
          STORAGE_KEY_FAVORITES,
          JSON.stringify(Array.from(next))
        );
        return next;
      });
    },
    [user?.id, user?.institute?.code]
  );

  const openAddVideoModal = useCallback(() => {
    setModalMode('add');
    setEditingVideoId(null);
    setAttachingCuratedId(null);
    setFormUrl('');
    setFormTitle('');
    setFormCategory('all');
    setFormAgeRange('all');
    setFormNotes('');
    setFormError(null);
    setVideoModalOpen(true);
  }, []);

  const openEditVideoModal = useCallback((video: CustomNurseryVideo) => {
    setModalMode('edit');
    setEditingVideoId(video.id);
    setAttachingCuratedId(null);
    setFormUrl(video.youtubeUrl);
    setFormTitle(video.title);
    setFormCategory(video.categoryId || 'all');
    setFormAgeRange(video.ageRange || 'all');
    setFormNotes(video.notes || '');
    setFormError(null);
    setVideoModalOpen(true);
  }, []);

  const openAttachVideoModal = useCallback(
    (curatedId: string, title: string) => {
      const existing = attachedVideos[curatedId];
      setModalMode('attach');
      setEditingVideoId(null);
      setAttachingCuratedId(curatedId);
      setFormUrl(existing?.youtubeUrl || '');
      setFormTitle(title);
      setFormError(null);
      setVideoModalOpen(true);
    },
    [attachedVideos]
  );

  const handleSaveVideoModal = useCallback(() => {
    const parsed = parseYouTubeUrl(formUrl);
    if (!parsed) {
      setFormError('Please enter a valid YouTube video or playlist URL (youtube.com or youtu.be).');
      return;
    }

    const now = new Date().toISOString();

    if (modalMode === 'attach' && attachingCuratedId) {
      const record: AttachedVideoRecord = {
        youtubeUrl: formUrl.trim(),
        kind: parsed.kind,
        videoId: parsed.kind === 'video' ? parsed.videoId : null,
        playlistId: parsed.kind === 'playlist' ? parsed.playlistId : null,
        embedUrl: parsed.embedUrl,
        canonicalUrl: parsed.canonicalUrl,
        updatedAt: now,
      };
      const next = { ...attachedVideos, [attachingCuratedId]: record };
      setAttachedVideos(next);
      void writeIteToolStorage(
        user?.id,
        user?.institute?.code,
        STORAGE_KEY_ATTACHED_VIDEOS,
        serializeAttachedVideos(next)
      );
      setVideoModalOpen(false);
      return;
    }

    const cleanTitle = sanitizeCustomTitle(formTitle);
    if (!cleanTitle) {
      setFormError('Please enter a title for your saved video.');
      return;
    }

    const cleanNotes = sanitizeCustomNotes(formNotes);
    const validAge =
      formAgeRange === '2-3' ||
      formAgeRange === '3-4' ||
      formAgeRange === '4-5' ||
      formAgeRange === '5-6'
        ? (formAgeRange as NurseryAgeRange)
        : undefined;

    if (modalMode === 'edit' && editingVideoId) {
      const next = customVideos.map((v) =>
        v.id === editingVideoId
          ? {
              ...v,
              title: cleanTitle,
              youtubeUrl: formUrl.trim(),
              kind: parsed.kind,
              videoId: parsed.kind === 'video' ? parsed.videoId : null,
              playlistId: parsed.kind === 'playlist' ? parsed.playlistId : null,
              startSeconds: parsed.kind === 'video' ? parsed.startSeconds : undefined,
              embedUrl: parsed.embedUrl,
              canonicalUrl: parsed.canonicalUrl,
              categoryId: formCategory === 'all' ? undefined : formCategory,
              ageRange: validAge,
              notes: cleanNotes || undefined,
              updatedAt: now,
            }
          : v
      );
      setCustomVideos(next);
      void writeIteToolStorage(
        user?.id,
        user?.institute?.code,
        STORAGE_KEY_CUSTOM_VIDEOS,
        serializeCustomVideos(next)
      );
      setVideoModalOpen(false);
      return;
    }

    if (customVideos.length >= MAX_CUSTOM_VIDEOS) {
      setFormError(`You have reached the maximum of ${MAX_CUSTOM_VIDEOS} saved videos.`);
      return;
    }

    const created: CustomNurseryVideo = {
      id: `custom-yt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: cleanTitle,
      youtubeUrl: formUrl.trim(),
      kind: parsed.kind,
      videoId: parsed.kind === 'video' ? parsed.videoId : null,
      playlistId: parsed.kind === 'playlist' ? parsed.playlistId : null,
      startSeconds: parsed.kind === 'video' ? parsed.startSeconds : undefined,
      embedUrl: parsed.embedUrl,
      canonicalUrl: parsed.canonicalUrl,
      categoryId: formCategory === 'all' ? undefined : formCategory,
      ageRange: validAge,
      notes: cleanNotes || undefined,
      createdAt: now,
      updatedAt: now,
    };

    const next = [created, ...customVideos];
    setCustomVideos(next);
    void writeIteToolStorage(
      user?.id,
      user?.institute?.code,
      STORAGE_KEY_CUSTOM_VIDEOS,
      serializeCustomVideos(next)
    );
    setVideoModalOpen(false);
  }, [
    formUrl,
    formTitle,
    formNotes,
    formCategory,
    formAgeRange,
    modalMode,
    attachingCuratedId,
    editingVideoId,
    attachedVideos,
    customVideos,
    user?.id,
    user?.institute?.code,
  ]);

  const handleDetachVideo = useCallback(
    (curatedId: string) => {
      const next = { ...attachedVideos };
      delete next[curatedId];
      setAttachedVideos(next);
      void writeIteToolStorage(
        user?.id,
        user?.institute?.code,
        STORAGE_KEY_ATTACHED_VIDEOS,
        serializeAttachedVideos(next)
      );
    },
    [attachedVideos, user?.id, user?.institute?.code]
  );

  const handleDeleteCustomVideo = useCallback(
    (video: CustomNurseryVideo) => {
      showAlert('Delete Saved Video?', `Remove "${video.title}" from your saved videos?`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            const next = customVideos.filter((v) => v.id !== video.id);
            setCustomVideos(next);
            void writeIteToolStorage(
              user?.id,
              user?.institute?.code,
              STORAGE_KEY_CUSTOM_VIDEOS,
              serializeCustomVideos(next)
            );
            const cleanedPlaylists = playlists.map((p) => ({
              ...p,
              itemIds: p.itemIds.filter((id) => id !== video.id),
            }));
            persistPlaylists(cleanedPlaylists);
          },
        },
      ]);
    },
    [customVideos, playlists, persistPlaylists, user?.id, user?.institute?.code]
  );

  const handleCreatePlaylist = useCallback(() => {
    const res = createPlaylist(newPlaylistName, playlists);
    if (!res.ok) {
      setPlaylistError(res.error);
      return;
    }
    setPlaylistError(null);
    setNewPlaylistName('');
    const next = [...playlists, res.playlist];
    persistPlaylists(next);
    setActivePlaylistId(res.playlist.id);
  }, [newPlaylistName, playlists, persistPlaylists]);

  const handleConfirmRename = useCallback(() => {
    if (!renamingPlaylistId) return;
    const next = renamePlaylist(renamingPlaylistId, renameText, playlists);
    persistPlaylists(next);
    setRenamingPlaylistId(null);
    setRenameText('');
  }, [renamingPlaylistId, renameText, playlists, persistPlaylists]);

  const handleDeletePlaylist = useCallback(
    (pl: Playlist) => {
      showAlert('Delete Playlist?', `Delete "${pl.name}"?`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            const next = deletePlaylist(pl.id, playlists);
            persistPlaylists(next);
            if (activePlaylistId === pl.id) {
              setActivePlaylistId(next[0]?.id ?? null);
            }
          },
        },
      ]);
    },
    [playlists, persistPlaylists, activePlaylistId]
  );

  const openExternal = useCallback(
    async (url: string) => {
      if (isOffline) {
        showAlert('Offline', 'Connect to the internet to open YouTube.');
        return;
      }
      try {
        await Linking.openURL(url);
      } catch {
        showAlert('Unable to Open Link', url);
      }
    },
    [isOffline]
  );

  const openPlayer = useCallback(
    (title: string, embedUrl: string, canonicalUrl: string) => {
      if (isOffline) {
        showAlert('Offline', 'YouTube playback requires an internet connection.');
        return;
      }
      setPlayingMedia({ title, embedUrl, canonicalUrl });
    },
    [isOffline]
  );

  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === activePlaylistId) ?? playlists[0] ?? null,
    [playlists, activePlaylistId]
  );

  const backAction = useMemo(
    () =>
      resolveNurseryLibraryBack({
        hasPlayingMedia: Boolean(playingMedia),
        hasPlaylistPicker: Boolean(playlistPickerItemId),
        hasVideoModal: videoModalOpen,
        isRenamingPlaylist: Boolean(renamingPlaylistId),
        activeTab,
      }),
    [playingMedia, playlistPickerItemId, videoModalOpen, renamingPlaylistId, activeTab]
  );

  const headerMeta = useMemo(() => getNurseryLibraryHeaderMeta(activeTab), [activeTab]);

  const handleStepBack = useCallback(() => {
    switch (backAction.type) {
      case 'close-player':
        setPlayingMedia(null);
        break;
      case 'close-playlist-picker':
        setPlaylistPickerItemId(null);
        break;
      case 'close-video-modal':
        setVideoModalOpen(false);
        break;
      case 'cancel-rename':
        setRenamingPlaylistId(null);
        setRenameText('');
        break;
      case 'to-library':
        setActiveTab('library');
        break;
      default:
        break;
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
        subtitle="BECEd · Curated Rhymes, Songs & Classroom Media"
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
                void loadPersisted();
              }}
              tintColor={accent}
            />
          }
        >
          <View style={styles.sectionGap}>
            {isOffline && (
              <View
                style={[styles.noticeBanner, { backgroundColor: tint, borderColor: `${accent}35` }]}
              >
                <WifiOff size={16} color={accent} />
                <Text style={[iteType.footnote, { color: theme.colors.text, flex: 1 }]}>
                  Offline mode: browse curated songs, activities, and playlists locally. Streaming YouTube requires internet.
                </Text>
              </View>
            )}

            {error && (
              <ErrorBanner
                message={error}
                onRetry={() => {
                  setLoading(true);
                  void loadPersisted();
                }}
              />
            )}

            {/* Hero Card */}
            <Card
              style={[
                styles.card,
                { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={[styles.pill, { backgroundColor: tint }]}>
                  <GraduationCap size={14} color={accent} />
                  <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
                    BECEd · Early Childhood Education
                  </Text>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Plan a lesson in Lesson Plan Builder"
                  onPress={() => router.push('/student/lesson-plans' as never)}
                  style={[styles.smallBtn, { backgroundColor: accent }]}
                >
                  <Sparkles size={14} color="#FFFFFF" />
                  <Text style={[iteType.caption, { color: '#FFFFFF', fontWeight: '700' }]}>
                    Plan Lesson
                  </Text>
                </Pressable>
              </View>

              <Text style={[iteType.title, { color: theme.colors.text, marginTop: 10 }]}>
                Nursery Song & Media Library
              </Text>
              <Text style={[iteType.subhead, { color: theme.colors.textSecondary, marginTop: 4 }]}>
                Curated Filipino & English songs, action rhymes, classroom activities, custom YouTube links, and lesson playlists.
              </Text>
            </Card>

            <SegmentedControl<NurseryTab>
              accessibilityLabel="Nursery library sections"
              value={activeTab}
              onChange={setActiveTab}
              options={[
                { value: 'library', label: `Library (${data.items.length})` },
                { value: 'videos', label: `My Videos (${customVideos.length})` },
                { value: 'playlists', label: `Playlists (${playlists.length})` },
              ]}
            />

            {loading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator size="large" color={accent} />
                <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 10 }]}>
                  Loading library...
                </Text>
              </View>
            ) : activeTab === 'library' ? (
              /* ── TAB 1: CURATED LIBRARY ── */
              <View style={styles.sectionGap}>
                <Card
                  style={[
                    styles.card,
                    { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <Text style={[iteType.headline, { color: theme.colors.text }]}>
                      Filter Songs & Activities
                    </Text>
                    {hasActiveFilters && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Reset library filters"
                        onPress={resetFilters}
                        style={styles.inlineBtn}
                      >
                        <X size={14} color={accent} />
                        <Text style={[iteType.footnote, { color: accent, fontWeight: '700' }]}>
                          Reset
                        </Text>
                      </Pressable>
                    )}
                  </View>

                  <View style={[styles.searchWrap, { marginTop: 10 }]}>
                    <Search size={16} color={theme.colors.textSecondary} />
                    <TextInput
                      accessibilityLabel="Search nursery songs and learning focus"
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                      placeholder="Search title, category, or learning focus..."
                      placeholderTextColor={theme.colors.textMuted}
                      style={[styles.searchInput, { color: theme.colors.text }]}
                    />
                    {searchQuery.length > 0 && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Clear search"
                        onPress={() => setSearchQuery('')}
                        style={styles.clearBtn}
                      >
                        <X size={16} color={theme.colors.textSecondary} />
                      </Pressable>
                    )}
                  </View>

                  {/* Favorites toggle */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Show favorites only"
                    accessibilityState={{ selected: onlyFavorites }}
                    onPress={() => setOnlyFavorites((prev) => !prev)}
                    style={[
                      styles.favFilterBtn,
                      {
                        backgroundColor: onlyFavorites ? accent : theme.colors.surfaceAlt,
                        borderColor: onlyFavorites ? accent : theme.colors.border,
                        marginTop: 10,
                      },
                    ]}
                  >
                    <Heart
                      size={15}
                      color={onlyFavorites ? '#FFFFFF' : accent}
                      fill={onlyFavorites ? '#FFFFFF' : 'transparent'}
                    />
                    <Text
                      style={[
                        iteType.footnote,
                        { color: onlyFavorites ? '#FFFFFF' : theme.colors.text, fontWeight: '700' },
                      ]}
                    >
                      Favorites Only ({favorites.size})
                    </Text>
                  </Pressable>

                  {/* Category Chips */}
                  <Text style={[iteType.caption, { color: theme.colors.textSecondary, fontWeight: '700', marginTop: 12 }]}>
                    Category
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="All Categories"
                      onPress={() => setSelectedCategory('all')}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selectedCategory === 'all' ? accent : theme.colors.surfaceAlt,
                          borderColor: selectedCategory === 'all' ? accent : theme.colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          iteType.footnote,
                          { color: selectedCategory === 'all' ? '#FFFFFF' : theme.colors.text, fontWeight: '600' },
                        ]}
                      >
                        All
                      </Text>
                    </Pressable>
                    {data.categories.map((cat) => {
                      const active = selectedCategory === cat.id;
                      return (
                        <Pressable
                          key={cat.id}
                          accessibilityRole="button"
                          accessibilityLabel={`Category ${cat.name}`}
                          onPress={() => setSelectedCategory(active ? 'all' : cat.id)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? accent : theme.colors.surfaceAlt,
                              borderColor: active ? accent : theme.colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              iteType.footnote,
                              { color: active ? '#FFFFFF' : theme.colors.text, fontWeight: '600' },
                            ]}
                          >
                            {cat.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  {/* Language & Age Range */}
                  <Text style={[iteType.caption, { color: theme.colors.textSecondary, fontWeight: '700', marginTop: 8 }]}>
                    Language & Age Group
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                    {LANGUAGES.map((lang) => {
                      const active = selectedLanguage === lang;
                      return (
                        <Pressable
                          key={`lang-${lang}`}
                          accessibilityRole="button"
                          accessibilityLabel={lang === 'all' ? 'All Languages' : lang}
                          onPress={() => setSelectedLanguage(lang)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? accent : theme.colors.surfaceAlt,
                              borderColor: active ? accent : theme.colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              iteType.footnote,
                              { color: active ? '#FFFFFF' : theme.colors.text, fontWeight: '600' },
                            ]}
                          >
                            {lang === 'all' ? 'All Languages' : lang}
                          </Text>
                        </Pressable>
                      );
                    })}
                    {AGE_RANGES.filter((a) => a !== 'all').map((age) => {
                      const active = selectedAgeRange === age;
                      return (
                        <Pressable
                          key={`age-${age}`}
                          accessibilityRole="button"
                          accessibilityLabel={`Ages ${age}`}
                          onPress={() => setSelectedAgeRange(active ? 'all' : age)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? accent : theme.colors.surfaceAlt,
                              borderColor: active ? accent : theme.colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              iteType.footnote,
                              { color: active ? '#FFFFFF' : theme.colors.text, fontWeight: '600' },
                            ]}
                          >
                            Ages {age}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  {/* Type Chips */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                    {ITEM_TYPES.map((t) => {
                      const active = selectedType === t.id;
                      return (
                        <Pressable
                          key={t.id}
                          accessibilityRole="button"
                          accessibilityLabel={`Type ${t.label}`}
                          onPress={() => setSelectedType(t.id)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? accent : theme.colors.surfaceAlt,
                              borderColor: active ? accent : theme.colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              iteType.footnote,
                              { color: active ? '#FFFFFF' : theme.colors.text, fontWeight: '600' },
                            ]}
                          >
                            {t.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </Card>

                {filteredCurated.length === 0 ? (
                  <EmptyState
                    icon={Music}
                    title="No Nursery Items Found"
                    message="Try adjusting or clearing your search and filters."
                  />
                ) : (
                  filteredCurated.map((item) => {
                    const isFav = favorites.has(item.id);
                    const attached = attachedVideos[item.id];
                    const hasDirectYt = isValidYoutubeId(item.youtubeId);
                    const embedUrl = attached
                      ? attached.embedUrl
                      : hasDirectYt
                        ? buildEmbedUrl(item.youtubeId)
                        : null;
                    const canonicalUrl = attached
                      ? attached.canonicalUrl
                      : hasDirectYt
                        ? `https://www.youtube.com/watch?v=${item.youtubeId}`
                        : null;

                    return (
                      <Card
                        key={item.id}
                        style={[
                          styles.card,
                          { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                        ]}
                      >
                        <View style={styles.rowBetween}>
                          <View style={[styles.pill, { backgroundColor: tint }]}>
                            <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
                              {categoryNameMap.get(item.categoryId) ?? item.categoryId}
                            </Text>
                          </View>

                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={isFav ? `Remove ${item.title} from favorites` : `Add ${item.title} to favorites`}
                            onPress={() => toggleFavorite(item.id)}
                            style={styles.iconBtn}
                          >
                            <Heart
                              size={20}
                              color={isFav ? sem.danger : theme.colors.textMuted}
                              fill={isFav ? sem.danger : 'transparent'}
                            />
                          </Pressable>
                        </View>

                        <Text style={[iteType.headline, { color: theme.colors.text, marginTop: 6 }]}>
                          {item.title}
                        </Text>
                        <Text style={[iteType.caption, { color: theme.colors.textSecondary, marginTop: 2 }]}>
                          {item.language} · Ages {item.ageRange}
                          {item.durationHint ? ` · ${item.durationHint}` : ''} · {item.type}
                        </Text>

                        {/* Learning Focus Chips */}
                        <View style={styles.focusWrap}>
                          {item.learningFocus.map((focus, i) => (
                            <View
                              key={i}
                              style={[styles.focusChip, { backgroundColor: theme.colors.surfaceAlt }]}
                            >
                              <Text style={[iteType.caption, { color: theme.colors.textSecondary }]}>
                                {focus}
                              </Text>
                            </View>
                          ))}
                        </View>

                        {/* Classroom Activity */}
                        <View style={[styles.activityBox, { backgroundColor: tint, marginTop: 10 }]}>
                          <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
                            Suggested Classroom Activity
                          </Text>
                          <Text style={[iteType.footnote, { color: theme.colors.text, marginTop: 3 }]}>
                            {item.suggestedActivity}
                          </Text>
                        </View>

                        {/* Action Buttons */}
                        <View style={styles.actionsWrap}>
                          {embedUrl && canonicalUrl ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Play ${item.title} in app`}
                              onPress={() => openPlayer(item.title, embedUrl, canonicalUrl)}
                              style={[styles.actionBtn, { backgroundColor: accent, borderColor: accent }]}
                            >
                              <Play size={15} color="#FFFFFF" />
                              <Text style={[iteType.footnote, { color: '#FFFFFF', fontWeight: '700' }]}>
                                Play Video
                              </Text>
                            </Pressable>
                          ) : (
                            <Pressable
                              accessibilityRole="link"
                              accessibilityLabel={`Search YouTube for ${item.title}`}
                              onPress={() => void openExternal(buildSearchUrl(item.searchQuery))}
                              style={[styles.actionBtn, { backgroundColor: tint, borderColor: `${accent}35` }]}
                            >
                              <ExternalLink size={15} color={accent} />
                              <Text style={[iteType.footnote, { color: accent, fontWeight: '700' }]}>
                                Search YouTube
                              </Text>
                            </Pressable>
                          )}

                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={attached ? `Change attached video for ${item.title}` : `Attach YouTube link to ${item.title}`}
                            onPress={() => openAttachVideoModal(item.id, item.title)}
                            style={[
                              styles.actionBtn,
                              { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border },
                            ]}
                          >
                            <Link2 size={15} color={theme.colors.text} />
                            <Text style={[iteType.footnote, { color: theme.colors.text, fontWeight: '600' }]}>
                              {attached ? 'Edit Link' : 'Attach Link'}
                            </Text>
                          </Pressable>

                          {attached && (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Detach video from ${item.title}`}
                              onPress={() => handleDetachVideo(item.id)}
                              style={[
                                styles.actionBtn,
                                { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border },
                              ]}
                            >
                              <Unlink size={15} color={sem.danger} />
                              <Text style={[iteType.footnote, { color: sem.danger, fontWeight: '600' }]}>
                                Detach
                              </Text>
                            </Pressable>
                          )}

                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Add ${item.title} to playlist`}
                            onPress={() => setPlaylistPickerItemId(item.id)}
                            style={[
                              styles.actionBtn,
                              { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border },
                            ]}
                          >
                            <ListPlus size={15} color={accent} />
                            <Text style={[iteType.footnote, { color: accent, fontWeight: '600' }]}>
                              Playlist
                            </Text>
                          </Pressable>
                        </View>
                      </Card>
                    );
                  })
                )}
              </View>
            ) : activeTab === 'videos' ? (
              /* ── TAB 2: MY SAVED VIDEOS ── */
              <View style={styles.sectionGap}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add custom YouTube video or playlist"
                  onPress={openAddVideoModal}
                  style={[styles.primaryBtn, { backgroundColor: accent }]}
                >
                  <Plus size={18} color="#FFFFFF" />
                  <Text style={[iteType.headline, { color: '#FFFFFF' }]}>
                    Add YouTube Video or Playlist
                  </Text>
                </Pressable>

                {customVideos.length === 0 ? (
                  <EmptyState
                    icon={Film}
                    title="No Saved Videos Yet"
                    message="Paste any YouTube video or playlist link to build your personal early childhood media bank."
                  />
                ) : (
                  customVideos.map((v) => (
                    <Card
                      key={v.id}
                      style={[
                        styles.card,
                        { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                      ]}
                    >
                      <View style={styles.rowBetween}>
                        <View style={[styles.pill, { backgroundColor: tint }]}>
                          <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>
                            {v.kind === 'playlist' ? 'YouTube Playlist' : 'YouTube Video'}
                          </Text>
                        </View>
                        {v.ageRange && (
                          <Text style={[iteType.caption, { color: theme.colors.textSecondary }]}>
                            Ages {v.ageRange}
                          </Text>
                        )}
                      </View>

                      <Text style={[iteType.headline, { color: theme.colors.text, marginTop: 8 }]}>
                        {v.title}
                      </Text>
                      {v.notes ? (
                        <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 4 }]}>
                          {v.notes}
                        </Text>
                      ) : null}

                      <View style={styles.actionsWrap}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Play ${v.title}`}
                          onPress={() => openPlayer(v.title, v.embedUrl, v.canonicalUrl)}
                          style={[styles.actionBtn, { backgroundColor: accent, borderColor: accent }]}
                        >
                          <Play size={15} color="#FFFFFF" />
                          <Text style={[iteType.footnote, { color: '#FFFFFF', fontWeight: '700' }]}>
                            Play
                          </Text>
                        </Pressable>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Add ${v.title} to playlist`}
                          onPress={() => setPlaylistPickerItemId(v.id)}
                          style={[
                            styles.actionBtn,
                            { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border },
                          ]}
                        >
                          <ListPlus size={15} color={accent} />
                          <Text style={[iteType.footnote, { color: accent, fontWeight: '600' }]}>
                            Playlist
                          </Text>
                        </Pressable>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Edit ${v.title}`}
                          onPress={() => openEditVideoModal(v)}
                          style={[
                            styles.actionBtn,
                            { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border },
                          ]}
                        >
                          <Edit2 size={15} color={theme.colors.text} />
                          <Text style={[iteType.footnote, { color: theme.colors.text, fontWeight: '600' }]}>
                            Edit
                          </Text>
                        </Pressable>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Delete ${v.title}`}
                          onPress={() => handleDeleteCustomVideo(v)}
                          style={[
                            styles.actionBtn,
                            { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border },
                          ]}
                        >
                          <Trash2 size={15} color={sem.danger} />
                          <Text style={[iteType.footnote, { color: sem.danger, fontWeight: '600' }]}>
                            Delete
                          </Text>
                        </Pressable>
                      </View>
                    </Card>
                  ))
                )}
              </View>
            ) : (
              /* ── TAB 3: PLAYLISTS ── */
              <View style={styles.sectionGap}>
                <Card
                  style={[
                    styles.card,
                    { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                  ]}
                >
                  <Text style={[iteType.headline, { color: theme.colors.text }]}>
                    Create Classroom Playlist ({playlists.length}/{MAX_PLAYLISTS})
                  </Text>
                  <View style={[styles.createRow, { marginTop: 10 }]}>
                    <TextInput
                      accessibilityLabel="New playlist name"
                      value={newPlaylistName}
                      onChangeText={setNewPlaylistName}
                      placeholder="e.g. Morning Circle Time"
                      placeholderTextColor={theme.colors.textMuted}
                      style={[
                        styles.input,
                        {
                          flex: 1,
                          color: theme.colors.text,
                          backgroundColor: theme.colors.surfaceAlt,
                          borderColor: theme.colors.border,
                        },
                      ]}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Create playlist"
                      onPress={handleCreatePlaylist}
                      style={[styles.actionBtn, { backgroundColor: accent, borderColor: accent }]}
                    >
                      <Plus size={16} color="#FFFFFF" />
                      <Text style={[iteType.footnote, { color: '#FFFFFF', fontWeight: '700' }]}>
                        Create
                      </Text>
                    </Pressable>
                  </View>
                  {playlistError && (
                    <Text style={[iteType.caption, { color: sem.danger, marginTop: 6 }]}>
                      {playlistError}
                    </Text>
                  )}
                </Card>

                {playlists.length === 0 ? (
                  <EmptyState
                    icon={ListPlus}
                    title="No Playlists Yet"
                    message="Create a playlist above, then tap Playlist on any song or saved video to organize your classroom queue."
                  />
                ) : (
                  <>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                      {playlists.map((pl) => {
                        const selected = pl.id === activePlaylist?.id;
                        return (
                          <Pressable
                            key={pl.id}
                            accessibilityRole="button"
                            accessibilityLabel={`Open playlist ${pl.name}`}
                            onPress={() => setActivePlaylistId(pl.id)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: selected ? accent : theme.colors.surfaceAlt,
                                borderColor: selected ? accent : theme.colors.border,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                iteType.footnote,
                                { color: selected ? '#FFFFFF' : theme.colors.text, fontWeight: '700' },
                              ]}
                            >
                              {pl.name} ({pl.itemIds.length})
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>

                    {activePlaylist && (
                      <Card
                        style={[
                          styles.card,
                          { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                        ]}
                      >
                        {renamingPlaylistId === activePlaylist.id ? (
                          <View style={styles.createRow}>
                            <TextInput
                              accessibilityLabel="Rename playlist"
                              value={renameText}
                              onChangeText={setRenameText}
                              style={[
                                styles.input,
                                {
                                  flex: 1,
                                  color: theme.colors.text,
                                  backgroundColor: theme.colors.surfaceAlt,
                                  borderColor: accent,
                                },
                              ]}
                            />
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Save playlist name"
                              onPress={handleConfirmRename}
                              style={[styles.actionBtn, { backgroundColor: accent, borderColor: accent }]}
                            >
                              <Text style={[iteType.footnote, { color: '#FFFFFF', fontWeight: '700' }]}>
                                Save
                              </Text>
                            </Pressable>
                          </View>
                        ) : (
                          <View style={styles.rowBetween}>
                            <Text style={[iteType.headline, { color: theme.colors.text, flex: 1 }]}>
                              {activePlaylist.name}
                            </Text>
                            <View style={{ flexDirection: 'row', gap: 6 }}>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Rename ${activePlaylist.name}`}
                                onPress={() => {
                                  setRenamingPlaylistId(activePlaylist.id);
                                  setRenameText(activePlaylist.name);
                                }}
                                style={styles.iconBtn}
                              >
                                <Edit2 size={18} color={accent} />
                              </Pressable>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Delete ${activePlaylist.name}`}
                                onPress={() => handleDeletePlaylist(activePlaylist)}
                                style={styles.iconBtn}
                              >
                                <Trash2 size={18} color={sem.danger} />
                              </Pressable>
                            </View>
                          </View>
                        )}

                        {activePlaylist.itemIds.length === 0 ? (
                          <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 12 }]}>
                            This playlist is empty. Add songs from the Library or My Videos tab.
                          </Text>
                        ) : (
                          <View style={{ marginTop: 12, gap: 10 }}>
                            {activePlaylist.itemIds.map((itemId, idx) => {
                              const resolved = combinedItemMap.get(itemId);
                              if (!resolved) return null;
                              return (
                                <View
                                  key={itemId}
                                  style={[
                                    styles.playlistRow,
                                    {
                                      backgroundColor: theme.colors.surfaceAlt,
                                      borderColor: theme.colors.border,
                                    },
                                  ]}
                                >
                                  <View style={{ flex: 1 }}>
                                    <Text style={[iteType.subhead, { color: theme.colors.text, fontWeight: '700' }]}>
                                      {idx + 1}. {resolved.title}
                                    </Text>
                                    <Text style={[iteType.caption, { color: theme.colors.textSecondary }]}>
                                      {resolved.subtitle}
                                    </Text>
                                  </View>

                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                    {resolved.embedUrl && resolved.canonicalUrl ? (
                                      <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel={`Play ${resolved.title}`}
                                        onPress={() =>
                                          openPlayer(
                                            resolved.title,
                                            resolved.embedUrl!,
                                            resolved.canonicalUrl!
                                          )
                                        }
                                        style={styles.iconBtn}
                                      >
                                        <Play size={18} color={accent} />
                                      </Pressable>
                                    ) : resolved.searchQuery ? (
                                      <Pressable
                                        accessibilityRole="link"
                                        accessibilityLabel={`Search YouTube for ${resolved.title}`}
                                        onPress={() =>
                                          void openExternal(buildSearchUrl(resolved.searchQuery))
                                        }
                                        style={styles.iconBtn}
                                      >
                                        <ExternalLink size={18} color={accent} />
                                      </Pressable>
                                    ) : null}

                                    <Pressable
                                      accessibilityRole="button"
                                      accessibilityLabel={`Move ${resolved.title} up`}
                                      disabled={idx === 0}
                                      onPress={() =>
                                        persistPlaylists(
                                          moveInPlaylist(activePlaylist.id, itemId, 'up', playlists)
                                        )
                                      }
                                      style={[styles.iconBtn, { opacity: idx === 0 ? 0.35 : 1 }]}
                                    >
                                      <ArrowUp size={18} color={theme.colors.text} />
                                    </Pressable>

                                    <Pressable
                                      accessibilityRole="button"
                                      accessibilityLabel={`Move ${resolved.title} down`}
                                      disabled={idx === activePlaylist.itemIds.length - 1}
                                      onPress={() =>
                                        persistPlaylists(
                                          moveInPlaylist(activePlaylist.id, itemId, 'down', playlists)
                                        )
                                      }
                                      style={[
                                        styles.iconBtn,
                                        { opacity: idx === activePlaylist.itemIds.length - 1 ? 0.35 : 1 },
                                      ]}
                                    >
                                      <ArrowDown size={18} color={theme.colors.text} />
                                    </Pressable>

                                    <Pressable
                                      accessibilityRole="button"
                                      accessibilityLabel={`Remove ${resolved.title} from playlist`}
                                      onPress={() =>
                                        persistPlaylists(
                                          removeFromPlaylist(activePlaylist.id, itemId, playlists)
                                        )
                                      }
                                      style={styles.iconBtn}
                                    >
                                      <Trash2 size={17} color={sem.danger} />
                                    </Pressable>
                                  </View>
                                </View>
                              );
                            })}
                          </View>
                        )}
                      </Card>
                    )}
                  </>
                )}
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Add / Edit / Attach Video Modal */}
      <Modal
        visible={videoModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setVideoModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[iteType.headline, { color: theme.colors.text }]}>
                {modalMode === 'attach'
                  ? `Attach YouTube Link`
                  : modalMode === 'edit'
                    ? 'Edit Saved Video'
                    : 'Add YouTube Video'}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close video modal"
                onPress={() => setVideoModalOpen(false)}
                style={styles.iconBtn}
              >
                <X size={20} color={theme.colors.text} />
              </Pressable>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" style={{ marginTop: 10 }}>
              <Text style={[iteType.footnote, { color: theme.colors.text, fontWeight: '600', marginBottom: 6 }]}>
                YouTube Video or Playlist URL *
              </Text>
              <TextInput
                accessibilityLabel="YouTube URL"
                value={formUrl}
                onChangeText={setFormUrl}
                placeholder="https://www.youtube.com/watch?v=..."
                placeholderTextColor={theme.colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={[
                  styles.input,
                  {
                    color: theme.colors.text,
                    backgroundColor: theme.colors.surfaceAlt,
                    borderColor: theme.colors.border,
                  },
                ]}
              />

              {modalMode !== 'attach' && (
                <>
                  <Text style={[iteType.footnote, { color: theme.colors.text, fontWeight: '600', marginTop: 12, marginBottom: 6 }]}>
                    Title *
                  </Text>
                  <TextInput
                    accessibilityLabel="Video title"
                    value={formTitle}
                    onChangeText={setFormTitle}
                    placeholder="e.g. Tatlong Bibe Action Song"
                    placeholderTextColor={theme.colors.textMuted}
                    style={[
                      styles.input,
                      {
                        color: theme.colors.text,
                        backgroundColor: theme.colors.surfaceAlt,
                        borderColor: theme.colors.border,
                      },
                    ]}
                  />

                  <Text style={[iteType.footnote, { color: theme.colors.text, fontWeight: '600', marginTop: 12, marginBottom: 6 }]}>
                    Teaching Notes (optional)
                  </Text>
                  <TextInput
                    accessibilityLabel="Teaching notes"
                    value={formNotes}
                    onChangeText={setFormNotes}
                    placeholder="Movement cues or lesson ideas..."
                    placeholderTextColor={theme.colors.textMuted}
                    multiline
                    textAlignVertical="top"
                    style={[
                      styles.input,
                      {
                        minHeight: 76,
                        color: theme.colors.text,
                        backgroundColor: theme.colors.surfaceAlt,
                        borderColor: theme.colors.border,
                      },
                    ]}
                  />
                </>
              )}

              {formError && (
                <Text style={[iteType.caption, { color: sem.danger, marginTop: 8 }]}>
                  {formError}
                </Text>
              )}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save YouTube video"
                onPress={handleSaveVideoModal}
                style={[styles.primaryBtn, { backgroundColor: accent, marginTop: 16 }]}
              >
                <Text style={[iteType.headline, { color: '#FFFFFF' }]}>Save</Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Playlist Picker Modal */}
      <Modal
        visible={Boolean(playlistPickerItemId)}
        animationType="fade"
        transparent
        onRequestClose={() => setPlaylistPickerItemId(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[iteType.headline, { color: theme.colors.text }]}>
                Add to Playlist
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close playlist picker"
                onPress={() => setPlaylistPickerItemId(null)}
                style={styles.iconBtn}
              >
                <X size={20} color={theme.colors.text} />
              </Pressable>
            </View>

            {playlists.length === 0 ? (
              <Text style={[iteType.footnote, { color: theme.colors.textSecondary, marginTop: 12 }]}>
                Create a playlist in the Playlists tab first.
              </Text>
            ) : (
              <View style={{ marginTop: 12, gap: 8 }}>
                {playlists.map((pl) => {
                  const alreadyIn = playlistPickerItemId
                    ? pl.itemIds.includes(playlistPickerItemId)
                    : false;
                  return (
                    <Pressable
                      key={pl.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${alreadyIn ? 'Already in' : 'Add to'} ${pl.name}`}
                      onPress={() => {
                        if (!playlistPickerItemId) return;
                        persistPlaylists(addToPlaylist(pl.id, playlistPickerItemId, playlists));
                        setPlaylistPickerItemId(null);
                      }}
                      style={[
                        styles.playlistPickRow,
                        { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border },
                      ]}
                    >
                      <Text style={[iteType.subhead, { color: theme.colors.text, fontWeight: '600', flex: 1 }]}>
                        {pl.name} ({pl.itemIds.length})
                      </Text>
                      <Text style={[iteType.caption, { color: alreadyIn ? sem.success : accent, fontWeight: '700' }]}>
                        {alreadyIn ? 'Added' : 'Add'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* In-App YouTube Player Modal */}
      <Modal
        visible={Boolean(playingMedia)}
        animationType="slide"
        transparent
        onRequestClose={() => setPlayingMedia(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text numberOfLines={1} style={[iteType.headline, { color: theme.colors.text, flex: 1 }]}>
                {playingMedia?.title}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close video player"
                onPress={() => setPlayingMedia(null)}
                style={styles.iconBtn}
              >
                <X size={20} color={theme.colors.text} />
              </Pressable>
            </View>

            {playingMedia && (
              <>
                <View style={styles.playerWrap}>
                  <WebView
                    source={{ uri: playingMedia.embedUrl }}
                    allowsFullscreenVideo
                    allowsInlineMediaPlayback
                    javaScriptEnabled
                    style={{ flex: 1, backgroundColor: '#000000' }}
                  />
                </View>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel="Open video in YouTube app"
                  onPress={() => void openExternal(playingMedia.canonicalUrl)}
                  style={[styles.actionBtn, { backgroundColor: tint, borderColor: `${accent}35`, marginTop: 12 }]}
                >
                  <ExternalLink size={15} color={accent} />
                  <Text style={[iteType.footnote, { color: accent, fontWeight: '700' }]}>
                    Open in YouTube
                  </Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      </Modal>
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
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  smallBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inlineBtn: {
    minHeight: 44,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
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
  clearBtn: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  favFilterBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
  },
  chipRow: {
    gap: 8,
    paddingVertical: 8,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  focusChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  activityBox: {
    padding: 12,
    borderRadius: 12,
  },
  actionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  actionBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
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
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
  playlistRow: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  playlistPickRow: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    maxHeight: '85%',
  },
  playerWrap: {
    marginTop: 12,
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
});
