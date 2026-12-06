import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { PageHeader } from '@/components/page-header';
import { SectionCard } from '@/components/section-card';
import { StatCard } from '@/components/stat-card';
import { colors, radius } from '@/theme/tokens';

const orders = [
  { id: '#1048', guest: 'Olivia Martin', detail: 'Table 08 · 4 items', total: '$64.50', status: 'Preparing', tone: 'amber' },
  { id: '#1047', guest: 'Noah Williams', detail: 'Pickup · 2 items', total: '$28.00', status: 'Ready', tone: 'green' },
  { id: '#1046', guest: 'Emma Thompson', detail: 'Table 03 · 3 items', total: '$42.75', status: 'Served', tone: 'plain' },
  { id: '#1045', guest: 'Liam Chen', detail: 'Delivery · 5 items', total: '$81.25', status: 'Preparing', tone: 'amber' },
];

export function DashboardScreen() {
  const { width } = useWindowDimensions();
  const compact = width < 620;
  return <View>
    <PageHeader eyebrow="SUNDAY, DECEMBER 6" title="Good morning, Jordan" description="Here’s what’s happening at Morrow & Co. today." />
    <View style={styles.stats}>
      <StatCard label="Today's revenue" value="$2,840" change="↑ 12.8%" />
      <StatCard label="Orders today" value="48" change="↑ 8.2%" />
      <StatCard label="Avg. order value" value="$59.17" change="↑ 4.1%" />
      <StatCard label="Awaiting action" value="6" change="Needs attention" tone="amber" />
    </View>
    <View style={[styles.panels, compact && styles.panelsCompact]}>
      <SectionCard title="Recent orders" action="View all" style={styles.ordersCard}>
        {orders.map((order, index) => <View key={order.id} style={[styles.order, index < orders.length - 1 && styles.orderBorder]}>
          <View style={styles.orderMain}><Text style={styles.orderId}>{order.id}</Text><View style={styles.orderCopy}><Text style={styles.guest}>{order.guest}</Text><Text style={styles.orderDetail}>{order.detail}</Text></View></View>
          <View style={styles.orderEnd}><Text style={styles.total}>{order.total}</Text><Text style={[styles.status, order.tone === 'amber' && styles.statusAmber, order.tone === 'plain' && styles.statusPlain]}>{order.status}</Text></View>
        </View>)}
      </SectionCard>
      <SectionCard title="Today at a glance" style={styles.glanceCard}>
        <View style={styles.glanceRow}><Text style={styles.glanceLabel}>Open tables</Text><Text style={styles.glanceValue}>8 <Text style={styles.glanceMuted}>/ 14</Text></Text></View>
        <View style={styles.track}><View style={[styles.trackFill, { width: '57%' }]} /></View>
        <View style={[styles.glanceRow, styles.secondGlance]}><Text style={styles.glanceLabel}>Kitchen prep</Text><Text style={[styles.glanceValue, styles.prepValue]}>On track</Text></View>
        <View style={styles.glanceRow}><Text style={styles.glanceLabel}>Next reservation</Text><Text style={styles.glanceValue}>12:30 PM</Text></View>
        <View style={styles.reservation}><View style={styles.reservationDot} /><Text style={styles.reservationText}>The Parker party · 4 guests</Text></View>
      </SectionCard>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 18 },
  panels: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 16 },
  panelsCompact: { flexDirection: 'column' },
  ordersCard: { flex: 2, flexBasis: 400 },
  glanceCard: { flex: 1, flexBasis: 255 },
  order: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingVertical: 13 },
  orderBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  orderMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11 },
  orderId: { color: colors.textMuted, fontSize: 10, fontWeight: '700', width: 34 },
  orderCopy: { flex: 1 }, guest: { color: colors.text, fontSize: 12, fontWeight: '700' }, orderDetail: { color: colors.textMuted, fontSize: 10, marginTop: 4 },
  orderEnd: { alignItems: 'flex-end', gap: 5 }, total: { color: colors.text, fontSize: 11, fontWeight: '700' },
  status: { backgroundColor: colors.accentSoft, color: colors.accent, borderRadius: radius.pill, overflow: 'hidden', paddingHorizontal: 7, paddingVertical: 3, fontSize: 9, fontWeight: '700' },
  statusAmber: { backgroundColor: colors.warningSoft, color: colors.warning }, statusPlain: { backgroundColor: colors.surfaceMuted, color: colors.textMuted },
  glanceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 4, marginBottom: 11 },
  glanceLabel: { color: colors.textMuted, fontSize: 11 }, glanceValue: { color: colors.text, fontSize: 12, fontWeight: '800' }, glanceMuted: { color: colors.textMuted, fontWeight: '500' },
  track: { height: 7, borderRadius: 8, backgroundColor: colors.surfaceMuted, overflow: 'hidden' }, trackFill: { height: '100%', borderRadius: 8, backgroundColor: colors.accent },
  secondGlance: { marginTop: 22 }, prepValue: { color: colors.accent },
  reservation: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surfaceMuted, borderRadius: 10, padding: 10, marginTop: 1 }, reservationDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent }, reservationText: { color: '#56625A', fontSize: 10, fontWeight: '600', flexShrink: 1 },
});
