import { StyleSheet, Text, View } from 'react-native';
import { PageHeader } from '@/components/page-header';
import { SectionCard } from '@/components/section-card';
import { colors, radius } from '@/theme/tokens';

export function ManagementScreen({ title, eyebrow, description, metric, metricLabel }: { title: string; eyebrow: string; description: string; metric: string; metricLabel: string }) {
  return <View>
    <PageHeader eyebrow={eyebrow} title={title} description={description} />
    <View style={styles.summary}><Text style={styles.metric}>{metric}</Text><Text style={styles.label}>{metricLabel}</Text></View>
    <SectionCard title={`${title} workspace`}>
      <Text style={styles.copy}>This section is ready for your restaurant data and workflows.</Text>
      <Text style={styles.hint}>Connect the API in <Text style={styles.code}>src/services/api</Text> and build this feature in <Text style={styles.code}>src/features/{title.toLowerCase()}</Text>.</Text>
    </SectionCard>
  </View>;
}

const styles = StyleSheet.create({ summary: { alignSelf: 'flex-start', minWidth: 180, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: 18, marginBottom: 16 }, metric: { color: colors.text, fontSize: 26, fontWeight: '800' }, label: { color: colors.textMuted, fontSize: 11, marginTop: 5 }, copy: { color: colors.text, fontSize: 13, fontWeight: '600', lineHeight: 20 }, hint: { color: colors.textMuted, fontSize: 11, lineHeight: 18, marginTop: 9 }, code: { color: colors.accent, fontWeight: '700' } });
