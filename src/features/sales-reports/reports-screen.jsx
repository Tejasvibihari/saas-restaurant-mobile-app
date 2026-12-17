import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { Spinner } from '../../components/ui/Spinner';
import { Badge, Btn, Chip, ChipRow, Notice } from '../../components/ui/controls';
import { DateField } from '../../components/ui/form-fields';
import { reportsApi } from '../../services/api';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuth } from '../auth/AuthProvider';
import { shareReportCsv } from './report-csv';

const PRESETS = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 Days' },
  { id: '30d', label: 'Last 30 Days' },
  { id: 'month', label: 'This Month' },
];
const ORDER_TYPES = { dine_in: 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery' };

function toIsoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function fromIsoDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function presetRange(preset) {
  const end = new Date();
  const start = new Date();
  if (preset === '7d') start.setDate(end.getDate() - 6);
  else if (preset === '30d') start.setDate(end.getDate() - 29);
  else if (preset === 'month') start.setDate(1);
  return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
}

function formatCurrency(val) {
  return `₹${(Number(val) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function formatOrders(n) {
  return `${n} ${n === 1 ? 'order' : 'orders'}`;
}

function shortDate(iso) {
  return fromIsoDate(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

const pretty = (value) => String(value || '').replace(/_/g, ' ');

export function ReportsScreen() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const isOwner = user?.userType === 'admin' || (!user?.userType && user?.role === 'admin');

  const [preset, setPreset] = useState('30d');
  const [range, setRange] = useState(() => presetRange('30d'));
  const [branchId, setBranchId] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const { startDate, endDate } = range;

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const res = await reportsApi.get({ startDate, endDate, branchId: isOwner ? branchId : '' });
      // Keep the range with the data so an export is never labelled with newer dates.
      if (id === requestId.current) setReport({ ...res, shown: { startDate, endDate } });
    } catch (err) {
      if (id === requestId.current) setError(err?.message || "Couldn't load reports.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [branchId, endDate, isOwner, startDate]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const applyPreset = (id) => {
    setPreset(id);
    setRange(presetRange(id));
  };
  // Moving one end past the other drags the other along, so the range is always valid.
  const pickDate = (key, date) => {
    const iso = toIsoDate(date);
    setPreset('custom');
    setRange((prev) => {
      const next = { ...prev, [key]: iso };
      return next.startDate > next.endDate ? { startDate: iso, endDate: iso } : next;
    });
  };

  const exportCsv = async () => {
    setExporting(true);
    setError('');
    try {
      await shareReportCsv(report, report.shown.startDate, report.shown.endDate);
    } catch (err) {
      setError(err?.message || "Couldn't export the report.");
    } finally {
      setExporting(false);
    }
  };

  const summary = report?.summary ?? {};
  const branches = report?.branches ?? [];
  const dailySales = report?.dailySales ?? [];
  const topDishes = report?.topDishes ?? [];
  const payments = report?.paymentBreakdown ?? [];
  const orderTypes = report?.orderTypeBreakdown ?? [];
  const charges = (summary.taxCollected ?? 0) + (summary.serviceChargeCollected ?? 0) + (summary.deliveryChargeCollected ?? 0);
  const row = (i) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border });

  return (
    <View style={{ gap: 12 }}>
      <PageHeader
        eyebrow="MANAGE"
        title="Reports & Analytics"
        description="Daily sales, tax & service charges, payment modes, and top-selling dishes."
        action={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn size="sm" variant="secondary" icon="refresh-outline" title="Refresh" loading={loading} onPress={load} />
            <Btn size="sm" icon="share-outline" title="Export CSV" loading={exporting} disabled={!report || loading} onPress={exportCsv} />
          </View>
        }
      />

      <ChipRow>
        {PRESETS.map((p) => (
          <Chip key={p.id} label={p.label} active={preset === p.id} onPress={() => applyPreset(p.id)} />
        ))}
      </ChipRow>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <DateField label="From" value={fromIsoDate(startDate)} onChange={(d) => pickDate('startDate', d)} />
        </View>
        <View style={{ flex: 1 }}>
          <DateField label="To" value={fromIsoDate(endDate)} onChange={(d) => pickDate('endDate', d)} />
        </View>
      </View>
      {isOwner && branches.length > 1 ? (
        <ChipRow>
          <Chip label="All Branches" active={!branchId} onPress={() => setBranchId('')} />
          {branches.map((b) => (
            <Chip key={b.id} label={`${b.name}${b.isMainBranch ? ' (Main)' : ''}`} active={branchId === b.id} onPress={() => setBranchId(b.id)} />
          ))}
        </ChipRow>
      ) : null}

      {error ? <Notice tone="error" action={<Btn size="sm" variant="secondary" title="Reload report" onPress={load} />}>{error}</Notice> : null}

      {!report && loading ? (
        <SectionCard>
          <Spinner size="large" label="Generating reports…" />
        </SectionCard>
      ) : null}

      {report ? (
        <View style={{ gap: 12, opacity: loading ? 0.55 : 1 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Kpi label="Paid Revenue" value={formatCurrency(summary.paidRevenue)} note={`${summary.paidOrders ?? 0} paid orders`} />
            <Kpi label="Total Orders" value={summary.totalOrders ?? 0} note={`${summary.completedOrders ?? 0} completed · ${summary.cancelledOrders ?? 0} cancelled`} />
            <Kpi label="Avg. Order Value" value={formatCurrency(summary.averageOrderValue)} note="Per paid order" />
            <Kpi label="Taxes & Charges" value={formatCurrency(charges)} note={`Tax ${formatCurrency(summary.taxCollected)} · Svc ${formatCurrency(summary.serviceChargeCollected)}`} />
          </View>

          <DailyBars title="Revenue by day" data={dailySales} field="revenue" format={formatCurrency} />
          <DailyBars title="Orders by day" data={dailySales} field="orders" format={formatOrders} />

          <SectionCard title="Order Types">
            <RankedBars
              empty="No orders in this period."
              rows={orderTypes.map((t) => ({ key: t.orderType, label: ORDER_TYPES[t.orderType] ?? pretty(t.orderType), size: t.count, value: `${t.count} · ${formatCurrency(t.revenue)}` }))}
            />
          </SectionCard>

          <SectionCard title="Top Selling Dishes">
            <RankedBars
              empty="No dish sales in this period."
              rows={topDishes.map((d, i) => ({ key: d.name, label: `${i + 1}. ${d.name}`, size: d.quantity, value: `${d.quantity} sold · ${formatCurrency(d.revenue)}` }))}
            />
          </SectionCard>

          <SectionCard title="Payment Mode & Status">
            {payments.length === 0 ? <Empty text="No payments in this period." /> : null}
            {payments.map((p, i) => (
              <View key={`${p.paymentMode}-${p.paymentStatus}`} style={row(i)}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700', textTransform: 'capitalize' }}>{pretty(p.paymentMode)}</Text>
                  <Badge label={pretty(p.paymentStatus)} tone={p.paymentStatus === 'paid' ? 'success' : p.paymentStatus === 'verification_pending' ? 'warning' : 'neutral'} />
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>{formatCurrency(p.amount)}</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 11 }}>{formatOrders(p.count)}</Text>
                </View>
              </View>
            ))}
          </SectionCard>

          <SectionCard title="Daily Sales Breakdown">
            {dailySales.length === 0 ? <Empty text="No sales recorded in this date range." /> : null}
            {[...dailySales].reverse().map((d, i) => (
              <View key={d.date} style={row(i)}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{shortDate(d.date)}</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>
                    {formatOrders(d.orders)} · Tax {formatCurrency(d.tax)} · Svc {formatCurrency(d.serviceCharge)}
                  </Text>
                </View>
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>{formatCurrency(d.revenue)}</Text>
              </View>
            ))}
          </SectionCard>
        </View>
      ) : null}
    </View>
  );
}

function Empty({ text }) {
  const { colors } = useTheme();
  return <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center', paddingVertical: 14 }}>{text}</Text>;
}

function Kpi({ label, value, note }) {
  const { colors } = useTheme();
  return (
    <SectionCard style={{ flexGrow: 1, flexBasis: 150, padding: 14 }}>
      <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '600' }}>{label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.text, fontSize: 21, fontWeight: '800', marginTop: 6 }}>{value}</Text>
      <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 4 }}>{note}</Text>
    </SectionCard>
  );
}

/** One measure per day. Tap a day to read it; the best day is shown until then. */
function DailyBars({ title, data, field, format }) {
  const { colors } = useTheme();
  const [pickedDate, setPickedDate] = useState('');
  const max = Math.max(0, ...data.map((d) => d[field] || 0));
  const picked = data.find((d) => d.date === pickedDate);
  const shown = picked ?? data.find((d) => (d[field] || 0) === max);

  return (
    <SectionCard title={title}>
      {data.length === 0 ? (
        <Empty text="No sales recorded in this date range." />
      ) : (
        <>
          <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 10 }}>
            {picked ? '' : 'Best day: '}
            {shortDate(shown.date)} <Text style={{ color: colors.text, fontWeight: '800' }}>{format(shown[field] || 0)}</Text>
          </Text>
          <View style={{ flexDirection: 'row', height: 130, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            {data.map((d) => (
              <Pressable
                key={d.date}
                accessibilityRole="button"
                accessibilityLabel={`${shortDate(d.date)}: ${format(d[field] || 0)}`}
                onPress={() => setPickedDate(d.date)}
                style={{ flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 1 }}
              >
                <View
                  style={{
                    width: '100%',
                    maxWidth: 24,
                    height: max > 0 ? `${((d[field] || 0) / max) * 100}%` : 0,
                    borderTopLeftRadius: 4,
                    borderTopRightRadius: 4,
                    backgroundColor: colors.accent,
                    opacity: !picked || picked.date === d.date ? 1 : 0.4,
                  }}
                />
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: data.length > 1 ? 'space-between' : 'center', marginTop: 6 }}>
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>{shortDate(data[0].date)}</Text>
            {data.length > 1 ? <Text style={{ color: colors.textMuted, fontSize: 11 }}>{shortDate(data[data.length - 1].date)}</Text> : null}
          </View>
        </>
      )}
    </SectionCard>
  );
}

function RankedBars({ rows, empty }) {
  const { colors } = useTheme();
  if (rows.length === 0) return <Empty text={empty} />;
  const max = Math.max(1, ...rows.map((r) => r.size || 0));
  return (
    <View style={{ gap: 12 }}>
      {rows.map((r) => (
        <View key={r.key} style={{ gap: 5 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
            <Text numberOfLines={1} style={{ flex: 1, color: colors.text, fontSize: 12, fontWeight: '700' }}>{r.label}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>{r.value}</Text>
          </View>
          <View style={{ height: 8, width: `${((r.size || 0) / max) * 100}%`, backgroundColor: colors.accent, borderTopRightRadius: 4, borderBottomRightRadius: 4 }} />
        </View>
      ))}
    </View>
  );
}
