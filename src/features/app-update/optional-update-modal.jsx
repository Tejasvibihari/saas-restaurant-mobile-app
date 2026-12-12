import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppButton } from '../../components/auth/auth-primitives';
import { useTheme } from '../../theme/ThemeProvider';
import { openStore, releaseNoteLines } from './open-store';

export function OptionalUpdateModal({ update, onLater }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const notes = releaseNoteLines(update, 8);
  const styles = StyleSheet.create({
    backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
    sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, paddingBottom: 22 + insets.bottom, width: '100%', maxWidth: 560, alignSelf: 'center' },
    kicker: { color: colors.accent, fontSize: 12, fontWeight: '700', marginBottom: 6 },
    title: { color: colors.text, fontSize: 20, fontWeight: '800', marginBottom: 12 },
    notes: { maxHeight: 180, marginBottom: 18 },
    note: { color: colors.textMuted, fontSize: 14, lineHeight: 21 },
    later: { paddingVertical: 14, alignItems: 'center', marginTop: 4 },
    laterText: { color: colors.textMuted, fontSize: 14, fontWeight: '600' },
  });

  return (
    <Modal transparent animationType="slide" visible onRequestClose={onLater} statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.kicker}>Update available · v{update.latestVersion}</Text>
          <Text style={styles.title}>{update.title || 'A new version of Bill Settle is ready'}</Text>
          {notes.length > 0 && (
            <ScrollView style={styles.notes}>
              {notes.map((line, i) => <Text key={i} style={styles.note}>•  {line}</Text>)}
            </ScrollView>
          )}
          <AppButton title="Update now" onPress={() => openStore(update.storeUrl)} />
          <Pressable accessibilityRole="button" onPress={onLater} style={styles.later}>
            <Text style={styles.laterText}>Later</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
