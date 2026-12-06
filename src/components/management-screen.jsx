import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { PageHeader } from './page-header';
import { SectionCard } from './section-card';
import { useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/tokens';

export function ManagementScreen({ title, eyebrow, description, metric, metricLabel }) {
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const styles = StyleSheet.create({ summary: { alignSelf: 'flex-start', minWidth: 180, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: 18, marginBottom: 16 }, metric: { color: colors.text, fontSize: 26, fontWeight: '800' }, label: { color: colors.textMuted, fontSize: 11, marginTop: 5 }, copy: { color: colors.text, fontSize: 13, fontWeight: '600', lineHeight: 20 }, hint: { color: colors.textMuted, fontSize: 11, lineHeight: 18, marginTop: 9 }, code: { color: colors.accent, fontWeight: '700' }, columns: { flexDirection: width >= 700 ? 'row' : 'column', gap: 14 } });
  return <View><PageHeader eyebrow={eyebrow} title={title} description={description} /><View style={styles.columns}><View style={styles.summary}><Text style={styles.metric}>{metric}</Text><Text style={styles.label}>{metricLabel}</Text></View><View style={{ flex: 1 }}><SectionCard title={`${title} workspace`}><Text style={styles.copy}>Your {title.toLowerCase()} tools are ready to connect to live restaurant workflows.</Text><Text style={styles.hint}>This workspace is designed to stay readable in portrait, landscape, and tablet layouts.</Text></SectionCard></View></View></View>;
}
