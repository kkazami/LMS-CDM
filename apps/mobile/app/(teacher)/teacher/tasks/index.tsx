import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ShieldAlert } from 'lucide-react-native';
import { useAuthStore } from '../../../../src/stores/auth-store';
import { isIteUser } from '../../../../src/lib/ite-eligibility';
import { AppHeader, Screen } from '../../../../src/components/ui';
import { EmptyState } from '../../../../src/components/common/EmptyState';
import { WorkspaceTasksScreen } from '../../../(student)/student/tasks/index';

export default function TeacherTasksRoute() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const role = (user?.role ?? '').trim().toUpperCase();
  const allowed = isIteUser(user) && (role === 'TEACHER' || role === 'PROFESSOR');

  if (!allowed) {
    return (
      <Screen>
        <AppHeader showBack title="Tasks & Calendar" onBack={() => router.back()} />
        <View style={styles.padded}>
          <EmptyState
            icon={ShieldAlert}
            title="ITE Faculty Only"
            message="Faculty Tasks & Calendar is available only to ITE instructors."
            actionLabel="Go Back"
            onAction={() => router.back()}
          />
        </View>
      </Screen>
    );
  }

  return <WorkspaceTasksScreen isTeacher />;
}

const styles = StyleSheet.create({
  padded: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
  },
});
