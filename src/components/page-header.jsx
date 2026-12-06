import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

export function PageHeader({ eyebrow, title, description, action }) {
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const styles = StyleSheet.create({ wrap: { flexDirection: width < 420 ? 'column' : 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 24 }, copy: { flex: 1 }, eyebrow: { color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.25, marginBottom: 8 }, title: { color: colors.text, fontSize: width < 420 ? 26 : 30, lineHeight: width < 420 ? 32 : 36, fontWeight: '800', letterSpacing: -0.8 }, description: { color: colors.textMuted, fontSize: 13, lineHeight: 20, marginTop: 6, maxWidth: 560 } });
  return <View style={styles.wrap}><View style={styles.copy}><Text style={styles.eyebrow}>{eyebrow}</Text><Text style={styles.title}>{title}</Text><Text style={styles.description}>{description}</Text></View>{action}</View>;
}
