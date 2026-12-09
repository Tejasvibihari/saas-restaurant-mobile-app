import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { AppModal, DialogButton } from '../../components/ui/AppModal';
import { Spinner } from '../../components/ui/Spinner';
import { canAccessPath } from '../../config/navigation';
import { useAuth } from '../../features/auth/AuthProvider';
import { ordersApi } from '../../services/api';
import { subscribeOrderUpdates } from '../../services/notifications/order-notifications';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';

function formatCurrency(val) {
  const n = Number(val) || 0;
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function TableStatusScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();
  const canTakeOrder = canAccessPath(user, '/take-order');
  const perms = Array.isArray(user?.permissions) ? user.permissions : [];
  const canSettleBill =
    user?.userType === 'admin' ||
    user?.userType === 'branch_manager' ||
    (!user?.userType && user?.role === 'admin') ||
    perms.includes('*') ||
    perms.includes('billing.collect') ||
    perms.includes('orders.update_status');
  const [settling, setSettling] = useState(false);
  const [settleError, setSettleError] = useState('');

  const [branchId, setBranchId] = useState('');
  const [context, setContext] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all'); // all | available | occupied
  const [selectedTable, setSelectedTable] = useState(null);

  const loadTables = useCallback(
    async (targetBranchId = branchId) => {
      setError('');
      try {
        const res = await ordersApi.posContext(targetBranchId || undefined);
        setContext(res);
        if (!targetBranchId && res?.selectedBranch?.id) {
          setBranchId(res.selectedBranch.id);
        }
      } catch (err) {
        setError(err?.message || "Couldn't load table status.");
      } finally {
        setLoading(false);
      }
    },
    [branchId],
  );

  useEffect(() => {
    const t = setTimeout(() => loadTables(), 0);
    const timer = setInterval(() => loadTables(), 4000);
    const unsub = subscribeOrderUpdates(() => loadTables());
    return () => {
      clearTimeout(t);
      clearInterval(timer);
      unsub();
    };
  }, [loadTables]);

  const branches = context?.branches ?? [];
  const availableTables = useMemo(() => context?.availableTables ?? [], [context]);
  const occupiedTables = useMemo(() => context?.occupiedTables ?? [], [context]);

  const visibleOccupied = filter === 'available' ? [] : occupiedTables;
  const visibleAvailable = filter === 'occupied' ? [] : availableTables;

  const styles = makeStyles(colors);

  return (
    <View>
      <PageHeader
        eyebrow="FLOOR · LIVE STATUS"
        title="Table Status"
        description="View vacant and occupied tables. Tap an occupied table to see ordered items, status, and amount."
        action={
          <View style={styles.headerActions}>
            <Pressable onPress={() => router.navigate('/table')} style={styles.secondaryBtn}>
              <Ionicons name="qr-code-outline" size={15} color={colors.text} />
              <Text style={styles.secondaryBtnText}>QR Codes</Text>
            </Pressable>
            <Pressable onPress={() => loadTables()} style={styles.secondaryBtn}>
              <Ionicons name="refresh-outline" size={15} color={colors.text} />
            </Pressable>
          </View>
        }
      />

      {branches.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow} style={styles.chipScroll}>
          {branches.map((b) => {
            const active = branchId === b.id;
            return (
              <Pressable
                key={b.id}
                onPress={() => {
                  setBranchId(b.id);
                  loadTables(b.id);
                }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {b.name}
                  {b.isMainBranch ? ' (Main)' : ''}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow} style={styles.chipScroll}>
        {[
          { id: 'all', label: `All (${availableTables.length + occupiedTables.length})` },
          { id: 'occupied', label: `Occupied (${occupiedTables.length})` },
          { id: 'available', label: `Vacant (${availableTables.length})` },
        ].map((tab) => {
          const active = filter === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setFilter(tab.id)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading && !context ? (
        <SectionCard>
          <Spinner size="large" label="Loading tables…" />
        </SectionCard>
      ) : error && !context ? (
        <SectionCard title="Couldn't load tables">
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={() => loadTables()} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Retry</Text>
          </Pressable>
        </SectionCard>
      ) : (
        <View style={styles.sections}>
          {visibleOccupied.length > 0 && (
            <SectionCard title={`Occupied Tables (${occupiedTables.length})`}>
              <View style={styles.tableGrid}>
                {visibleOccupied.map((table) => (
                  <Pressable
                    key={table.id}
                    onPress={() => setSelectedTable(table)}
                    style={[styles.tableCard, styles.occupiedCard]}
                  >
                    <View style={styles.tableTop}>
                      <View style={styles.tableNameRow}>
                        <MaterialCommunityIcons name="table-furniture" size={16} color={colors.warning} />
                        <Text style={styles.tableTitle}>Table {table.tableNumber}</Text>
                      </View>
                      <View style={[styles.badge, { backgroundColor: colors.warningSoft }]}>
                        <Text style={[styles.badgeText, { color: colors.warning }]}>
                          {table.activeOrder?.status}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.orderNum}>
                      {table.activeOrder?.orderNumber} · {formatCurrency(table.activeOrder?.totalAmount)}
                    </Text>
                    <Text style={styles.tableMeta}>
                      {table.activeOrder?.itemCount} items · {table.activeOrder?.customerName || 'Walk-in Guest'}
                    </Text>
                    <Text style={styles.linkText}>View ordered items →</Text>
                  </Pressable>
                ))}
              </View>
            </SectionCard>
          )}

          {visibleAvailable.length > 0 && (
            <SectionCard title={`Vacant Tables (${availableTables.length})`}>
              <View style={styles.tableGrid}>
                {visibleAvailable.map((table) => (
                  <Pressable
                    key={table.id}
                    onPress={() => canTakeOrder && router.navigate('/take-order')}
                    style={styles.tableCard}
                  >
                    <View style={styles.tableTop}>
                      <View style={styles.tableNameRow}>
                        <MaterialCommunityIcons name="table-furniture" size={16} color={colors.success} />
                        <Text style={styles.tableTitle}>Table {table.tableNumber}</Text>
                      </View>
                      <View style={[styles.dot, { backgroundColor: colors.success }]} />
                    </View>
                    <Text style={styles.tableMeta}>
                      {table.area} · {table.capacity} seats
                    </Text>
                    {canTakeOrder ? <Text style={styles.linkText}>+ Take order →</Text> : null}
                  </Pressable>
                ))}
              </View>
            </SectionCard>
          )}
        </View>
      )}

      {/* Occupied Table Order Details Modal */}
      <AppModal
        visible={Boolean(selectedTable?.activeOrder)}
        onClose={() => setSelectedTable(null)}
        title={`Table ${selectedTable?.tableNumber || ''} · ${selectedTable?.activeOrder?.orderNumber || ''}`}
        description={`${selectedTable?.activeOrder?.customerName || 'Walk-in Guest'} · Status: ${(selectedTable?.activeOrder?.status || '').toUpperCase()}`}
        actions={
          <>
            <DialogButton title="Close" variant="secondary" onPress={() => setSelectedTable(null)} />
            {canSettleBill && selectedTable?.activeOrder?.id && (
              <DialogButton
                title={settling ? 'Settling…' : 'Bill Settle'}
                onPress={async () => {
                  const ord = selectedTable.activeOrder;
                  setSettling(true);
                  try {
                    setSettleError('');
                    await ordersApi.updateStatus(ord.id, {
                      status: 'completed',
                      markPaid: ord.paymentMode === 'pay_at_desk' || ord.paymentStatus !== 'paid',
                    });
                    setSelectedTable(null);
                    loadTables();
                  } catch (err) {
                    setSettleError(err?.message || "Couldn't settle bill.");
                  } finally {
                    setSettling(false);
                  }
                }}
              />
            )}
            {canTakeOrder && (
              <DialogButton
                title="+ Add Items"
                onPress={() => {
                  setSelectedTable(null);
                  router.navigate('/take-order');
                }}
              />
            )}
          </>
        }
      >
        {selectedTable?.activeOrder ? (
          <View style={{ gap: 12 }}>
            {settleError ? <Text style={styles.errorText}>{settleError}</Text> : null}
            <ScrollView style={{ maxHeight: 260 }}>
              <View style={styles.modalItems}>
                {(selectedTable.activeOrder.items ?? []).map((it, idx) => (
                  <View key={idx} style={styles.modalItemRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.modalItemName}>
                        {it.quantity}x {it.name}
                        {it.variantName ? ` (${it.variantName})` : ''}
                      </Text>
                      {it.customizations?.length > 0 && (
                        <Text style={styles.modalItemMeta}>
                          {it.customizations
                            .map((g) => `${g.groupName}: ${(g.optionNames || []).join(', ')}`)
                            .join(' · ')}
                        </Text>
                      )}
                      {it.notes ? <Text style={styles.modalItemMeta}>Note: {it.notes}</Text> : null}
                    </View>
                    <Text style={styles.modalItemPrice}>{formatCurrency(it.lineTotal)}</Text>
                  </View>
                ))}
              </View>
            </ScrollView>
            <View style={styles.modalTotalRow}>
              <Text style={styles.modalTotalLabel}>Order Amount</Text>
              <Text style={styles.modalTotalValue}>
                {formatCurrency(selectedTable.activeOrder.totalAmount)}
              </Text>
            </View>
          </View>
        ) : null}
      </AppModal>
    </View>
  );
}

function makeStyles(colors) {
  return StyleSheet.create({
    sections: { gap: 16 },
    headerActions: { flexDirection: 'row', gap: 8 },
    secondaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 11,
      paddingVertical: 8,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    secondaryBtnText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    primaryBtn: {
      alignSelf: 'flex-start',
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: radius.sm,
      backgroundColor: colors.accent,
    },
    primaryBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    chipScroll: { marginBottom: 12 },
    chipRow: { gap: 8, paddingVertical: 2 },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    chipActive: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
    chipText: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
    chipTextActive: { color: colors.accent, fontWeight: '700' },
    errorText: { color: colors.danger, fontSize: 12, fontWeight: '700', marginBottom: 10 },
    tableGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    tableCard: {
      flexGrow: 1,
      flexBasis: '46%',
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
      padding: 13,
      gap: 4,
    },
    occupiedCard: { borderColor: colors.warning, backgroundColor: colors.warningSoft },
    tableTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
    tableNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    tableTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
    dot: { width: 9, height: 9, borderRadius: 5 },
    orderNum: { color: colors.text, fontSize: 12, fontWeight: '700', marginTop: 2 },
    tableMeta: { color: colors.textMuted, fontSize: 11 },
    linkText: { color: colors.accent, fontSize: 11, fontWeight: '700', marginTop: 4 },
    badge: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
    badgeText: { fontSize: 10, fontWeight: '800', textTransform: 'capitalize' },
    modalItems: {
      gap: 10,
      padding: 12,
      borderRadius: radius.sm,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
    },
    modalItemRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
    modalItemName: { color: colors.text, fontSize: 12, fontWeight: '700' },
    modalItemMeta: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
    modalItemPrice: { color: colors.text, fontSize: 12, fontWeight: '800' },
    modalTotalRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 10,
    },
    modalTotalLabel: { color: colors.text, fontSize: 13, fontWeight: '700' },
    modalTotalValue: { color: colors.text, fontSize: 15, fontWeight: '800' },
  });
}
