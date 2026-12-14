import { StyleSheet, View } from 'react-native';
import { ExternalLink } from 'lucide-react-native';
import { Button } from '../common/Button';
import { Text } from '../ui/Text';
import { useTheme } from '../../hooks/useTheme';
import { API_BASE_URL } from '../../lib/constants';
import { openSafeUrl } from '../../lib/open-link';
import { useAuthStore } from '../../stores/auth-store';
import { showAlert } from '../ui/AppDialog';

export function GradebookWebNotice({ courseId }: { courseId?: string }) {
  const { colors } = useTheme();
  const institute = useAuthStore(state => state.user?.institute.code ?? 'ics');
  const base = `/${encodeURIComponent(institute)}`;
  const path = courseId ? `${base}/courses/${encodeURIComponent(courseId)}/gradebook` : `${base}/gradebooks`;

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Gradebook is available in the web app only</Text>
      <Button title="Open Gradebook in browser" variant="outline" icon={ExternalLink} onPress={() => {
        void openSafeUrl(`${API_BASE_URL}${path}`, message => showAlert('Unable to open Gradebook', message));
      }} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12, borderRadius: 16, borderWidth: 1, padding: 16 },
  title: { fontSize: 16, fontWeight: '700' },
});
