import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { StatCard } from '../../components/stat-card';
import { Spinner } from '../../components/ui/Spinner';
import { NAV_ITEMS, canAccessPath } from '../../config/navigation';
import { dashboardApi } from '../../services/api';
import { subscribeOrderUpdates } from '../../services/notifications/order-notifications';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';
import { useAuth } from '../auth/AuthProvider';

const PIPELINE_STATUSES = [
  { key: 'placed', label: 'Placed', tone: 'accent' },
  { key: 'preparing', label: 'Preparing', tone: 'warning' },
  { key: 'ready', label: 'Ready', tone: 'success' },
  { key: 'served', label: 'Served', tone: 'success' },
  { key: 'completed', label: 'Completed', tone: 'neutral' },
  { key: 'cancelled', label: 'Cancelled', tone: 'danger' },
];

function formatCurrency(val) {
  const n = Number(val) || 0;
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function getToneStyles(tone, colors) {
  switch (tone) {
    case 'accent':
      return { bg: colors.accentSoft, fg: colors.accent };
    case 'warning':
      return { bg: colors.warningSoft, fg: colors.warning };
    case 'success':
      return { bg: colors.successSoft, fg: colors.success };
    case 'danger':
      return { bg: colors.dangerSoft, fg: colors.danger };
    default:
      return { bg: colors.surfaceMuted, fg: colors.textMuted };
  }
}

export function DashboardScreen() {
  const { width } = useWindowDimensions();
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();
  const compact = width < 700;

  const [scopeMode, setScopeMode] = useState('my_branch');
  const [branchId, setBranchId] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isOwner = user?.userType === 'admin' || (!user?.userType && user?.role === 'admin');
  const isManager = user?.userType === 'branch_manager';

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (isOwner) {
        if (scopeMode === 'all') {
          params.scope = 'all';
        } else if (scopeMode === 'branch' && branchId) {
          params.branchId = branchId;
        }
      }
      const res = await dashboardApi.get(params);
      setData(res);
    } catch (err) {
      setError(err?.message || "Couldn't load dashboard metrics.");
    } finally {
      setLoading(false);
    }
  }, [isOwner, scopeMode, branchId]);

  useEffect(() => {
    const timer = setTimeout(() => loadDashboard(), 0);
    const unsubscribe = subscribeOrderUpdates(loadDashboard);
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [loadDashboard]);

  const quickLinks = useMemo(
    () =>
      NAV_ITEMS.filter(
        (item) => item.path !== '/' && item.path !== '/settings' && canAccessPath(user, item.path),
      ),
    [user],
  );

  const branches = useMemo(() => data?.branches ?? [], [data]);
  const mainBranch = branches.find((b) => b.isMainBranch) ?? branches[0] ?? null;
  const activeBranch =
    scopeMode === 'all'
      ? null
      : branches.find((b) => b.id === (branchId || data?.selectedBranchId)) ?? mainBranch;

  const kpis = data?.kpis ?? {};
  const counts = data?.statusCounts ?? {};
  const trend = data?.dailyTrend ?? [];
  const maxTrendRevenue = Math.max(1, ...trend.map((d) => d.revenue || 0));
  const recentOrders = data?.recentOrders ?? [];
  const topDishes = data?.topDishes ?? [];
  const orderTypeSplit = data?.orderTypeSplit ?? [];

  const title = isOwner
    ? 'Restaurant Dashboard'
    : activeBranch
      ? `${activeBranch.name} Dashboard`
      : 'Branch Dashboard';

  const description = isOwner
    ? scopeMode === 'all'
      ? 'Viewing overall metrics across all branches.'
      : activeBranch
        ? `Viewing metrics for ${activeBranch.name} only.`
        : 'Viewing metrics for your main branch.'
    : isManager
      ? 'Live branch revenue, kitchen queue, table occupancy, and staff operations.'
      : 'Live kitchen & service queue for your assigned branch.';

  const styles = makeStyles(colors);

  return (
    <View>
      <PageHeader
        eyebrow={isOwner ? 'LIVE · RESTAURANT OVERVIEW' : 'LIVE · BRANCH OVERVIEW'}
        title={title}
        description={description}
        action={
          <View style={styles.headerActions}>
            {canAccessPath(user, '/take-order') && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Take Order"
                onPress={() => router.navigate('/take-order')}
                style={styles.takeOrderBtn}
              >
                <Text style={styles.takeOrderBtnText}>+ Take Order</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh dashboard"
              onPress={loadDashboard}
              disabled={loading}
              style={[styles.refreshBtn, loading && styles.refreshBtnDisabled]}
            >
              <Ionicons name="refresh-outline" size={16} color={colors.text} />
              <Text style={styles.refreshText}>{loading ? 'Refreshing…' : 'Refresh'}</Text>
            </Pressable>
          </View>
        }
      />

      {isOwner && branches.length > 1 && (
        <View style={styles.scopeSection}>
          <View style={styles.scopeTabs}>
            <Pressable
              onPress={() => {
                setScopeMode('my_branch');
                setBranchId('');
              }}
              style={[styles.scopeTab, scopeMode === 'my_branch' && styles.scopeTabActive]}
            >
              <Text style={[styles.scopeTabText, scopeMode === 'my_branch' && styles.scopeTabTextActive]}>
                My Branch
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setScopeMode('all');
                setBranchId('');
              }}
              style={[styles.scopeTab, scopeMode === 'all' && styles.scopeTabActive]}
            >
              <Text style={[styles.scopeTabText, scopeMode === 'all' && styles.scopeTabTextActive]}>
                Overall (All)
              </Text>
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.branchChips}>
            {branches.map((b) => {
              const selected = scopeMode === 'branch' && branchId === b.id;
              return (
                <Pressable
                  key={b.id}
                  onPress={() => {
                    setScopeMode('branch');
                    setBranchId(b.id);
                  }}
                  style={[styles.branchChip, selected && styles.branchChipActive]}
                >
                  <Text style={[styles.branchChipText, selected && styles.branchChipTextActive]}>
                    {b.name}
                    {b.isMainBranch ? ' (Main)' : ''}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {loading && !data ? (
        <SectionCard>
          <Spinner size="large" label="Loading live dashboard…" />
        </SectionCard>
      ) : error && !data ? (
        <SectionCard title="Dashboard unavailable">
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={loadDashboard} style={styles.retryBtn}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </SectionCard>
      ) : (
        <View style={styles.sections}>
          {/* KPI Grid */}
          <View style={styles.stats}>
            {(isOwner || isManager) && (
              <StatCard
                label="Today's Revenue"
                value={formatCurrency(kpis.todayRevenue)}
                change={`All-time paid: ${formatCurrency(kpis.totalRevenue)}`}
              />
            )}
            <StatCard
              label="Today's Orders"
              value={String(kpis.todayOrders ?? 0)}
              change={`Active queue: ${kpis.activeOrders ?? 0}`}
            />
            <StatCard
              label="Pending Payments"
              value={String(kpis.pendingPayments ?? 0)}
              change="Review in Orders →"
              tone={kpis.pendingPayments > 0 ? 'amber' : 'green'}
            />
            <StatCard
              label="Tables & Operations"
              value={`${kpis.occupiedTables ?? 0} / ${kpis.totalTables ?? 0}`}
              change={`${kpis.availableMenuItems ?? 0} dishes · ${kpis.activeStaff ?? 0} staff`}
            />
          </View>

          {/* 7-Day Trend + Live Order Pipeline */}
          <View style={[styles.panels, compact && styles.panelsCompact]}>
            {(isOwner || isManager) && (
              <SectionCard title="Last 7 Days Revenue & Orders" style={styles.widePanel}>
                <Text style={styles.subCaption}>
                  Daily paid revenue across{' '}
                  {scopeMode === 'all'
                    ? 'all branches (overall)'
                    : activeBranch
                      ? activeBranch.name
                      : 'your branch'}
                </Text>
                <View style={styles.trendChart}>
                  {trend.map((day) => {
                    const pct = Math.max(6, Math.round(((day.revenue || 0) / maxTrendRevenue) * 100));
                    return (
                      <View key={day.date} style={styles.trendCol}>
                        <Text style={styles.trendOrders}>{day.orders > 0 ? day.orders : ''}</Text>
                        <View style={styles.trendTrack}>
                          <View
                            style={[
                              styles.trendBar,
                              {
                                height: `${day.revenue > 0 ? pct : 6}%`,
                                opacity: day.revenue > 0 ? 1 : 0.25,
                              },
                            ]}
                          />
                        </View>
                        <Text style={styles.trendLabel} numberOfLines={1}>
                          {day.label}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </SectionCard>
            )}

            <SectionCard
              title="Live Order Pipeline"
              action="Open Orders"
              onActionPress={() => router.navigate('/orders')}
              style={styles.narrowPanel}
            >
              <View style={styles.pipelineGrid}>
                {PIPELINE_STATUSES.map((s) => {
                  const toneStyle = getToneStyles(s.tone, colors);
                  return (
                    <View key={s.key} style={styles.pipelineItem}>
                      <Text style={styles.pipelineLabel}>{s.label}</Text>
                      <View style={[styles.badge, { backgroundColor: toneStyle.bg }]}>
                        <Text style={[styles.badgeText, { color: toneStyle.fg }]}>
                          {counts[s.key] ?? 0}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </SectionCard>
          </View>

          {/* Top Dishes & Order Type Split */}
          {(isOwner || isManager) && (topDishes.length > 0 || orderTypeSplit.length > 0) && (
            <View style={[styles.panels, compact && styles.panelsCompact]}>
              {topDishes.length > 0 && (
                <SectionCard title="Top Dishes" style={styles.halfPanel}>
                  {topDishes.slice(0, 5).map((dish, idx) => (
                    <View
                      key={dish.name || dish._id || idx}
                      style={[styles.listRow, idx < Math.min(topDishes.length, 5) - 1 && styles.listRowBorder]}
                    >
                      <Text numberOfLines={1} style={styles.listRowTitle}>
                        {dish.name || dish.title || 'Item'}
                      </Text>
                      <Text style={styles.listRowMeta}>
                        {dish.quantity ?? dish.count ?? 0} sold
                        {dish.revenue !== undefined ? ` · ${formatCurrency(dish.revenue)}` : ''}
                      </Text>
                    </View>
                  ))}
                </SectionCard>
              )}

              {orderTypeSplit.length > 0 && (
                <SectionCard title="Order Type Split" style={styles.halfPanel}>
                  {orderTypeSplit.map((entry, idx) => (
                    <View
                      key={entry.type || entry.label || idx}
                      style={[styles.listRow, idx < orderTypeSplit.length - 1 && styles.listRowBorder]}
                    >
                      <Text style={[styles.listRowTitle, { textTransform: 'capitalize' }]}>
                        {entry.label || entry.type || 'Other'}
                      </Text>
                      <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
                        <Text style={[styles.badgeText, { color: colors.accent }]}>
                          {entry.count ?? entry.value ?? 0}
                        </Text>
                      </View>
                    </View>
                  ))}
                </SectionCard>
              )}
            </View>
          )}

          {/* Recent Orders + Quick Access */}
          <View style={[styles.panels, compact && styles.panelsCompact]}>
            <SectionCard
              title="Recent Orders"
              action="View all"
              onActionPress={() => router.navigate('/orders')}
              style={styles.widePanel}
            >
              {recentOrders.length === 0 ? (
                <Text style={styles.emptyText}>No orders yet.</Text>
              ) : (
                recentOrders.map((o, index) => {
                  const statusTone =
                    PIPELINE_STATUSES.find((s) => s.key === o.status)?.tone ?? 'neutral';
                  const toneStyle = getToneStyles(statusTone, colors);
                  const typeLabel =
                    o.orderType === 'takeaway'
                      ? 'Takeaway'
                      : o.orderType === 'delivery'
                        ? 'Delivery'
                        : `Table ${o.tableNumber ?? '—'}`;
                  return (
                    <View
                      key={o.id}
                      style={[styles.orderRow, index < recentOrders.length - 1 && styles.listRowBorder]}
                    >
                      <View style={styles.orderCopy}>
                        <Text numberOfLines={1} style={styles.guest}>
                          {o.orderNumber} · {typeLabel}
                        </Text>
                        <Text numberOfLines={1} style={styles.orderDetail}>
                          {o.customerName || 'Guest'} ·{' '}
                          {new Date(o.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </Text>
                      </View>
                      <View style={styles.orderEnd}>
                        <View style={[styles.badge, { backgroundColor: toneStyle.bg }]}>
                          <Text style={[styles.badgeText, { color: toneStyle.fg, textTransform: 'capitalize' }]}>
                            {o.status}
                          </Text>
                        </View>
                        <Text style={styles.total}>{formatCurrency(o.totalAmount)}</Text>
                      </View>
                    </View>
                  );
                })
              )}
            </SectionCard>

            <SectionCard title="Quick Access" style={styles.narrowPanel}>
              <View style={styles.quickGrid}>
                {quickLinks.map((item) => (
                  <Pressable
                    key={item.path}
                    onPress={() => router.navigate(item.path)}
                    style={styles.quickItem}
                  >
                    <View style={styles.quickIcon}>
                      {item.iconSet === 'mci' ? (
                        <MaterialCommunityIcons name={item.icon} size={18} color={colors.accent} />
                      ) : (
                        <Ionicons name={item.icon} size={18} color={colors.accent} />
                      )}
                    </View>
                    <View style={styles.quickCopy}>
                      <Text numberOfLines={1} style={styles.quickLabel}>
                        {item.label}
                      </Text>
                      <Text numberOfLines={1} style={styles.quickHint}>
                        Open section
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            </SectionCard>
          </View>

          {/* Owner Multi-Branch Overview */}
          {isOwner && scopeMode === 'all' && branches.length > 0 && (
            <SectionCard
              title={`Branches Overview (${branches.length})`}
              action="Manage Branches"
              onActionPress={() => router.navigate('/staff')}
            >
              {branches.map((b, idx) => (
                <View
                  key={b.id}
                  style={[styles.branchRow, idx < branches.length - 1 && styles.listRowBorder]}
                >
                  <View style={styles.branchInfo}>
                    <View style={styles.branchTitleRow}>
                      <Text style={styles.branchName}>{b.name}</Text>
                      {b.isMainBranch && (
                        <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
                          <Text style={[styles.badgeText, { color: colors.accent }]}>Main</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.branchMeta}>
                      {b.tableCount} tables · {b.menuItemCount} dishes · {b.staffCount} staff ·{' '}
                      {b.todayOrders} orders today · {formatCurrency(b.todayRevenue)}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setScopeMode('branch');
                      setBranchId(b.id);
                    }}
                    style={styles.viewBranchBtn}
                  >
                    <Text style={styles.viewBranchText}>View Branch</Text>
                  </Pressable>
                </View>
              ))}
            </SectionCard>
          )}
        </View>
      )}
    </View>
  );
}

function makeStyles(colors) {
  return StyleSheet.create({
    sections: { gap: 16 },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    takeOrderBtn: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.sm,
      backgroundColor: colors.accent,
    },
    takeOrderBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    refreshBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    refreshBtnDisabled: { opacity: 0.6 },
    refreshText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    scopeSection: { gap: 10, marginBottom: 16 },
    scopeTabs: {
      flexDirection: 'row',
      alignSelf: 'flex-start',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.sm,
      padding: 3,
      gap: 4,
    },
    scopeTab: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
    scopeTabActive: { backgroundColor: colors.accent },
    scopeTabText: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
    scopeTabTextActive: { color: '#FFFFFF' },
    branchChips: { gap: 8, paddingVertical: 2 },
    branchChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    branchChipActive: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
    branchChipText: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
    branchChipTextActive: { color: colors.accent, fontWeight: '700' },
    errorText: { color: colors.danger, fontSize: 13, marginBottom: 12 },
    retryBtn: {
      alignSelf: 'flex-start',
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: radius.sm,
      backgroundColor: colors.accent,
    },
    retryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
    stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    panels: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 16 },
    panelsCompact: { flexDirection: 'column' },
    widePanel: { flex: 1.4, flexBasis: 340, width: '100%' },
    narrowPanel: { flex: 1, flexBasis: 260, width: '100%' },
    halfPanel: { flex: 1, flexBasis: 280, width: '100%' },
    subCaption: { color: colors.textMuted, fontSize: 11, marginBottom: 12 },
    trendChart: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 150, paddingTop: 12 },
    trendCol: { flex: 1, alignItems: 'center', gap: 5 },
    trendOrders: { color: colors.textMuted, fontSize: 10, fontWeight: '600', height: 14 },
    trendTrack: {
      width: '100%',
      height: 100,
      borderRadius: 8,
      backgroundColor: colors.surfaceMuted,
      padding: 3,
      justifyContent: 'flex-end',
    },
    trendBar: { width: '100%', borderRadius: 6, backgroundColor: colors.accent },
    trendLabel: { color: colors.textMuted, fontSize: 10, fontWeight: '600' },
    pipelineGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    pipelineItem: {
      flexGrow: 1,
      flexBasis: '45%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 11,
      paddingVertical: 10,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
    },
    pipelineLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
    badge: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
    badgeText: { fontSize: 10, fontWeight: '800' },
    listRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingVertical: 10,
    },
    listRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
    listRowTitle: { color: colors.text, fontSize: 12, fontWeight: '700', flex: 1 },
    listRowMeta: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
    emptyText: { color: colors.textMuted, fontSize: 12, textAlign: 'center', paddingVertical: 18 },
    orderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingVertical: 11 },
    orderCopy: { flex: 1, minWidth: 0 },
    guest: { color: colors.text, fontSize: 12, fontWeight: '700' },
    orderDetail: { color: colors.textMuted, fontSize: 11, marginTop: 3 },
    orderEnd: { alignItems: 'flex-end', gap: 4 },
    total: { color: colors.text, fontSize: 12, fontWeight: '800' },
    quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    quickItem: {
      flexGrow: 1,
      flexBasis: '46%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 10,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
    },
    quickIcon: {
      width: 34,
      height: 34,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    quickCopy: { flex: 1, minWidth: 0 },
    quickLabel: { color: colors.text, fontSize: 12, fontWeight: '700' },
    quickHint: { color: colors.textMuted, fontSize: 10, marginTop: 1 },
    branchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      paddingVertical: 12,
    },
    branchInfo: { flex: 1, minWidth: 0 },
    branchTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    branchName: { color: colors.text, fontSize: 13, fontWeight: '700' },
    branchMeta: { color: colors.textMuted, fontSize: 11, marginTop: 3 },
    viewBranchBtn: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
    },
    viewBranchText: { color: colors.text, fontSize: 11, fontWeight: '700' },
  });
}
