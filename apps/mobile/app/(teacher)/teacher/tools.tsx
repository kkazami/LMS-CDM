import { Text } from '../../../src/components/ui/Text';
import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { IcsFeatureScreen } from '../../../src/screens/IcsFeatureScreen';
import { AppHeader, Screen } from '../../../src/components/ui';
import { useTheme } from '../../../src/hooks/useTheme';
import { GradebookWebNotice } from '../../../src/components/teacher/GradebookWebNotice';
import { ScrollView, View } from 'react-native';
import { MobileGradebook } from '../../../src/components/teacher/MobileGradebook';

export default function InstructorToolsScreen() {
  const { tool, action, courseId } = useLocalSearchParams<{ tool?: string; action?: string; courseId?: string }>();
  const theme = useTheme();
  if (tool === 'course-tools' && action === 'gradebook') return <Screen><AppHeader title="Gradebook" showBack />{courseId
    ? <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}><MobileGradebook courseId={courseId} /></ScrollView>
    : <View style={{ padding: 16 }}><GradebookWebNotice /></View>}</Screen>;
  if (tool === 'create-class' || tool === 'archives' || tool === 'organization' || tool === 'seasons' || tool === 'classwork' || tool === 'course-tools' || tool === 'help' || tool === 'report-a-problem') return <IcsFeatureScreen feature={tool} />;
  return <Screen><AppHeader title="Instructor tools" showBack /><Text style={{ color: theme.colors.text, padding: 20 }}>This tool is unavailable. Go back and choose a tool from More.</Text></Screen>;
}
