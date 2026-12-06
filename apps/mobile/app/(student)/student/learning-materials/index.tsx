import { useLocalSearchParams } from 'expo-router';
import { IcsFeatureScreen } from '../../../../src/screens/IcsFeatureScreen';
import { LearningMaterialsHub } from '../../../../src/screens/LearningMaterialsHub';
import { useAuthStore } from '../../../../src/stores/auth-store';
import { isIcsUser } from '../../../../src/lib/ite-eligibility';

export default function LearningMaterials() {
  const { view } = useLocalSearchParams<{ view?: string }>();
  const isIcs = isIcsUser(useAuthStore(s => s.user));
  // ICS keeps its interactive web workspace (annotations, previews) as an extra view.
  if (isIcs && view === 'web') return <IcsFeatureScreen feature="learning-materials" />;
  return <LearningMaterialsHub webExtrasRoute={isIcs ? '/student/learning-materials?view=web' : undefined} />;
}
