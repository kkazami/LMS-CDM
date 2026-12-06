import { useIcsStyles } from '../../../../src/hooks/useIcsStyles';
import { Text } from '../../../../src/components/ui/Text';
import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  RefreshControl,
  TouchableOpacity,
  Alert,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  CheckSquare,
  Square,
  Plus,
  Trash2,
  Clock,
  Calendar,
  Pencil,
  MoreHorizontal,
} from 'lucide-react-native';
import { useMobilePresentation } from '../../../../src/components/presentation/MobilePresentation';
import { isIcsUser } from '../../../../src/lib/ite-eligibility';
import { SegmentedControl } from '../../../../src/components/ui/SegmentedControl';
import { ActionMenu } from '../../../../src/components/ui/ActionMenu';
import { EmptyState } from '../../../../src/components/common/EmptyState';
import { icsInk } from '../../../../src/lib/ics-design';
import { schoolShortDate } from '../../../../src/lib/ics-calendar';
import * as Burnt from 'burnt';
import { useAuthStore } from '../../../../src/stores/auth-store';
import { useTheme } from '../../../../src/hooks/useTheme';
import { useResponsive } from '../../../../src/hooks/useResponsive';
import { Badge } from '../../../../src/components/common/Badge';
import { Card } from '../../../../src/components/common/Card';
import { Button } from '../../../../src/components/common/Button';
import { Input } from '../../../../src/components/common/Input';
import {
  Screen,
  AppHeader,
  HeaderIconButton,
  FormModal,
  ErrorBanner,
  SkeletonBlock,
} from '../../../../src/components/ui';
import { IcsCalendar } from '../../../../src/components/institute/IcsCalendar';
import { isIteUser } from '../../../../src/lib/ite-eligibility';
import { getOnPrimaryColor } from '../../../../src/lib/design-system';
import { TOUCH_TARGET } from '../../../../src/lib/typography';
import { radius, spacing } from '../../../../src/lib/theme';
import { getCachedData, setCachedData } from '../../../../src/lib/offline-storage';
import type { TaskItem, MobileDashboard } from '@lms/types';

export default function StudentTasksScreen() {
  const styles = useIcsStyles(incumbentStyles, icsStyles);
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const isIte = isIteUser(user);
  const { isIcsV2 } = useMobilePresentation();
  const calm = isIcsV2 && !isIte && isIcsUser(user);
  const api = useAuthStore((s) => s.api);
  const theme = useTheme();
  const { s, font, maxFontSizeMultiplier } = useResponsive();

  const [iteSection, setIteSection] = useState<'TASKS' | 'CALENDAR'>('TASKS');
  const [calendarData, setCalendarData] = useState<MobileDashboard['calendar']>({
    events: [],
    schedules: [],
  });
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [filter, setFilter] = useState<'PENDING' | 'COMPLETED'>('PENDING');
  // Read the latest list inside async loads; a captured `tasks` would always be the first render's [].
  const tasksRef = useRef<TaskItem[]>([]);
  tasksRef.current = tasks;

  // Create Task Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');
  const [dueDate, setDueDate] = useState('');
  const [savingTask, setSavingTask] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [formError, setFormError] = useState('');

  const openTask = (task?: TaskItem) => {
    setEditingTask(task || null);
    setTitle(task?.title || '');
    setDescription(task?.description || '');
    setPriority((task?.priority.toUpperCase() as 'LOW' | 'MEDIUM' | 'HIGH') || 'MEDIUM');
    setDueDate(task?.dueDate?.slice(0, 10) || '');
    setFormError('');
    setShowCreateModal(true);
  };

  const loadTasks = async () => {
    try {
      setErrorMessage(null);
      const cached = tasksRef.current.length ? null : await getCachedData<TaskItem[]>('student_workspace_tasks');
      if (cached && cached.length > 0) {
        tasksRef.current = cached;
        setTasks(cached);
        setLoading(false);
      }

      const instituteCode = user?.institute?.code || 'ics';
      const [response, agendaRes] = await Promise.all([
        api.workspace.getTasks(instituteCode),
        isIte ? api.workspace.getAgenda().catch(() => null) : Promise.resolve(null),
      ]);
      if (response?.tasks) {
        setTasks(response.tasks);
        await setCachedData('student_workspace_tasks', response.tasks);
      }
      if (agendaRes) {
        setCalendarData({
          events: agendaRes.events || [],
          schedules: agendaRes.schedules || [],
        });
      }
    } catch (err: any) {
      setErrorMessage(tasksRef.current.length
        ? 'Showing your saved tasks. They could not be refreshed; check your connection and retry.'
        : err?.message || 'Could not load tasks. Please check your connection.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadTasks();
  };

  const handleToggleTask = async (task: TaskItem) => {
    const nextCompleted = !task.completed;
    // Optimistic update
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, completed: nextCompleted } : t))
    );

    try {
      await api.workspace.updateTask(task.id, { completed: nextCompleted });
      if (nextCompleted) {
        try {
          Burnt.toast({
            title: 'Task Completed!',
            preset: 'done',
          });
        } catch {
          // Fallback
        }
      }
    } catch {
      setErrorMessage('Your task could not be updated. Please try again.');
      // Revert on error
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, completed: task.completed } : t))
      );
    }
  };

  const handleDeleteTask = (taskId: string) => {
    Alert.alert('Delete Task', 'Are you sure you want to remove this task?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setTasks((prev) => prev.filter((t) => t.id !== taskId));
          try {
            await api.workspace.deleteTask(taskId);
          } catch {
            loadTasks();
          }
        },
      },
    ]);
  };

  const handleCreateTask = async () => {
    if (savingTask) return;
    if (!title.trim()) {
      Alert.alert('Title Required', 'Please provide a task title.');
      return;
    }

    const date = dueDate.trim();
    if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) {
      setFormError('Enter a valid due date using YYYY-MM-DD.');
      return;
    }
    setFormError('');
    setSavingTask(true);
    try {
      const fields = {
        title: title.trim(),
        description: description.trim(),
        dueDate: date ? `${date}T23:59:00+08:00` : null,
      };
      const response = editingTask
        ? await api.workspace.updateTask(editingTask.id, { ...fields, priority: priority.toLowerCase() as TaskItem['priority'] })
        : await api.workspace.createTask({ ...fields, dueDate: fields.dueDate || undefined, priority });
      const updated = editingTask ? tasks.map(task => task.id === editingTask.id ? response.task : task) : [response.task, ...tasks];
      setTasks(updated);
      await setCachedData('student_workspace_tasks', updated);

      try {
        Burnt.toast({
          title: editingTask ? 'Task Updated' : 'Task Added',
          preset: 'done',
        });
      } catch {
        // Fallback
      }

      setShowCreateModal(false);
      setTitle('');
      setDescription('');
      setDueDate('');
    } catch (err: any) {
      setFormError(err?.message || 'Could not save this task. Please try again.');
    } finally {
      setSavingTask(false);
    }
  };

  const filteredTasks = tasks.filter((t) => (filter === 'PENDING' ? !t.completed : t.completed));

  return (
    <Screen contentContainerStyle={styles.screenInner}>
      <AppHeader
        showBack
        title={isIte ? 'Tasks & Calendar' : 'Study Planner'}
        subtitle={calm ? undefined :
          isIte
            ? 'Study tasks, class schedule & deadlines'
            : 'Personal Academic Tasks & Deadlines'
        }
        rightAction={
          !isIte || iteSection === 'TASKS' ? (
            calm ? (
              <HeaderIconButton onPress={() => openTask()} accessibilityLabel="Add new task">
                <Plus size={24} color={icsInk(theme.isDark)} />
              </HeaderIconButton>
            ) : (
            <HeaderIconButton
              onPress={() => openTask()}
              accessibilityLabel="Add new task"
              style={[styles.addBtn, { backgroundColor: theme.colors.primary, borderRadius: radius.full }]}
            >
              <Plus size={s(18)} color="#FFFFFF" />
            </HeaderIconButton>
            )
          ) : undefined
        }
      />

      {isIte && (
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: theme.colors.card,
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.border,
            paddingHorizontal: s(spacing.lg),
            paddingVertical: s(spacing.sm),
            gap: s(spacing.sm),
          }}
        >
          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityState={{ selected: iteSection === 'TASKS' }}
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: s(spacing.xs),
              minHeight: 40,
              borderRadius: radius.md,
              backgroundColor:
                iteSection === 'TASKS' ? theme.colors.primary : theme.colors.surfaceAlt,
              borderWidth: 1,
              borderColor:
                iteSection === 'TASKS' ? theme.colors.primary : theme.colors.border,
            }}
            onPress={() => setIteSection('TASKS')}
          >
            <CheckSquare
              size={s(15)}
              color={iteSection === 'TASKS' ? getOnPrimaryColor(theme) : theme.colors.textSecondary}
            />
            <Text
              style={{
                fontSize: font(13),
                fontWeight: '700',
                color:
                  iteSection === 'TASKS' ? getOnPrimaryColor(theme) : theme.colors.textSecondary,
              }}
              maxFontSizeMultiplier={maxFontSizeMultiplier}
            >
              Tasks ({tasks.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityState={{ selected: iteSection === 'CALENDAR' }}
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: s(spacing.xs),
              minHeight: 40,
              borderRadius: radius.md,
              backgroundColor:
                iteSection === 'CALENDAR' ? theme.colors.primary : theme.colors.surfaceAlt,
              borderWidth: 1,
              borderColor:
                iteSection === 'CALENDAR' ? theme.colors.primary : theme.colors.border,
            }}
            onPress={() => setIteSection('CALENDAR')}
          >
            <Calendar
              size={s(15)}
              color={
                iteSection === 'CALENDAR' ? getOnPrimaryColor(theme) : theme.colors.textSecondary
              }
            />
            <Text
              style={{
                fontSize: font(13),
                fontWeight: '700',
                color:
                  iteSection === 'CALENDAR'
                    ? getOnPrimaryColor(theme)
                    : theme.colors.textSecondary,
              }}
              maxFontSizeMultiplier={maxFontSizeMultiplier}
            >
              Calendar
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {isIte && iteSection === 'CALENDAR' ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: s(spacing.lg) }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={theme.colors.primary}
              colors={[theme.colors.primary]}
            />
          }
        >
          <IcsCalendar calendar={calendarData} teacher={false} />
        </ScrollView>
      ) : (
        <>
          {/* Filter Segmented Bar */}
          {calm ? (
            <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
              <SegmentedControl
                accessibilityLabel="Task filter"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'PENDING', label: 'Pending', badge: tasks.filter((t) => !t.completed).length },
                  { value: 'COMPLETED', label: 'Completed', badge: tasks.filter((t) => t.completed).length },
                ]}
              />
            </View>
          ) : (
          <View
            style={[
              styles.filterBar,
              {
                backgroundColor: theme.colors.card,
                borderBottomColor: theme.colors.border,
                paddingHorizontal: s(spacing.lg),
              },
            ]}
          >
            <TouchableOpacity
              accessibilityRole="tab"
              accessibilityState={{ selected: filter === 'PENDING' }}
              accessibilityLabel={`Pending tasks, ${tasks.filter((t) => !t.completed).length} items`}
              style={[
                styles.filterTab,
                { paddingVertical: s(spacing.md) },
                filter === 'PENDING' && { borderBottomColor: theme.colors.primary, borderBottomWidth: 2 },
              ]}
              onPress={() => setFilter('PENDING')}
            >
              <Text
                style={[
                  styles.filterTabText,
                  {
                    fontSize: font(13),
                    color: filter === 'PENDING' ? theme.colors.primary : theme.colors.textSecondary,
                    fontWeight: filter === 'PENDING' ? '700' : '500',
                  },
                ]}
                maxFontSizeMultiplier={maxFontSizeMultiplier}
              >
                Pending ({tasks.filter((t) => !t.completed).length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              accessibilityRole="tab"
              accessibilityState={{ selected: filter === 'COMPLETED' }}
              accessibilityLabel={`Completed tasks, ${tasks.filter((t) => t.completed).length} items`}
              style={[
                styles.filterTab,
                { paddingVertical: s(spacing.md) },
                filter === 'COMPLETED' && { borderBottomColor: theme.colors.primary, borderBottomWidth: 2 },
              ]}
              onPress={() => setFilter('COMPLETED')}
            >
              <Text
                style={[
                  styles.filterTabText,
                  {
                    fontSize: font(13),
                    color: filter === 'COMPLETED' ? theme.colors.primary : theme.colors.textSecondary,
                    fontWeight: filter === 'COMPLETED' ? '700' : '500',
                  },
                ]}
                maxFontSizeMultiplier={maxFontSizeMultiplier}
              >
                Completed ({tasks.filter((t) => t.completed).length})
              </Text>
            </TouchableOpacity>
          </View>
          )}

          {/* Main List */}
          <View style={styles.mainContainer}>
        {errorMessage && (
          <View style={{ paddingHorizontal: s(spacing.lg), paddingTop: s(spacing.md) }}>
            <ErrorBanner
              message={errorMessage}
              onRetry={loadTasks}
              onDismiss={() => setErrorMessage(null)}
              retryAccessibilityLabel="Retry loading tasks"
            />
          </View>
        )}

        {loading ? (
          <View style={[styles.loadingContainer, { padding: s(spacing.lg) }]}>
            {[1, 2, 3, 4].map((i) => (
              <View
                key={i}
                style={[
                  styles.taskCard,
                  {
                    backgroundColor: theme.colors.card,
                    borderColor: theme.colors.border,
                    borderRadius: radius.lg,
                    padding: s(spacing.lg),
                    marginBottom: s(spacing.md),
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <SkeletonBlock width={s(24)} height={s(24)} borderRadius={radius.sm} />
                  <View style={{ flex: 1, marginLeft: s(spacing.md) }}>
                    <SkeletonBlock width="70%" height={s(15)} style={{ marginBottom: s(spacing.xs) }} />
                    <SkeletonBlock width="40%" height={s(11)} />
                  </View>
                  <SkeletonBlock width={s(50)} height={s(20)} borderRadius={radius.sm} />
                </View>
              </View>
            ))}
          </View>
        ) : (
          <FlatList
            data={filteredTasks}
            keyExtractor={(item) => item.id}
            contentContainerStyle={[styles.listContent, { padding: s(spacing.lg) }]}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={theme.colors.primary}
                colors={[theme.colors.primary]}
              />
            }
            ListEmptyComponent={calm ? (
              <EmptyState
                icon={CheckSquare}
                title={filter === 'PENDING' ? 'Nothing pending' : 'Nothing completed yet'}
                message={filter === 'PENDING' ? 'Add a study task and it will show up here.' : 'Tasks you check off will appear here.'}
                actionLabel={filter === 'PENDING' ? 'Add a task' : undefined}
                onAction={filter === 'PENDING' ? () => openTask() : undefined}
              />
            ) : (
              <Card
                style={[
                  styles.emptyCard,
                  {
                    padding: s(spacing.xxxl),
                    borderRadius: radius.lg,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <CheckSquare size={s(44)} color={theme.colors.textSecondary} />
                <Text
                  style={[
                    styles.emptyTitle,
                    { color: theme.colors.text, fontSize: font(17), lineHeight: font(23) },
                  ]}
                  maxFontSizeMultiplier={maxFontSizeMultiplier}
                >
                  {filter === 'PENDING' ? 'No Pending Tasks!' : 'No Completed Tasks Yet'}
                </Text>
                <Text
                  style={[
                    styles.emptySubtitle,
                    { color: theme.colors.textSecondary, fontSize: font(13), lineHeight: font(19) },
                  ]}
                  maxFontSizeMultiplier={maxFontSizeMultiplier}
                >
                  {filter === 'PENDING'
                    ? 'All your academic goals and study tasks are clear.'
                    : 'Check off tasks as you finish them to track your productivity.'}
                </Text>
              </Card>
            )}
            renderItem={({ item }) => calm ? (
              <CalmTaskRow
                task={item}
                onToggle={() => handleToggleTask(item)}
                onOpen={() => openTask(item)}
                onDelete={() => handleDeleteTask(item.id)}
              />
            ) : (
              <View
                style={[
                  styles.taskCard,
                  {
                    backgroundColor: theme.colors.card,
                    borderColor: theme.colors.border,
                    borderRadius: radius.lg,
                    padding: s(spacing.md),
                    marginBottom: s(spacing.md),
                    opacity: item.completed ? 0.75 : 1,
                  },
                ]}
              >
                <TouchableOpacity
                  onPress={() => handleToggleTask(item)}
                  style={[styles.checkboxTouch, { minWidth: TOUCH_TARGET, minHeight: TOUCH_TARGET }]}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: item.completed }}
                  accessibilityLabel={`Mark "${item.title}" as ${item.completed ? 'incomplete' : 'complete'}`}
                >
                  {item.completed ? (
                    <CheckSquare size={s(22)} color={theme.colors.primary} />
                  ) : (
                    <Square size={s(22)} color={theme.colors.textSecondary} />
                  )}
                </TouchableOpacity>

                <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Open task ${item.title}`} onPress={() => openTask(item)} style={[styles.taskBody, { marginLeft: s(spacing.sm) }]}>
                  <View style={styles.taskTitleRow}>
                    <Text
                      style={[
                        styles.taskTitle,
                        {
                          color: theme.colors.text,
                          fontSize: font(14.5),
                          textDecorationLine: item.completed ? 'line-through' : 'none',
                        },
                      ]}
                      maxFontSizeMultiplier={maxFontSizeMultiplier}
                    >
                      {item.title}
                    </Text>
                    <Badge
                      label={item.priority.toUpperCase()}
                      variant={
                        item.priority.toLowerCase() === 'high'
                          ? 'danger'
                          : item.priority.toLowerCase() === 'medium'
                          ? 'warning'
                          : 'info'
                      }
                      size="sm"
                    />
                  </View>

                  {Boolean(item.description) && (
                    <Text
                      style={[
                        styles.taskDesc,
                        { color: theme.colors.textSecondary, fontSize: font(12.5), marginTop: s(spacing.xs) },
                      ]}
                      maxFontSizeMultiplier={maxFontSizeMultiplier}
                    >
                      {item.description}
                    </Text>
                  )}

                  {Boolean(item.dueDate) && (
                    <View style={[styles.dueDateRow, { marginTop: s(spacing.xs) }]}>
                      <Clock size={s(12)} color={theme.colors.textSecondary} />
                      <Text
                        style={[
                          styles.dueDateText,
                          { color: theme.colors.textSecondary, fontSize: font(11.5), marginLeft: s(spacing.xs) },
                        ]}
                        maxFontSizeMultiplier={maxFontSizeMultiplier}
                      >
                        Due: {new Date(item.dueDate!).toLocaleDateString()}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => handleDeleteTask(item.id)}
                  style={[styles.deleteBtn, { minWidth: TOUCH_TARGET, minHeight: TOUCH_TARGET }]}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete task "${item.title}"`}
                >
                  <Trash2 size={s(17)} color={theme.colors.textSecondary} />
                </TouchableOpacity>
              </View>
            )}
          />
        )}
          </View>
        </>
      )}

      {/* Add Task Modal using shared FormModal */}
      <FormModal
        visible={showCreateModal}
        onClose={() => { if (!savingTask) setShowCreateModal(false); }}
        title={editingTask ? 'Edit Task' : 'Add New Task'}
        subtitle={editingTask ? 'Update the details, priority and due date' : 'Create an academic goal or revision reminder'}
        closeAccessibilityLabel="Cancel and close add task modal"
        actions={
          <Button
            title={editingTask ? 'Save Changes' : 'Add to Planner'}
            onPress={handleCreateTask}
            loading={savingTask}
            icon={Plus}
          />
        }
      >
        {!!formError && <ErrorBanner message={formError} onDismiss={() => setFormError('')} />}
        <Input
          label="Task Title"
          placeholder="e.g. Read Chapters 4-6 or Review Algorithms"
          value={title}
          onChangeText={setTitle}
          ringColor={theme.colors.primary}
        />

        <Input
          label="Notes / Description (Optional)"
          placeholder="Key concepts or reminders..."
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={2}
          ringColor={theme.colors.primary}
        />

        {/* Priority Selector */}
        <Text
          style={[
            styles.fieldLabel,
            {
              color: theme.colors.textSecondary,
              fontSize: font(12),
              marginTop: s(spacing.sm),
              marginBottom: s(spacing.xs),
            },
          ]}
          maxFontSizeMultiplier={maxFontSizeMultiplier}
        >
          PRIORITY LEVEL
        </Text>
        <View style={[styles.priorityRow, { gap: s(spacing.sm), marginBottom: s(spacing.md) }]}>
          {(['LOW', 'MEDIUM', 'HIGH'] as const).map((p) => {
            const isSelected = priority === p;
            return (
              <TouchableOpacity
                key={p}
                accessibilityRole="button"
                accessibilityLabel={`Set priority to ${p}`}
                style={[
                  styles.prioBtn,
                  {
                    borderRadius: radius.md,
                    paddingVertical: s(spacing.sm),
                    backgroundColor: isSelected ? theme.colors.primary : theme.colors.surfaceAlt,
                    borderColor: isSelected ? theme.colors.primary : theme.colors.border,
                  },
                ]}
                onPress={() => setPriority(p)}
              >
                <Text
                  style={[
                    styles.prioBtnText,
                    {
                      fontSize: font(12.5),
                      color: isSelected ? '#FFFFFF' : theme.colors.textSecondary,
                      fontWeight: isSelected ? '700' : '500',
                    },
                  ]}
                  maxFontSizeMultiplier={maxFontSizeMultiplier}
                >
                  {p}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Input
          label="Due Date (Optional e.g. YYYY-MM-DD)"
          placeholder="2026-09-30"
          value={dueDate}
          onChangeText={setDueDate}
          ringColor={theme.colors.primary}
        />
      </FormModal>
    </Screen>
  );
}

/** ICS: one calm row per task with a check, title, a quiet meta line and a "•••" menu. */
function CalmTaskRow({ task, onToggle, onOpen, onDelete }: { task: TaskItem; onToggle: () => void; onOpen: () => void; onDelete: () => void }) {
  const theme = useTheme();
  const level = task.priority.toLowerCase();
  const priorityColor = level === 'high' ? theme.colors.danger : level === 'medium' ? '#D97706' : theme.colors.textSecondary;
  const priority = level.charAt(0).toUpperCase() + level.slice(1);
  return (
    <View style={[calmStyles.row, { backgroundColor: theme.colors.card }]}>
      <TouchableOpacity onPress={onToggle} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: task.completed }}
        accessibilityLabel={`Mark "${task.title}" as ${task.completed ? 'incomplete' : 'complete'}`} style={calmStyles.check}>
        <View style={[calmStyles.circle, task.completed
          ? { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary }
          : { borderColor: theme.colors.border }]}>
          {task.completed && <Text style={calmStyles.tick}>✓</Text>}
        </View>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Open task ${task.title}`} onPress={onOpen} style={calmStyles.body}>
        <Text numberOfLines={2} style={[calmStyles.title, { color: task.completed ? theme.colors.textSecondary : theme.colors.text, textDecorationLine: task.completed ? 'line-through' : 'none' }]}>{task.title}</Text>
        {!!task.description && <Text numberOfLines={2} style={[calmStyles.meta, { color: theme.colors.textSecondary }]}>{task.description}</Text>}
        <Text style={[calmStyles.meta, { color: theme.colors.textSecondary }]}>
          <Text style={{ color: priorityColor, fontWeight: '600' }}>{priority}</Text>
          {task.dueDate ? `  ·  Due ${schoolShortDate(task.dueDate)}` : ''}
        </Text>
      </TouchableOpacity>
      <ActionMenu title={task.title} trigger={open => (
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Actions for ${task.title}`} onPress={open} hitSlop={6} style={calmStyles.check}>
          <MoreHorizontal size={20} color={theme.colors.textSecondary} />
        </TouchableOpacity>
      )} items={[
        { label: 'Edit Task', icon: Pencil, onPress: onOpen },
        { label: 'Delete Task', icon: Trash2, destructive: true, onPress: onDelete },
      ]} />
    </View>
  );
}

const calmStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 16, paddingLeft: 6, paddingRight: 4, paddingVertical: 8, marginBottom: 10 },
  check: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { color: '#FFFFFF', fontSize: 13, fontWeight: '800', lineHeight: 16 },
  body: { flex: 1, minWidth: 0, gap: 3, paddingVertical: 4 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '600' },
  meta: { fontSize: 13, lineHeight: 18 },
});

const incumbentStyles = StyleSheet.create({
  screenInner: {
    flex: 1,
  },
  mainContainer: {
    flex: 1,
  },
  addBtn: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  filterTab: {
    marginRight: 24,
  },
  filterTabText: {},
  loadingContainer: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 40,
  },
  taskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  checkboxTouch: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  taskBody: {
    flex: 1,
  },
  taskTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  taskTitle: {
    fontWeight: '600',
    flex: 1,
  },
  taskDesc: {
    lineHeight: 18,
  },
  dueDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dueDateText: {
    fontWeight: '500',
  },
  deleteBtn: {
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 6,
  },
  emptyCard: {
    alignItems: 'center',
    marginTop: 24,
  },
  emptyTitle: {
    fontWeight: '700',
    marginTop: 14,
    marginBottom: 6,
    textAlign: 'center',
  },
  emptySubtitle: {
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  fieldLabel: {
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  priorityRow: {
    flexDirection: 'row',
  },
  prioBtn: {
    flex: 1,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prioBtnText: {},
});

const styles = incumbentStyles;
const icsStyles = StyleSheet.create({
  taskCard: { borderRadius: 22 },
  filterTab: { minHeight: 48, paddingHorizontal: 16 },
  prioBtn: { minHeight: 48, paddingHorizontal: 16 },
  deleteBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  checkboxTouch: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  taskTitle: { fontSize: 16, lineHeight: 24 },
  screenInner: { width: '100%', maxWidth: 900, alignSelf: 'center' },
});
