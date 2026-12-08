import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Eye, Inbox, Plus, Sparkles, X } from 'lucide-react-native';
import type { FlashcardDeck, ReceivedFlashcardShare } from '@lms/types';
import { Text } from '../ui/Text';
import { Button } from '../common/Button';
import { useTheme } from '../../hooks/useTheme';
import { useAuthStore } from '../../stores/auth-store';

interface FlashcardSharedSectionProps {
  shares: ReceivedFlashcardShare[];
  onGenerate: () => void;
  onPreview: (share: ReceivedFlashcardShare) => void;
  /** Called after a share is added (with the new deck) or dismissed. */
  onHandled: (shareId: string, deck?: FlashcardDeck) => void;
}

/** ICS deck list header: generate a deck from a file, and decks classmates sent you. */
export function FlashcardSharedSection({ shares, onGenerate, onPreview, onHandled }: FlashcardSharedSectionProps) {
  const theme = useTheme();
  const api = useAuthStore(s => s.api);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function respond(share: ReceivedFlashcardShare, action: 'add' | 'dismiss') {
    setBusyId(share.id);
    setError(null);
    try {
      const result = await api.flashcards.respondToShare(share.id, action);
      onHandled(share.id, result.deck);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <View style={styles.wrap}>
      <Button title="Generate from a file" icon={Sparkles} variant="outline" onPress={onGenerate} />
      {shares.length > 0 && (
        <View style={styles.section} accessibilityRole="summary">
          <View style={styles.heading}>
            <Inbox size={18} color={theme.colors.text} />
            <Text style={[styles.headingText, { color: theme.colors.text }]}>Shared with you ({shares.length})</Text>
          </View>
          {error && <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>{error}</Text>}
          {shares.map(share => (
            <View key={share.id} style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Preview ${share.title} from ${share.senderName}`} onPress={() => onPreview(share)}>
                <Text numberOfLines={2} style={[styles.title, { color: theme.colors.text }]}>{share.title}</Text>
                <Text style={{ color: theme.colors.textSecondary, fontSize: 13 }}>
                  From {share.senderName} · {share.cardCount} {share.cardCount === 1 ? 'card' : 'cards'}
                </Text>
                {!!share.message && <Text numberOfLines={2} style={{ color: theme.colors.textSecondary, fontSize: 13, fontStyle: 'italic' }}>"{share.message}"</Text>}
              </TouchableOpacity>
              <View style={styles.actions}>
                <TouchableOpacity accessibilityRole="button" disabled={busyId === share.id} onPress={() => respond(share, 'add')}
                  style={[styles.action, { backgroundColor: theme.colors.primary }]}>
                  <Plus size={16} color="#FFFFFF" />
                  <Text style={styles.actionPrimary}>{busyId === share.id ? 'Adding…' : 'Add'}</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" onPress={() => onPreview(share)} style={[styles.action, { borderColor: theme.colors.border, borderWidth: 1 }]}>
                  <Eye size={16} color={theme.colors.text} />
                  <Text style={{ color: theme.colors.text, fontWeight: '600' }}>Preview</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Dismiss ${share.title}`} disabled={busyId === share.id} onPress={() => respond(share, 'dismiss')} style={styles.action}>
                  <X size={16} color={theme.colors.textSecondary} />
                  <Text style={{ color: theme.colors.textSecondary, fontWeight: '600' }}>Dismiss</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14, marginBottom: 14 },
  section: { gap: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headingText: { fontSize: 16, fontWeight: '700' },
  card: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  title: { fontSize: 16, fontWeight: '600' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 12 },
  actionPrimary: { color: '#FFFFFF', fontWeight: '700' },
});
