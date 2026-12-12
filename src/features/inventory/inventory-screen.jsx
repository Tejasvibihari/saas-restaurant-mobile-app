import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PageHeader } from '../../components/page-header';
import { ConfirmationModal } from '../../components/ui/FeedbackDialogs';
import { Btn, Chip, ChipRow, Input, Notice } from '../../components/ui/controls';
import { useAuth } from '../../features/auth/AuthProvider';
import { inventoryApi } from '../../services/api';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';
import { categoryEmoji, formatCurrency } from './inventory-config';
import { Card, EmptyState, LoadingBlock, StatTile } from './components/inventory-shared';
import { StockItemCard } from './components/stock-item-card';
import { StockMoveSheet } from './components/stock-move-sheet';
import { ItemFormSheet } from './components/item-form-sheet';
import { QuickAddSheet } from './components/quick-add-sheet';
import { AutoLinkSheet, LinkDishesSheet } from './components/link-sheets';
import { DishCostPanel, HistoryPanel, ShoppingListPanel, StockCountPanel } from './components/inventory-panels';
import { StaffCashPanel } from './components/staff-cash-panel';

const TYPE_FILTERS = [
  { id: 'all', title: 'All types' },
  { id: 'ingredient', title: 'Ingredients' },
  { id: 'packaged', title: 'Packed items' },
  { id: 'supply', title: 'Supplies' },
];

function attentionRank(item) {
  if (item.isOutOfStock) return 0;
  if (item.isLowStock) return 1;
  if (item.isExpired) return 2;
  if (item.daysLeft !== null && item.daysLeft !== undefined && item.daysLeft <= 3) return 3;
  return 4;
}

/** Turns the menuSync result from the server into a short human message. */
function describeMenuSync(menuSync) {
  if (!menuSync) return '';
  const parts = [];
  if (menuSync.hidden?.length) parts.push(`${menuSync.hidden.map((h) => h.dish).join(', ')} hidden from menu (out of stock)`);
  if (menuSync.shown?.length) parts.push(`${menuSync.shown.map((h) => h.dish).join(', ')} back on the menu`);
  return parts.join(' · ');
}

export function InventoryScreen() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const isOwner = user?.userType === 'admin' || (!user?.userType && user?.role === 'admin');
  const perms = Array.isArray(user?.permissions) ? user.permissions : [];
  const canUpdate = isOwner || user?.userType === 'branch_manager' || perms.includes('*') || perms.includes('inventory.update');

  // ── data (web: useInventory) ──
  const [branchId, setBranchId] = useState('');
  const [overview, setOverview] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState(null);
  const noticeTimer = useRef(null);
  const branchParam = useMemo(() => (isOwner && branchId ? { branchId } : {}), [branchId, isOwner]);

  const reload = useCallback(async () => {
    try {
      const data = await inventoryApi.overview(isOwner && branchId ? { branchId } : {});
      setOverview(data);
      setStatus('ready');
      setLoadError('');
    } catch (err) {
      setLoadError(err?.message || "Couldn't load stock.");
      setStatus((s) => (s === 'ready' ? 'ready' : 'error'));
    }
  }, [branchId, isOwner]);

  useEffect(() => {
    const t = setTimeout(() => reload(), 0);
    return () => clearTimeout(t);
  }, [reload]);

  // Orders deduct stock in the background – refresh quietly every minute while the app is in front.
  useEffect(() => {
    const id = setInterval(() => {
      if (AppState.currentState === 'active') reload();
    }, 60_000);
    return () => clearInterval(id);
  }, [reload]);

  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const flash = useCallback((text, tone = 'success') => {
    clearTimeout(noticeTimer.current);
    setNotice({ text, tone });
    noticeTimer.current = setTimeout(() => setNotice(null), 5000);
  }, []);

  // ── page state ──
  const [tab, setTab] = useState('stock');
  const [refreshKey, setRefreshKey] = useState(0);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [needsOnly, setNeedsOnly] = useState(false);
  const [pendingCash, setPendingCash] = useState(0);
  const [historyItem, setHistoryItem] = useState(null);
  const [itemModal, setItemModal] = useState({ open: false, item: null });
  const [moveModal, setMoveModal] = useState({ open: false, item: null, type: 'restock' });
  const [linkItem, setLinkItem] = useState(null);
  const [autoLinkOpen, setAutoLinkOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const allItems = useMemo(() => overview?.items ?? [], [overview]);
  const summary = overview?.summary ?? {};
  const branches = overview?.branches ?? [];
  const activeBranchId = branchId || overview?.branch?.id || '';

  /** Every successful change: show message, refresh data, refresh side panels. */
  const afterChange = useCallback(
    (message, menuSync) => {
      const extra = describeMenuSync(menuSync);
      flash(extra ? `${message} ${extra}.` : message, 'success');
      setRefreshKey((k) => k + 1);
      reload();
    },
    [flash, reload],
  );

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems
      .filter((i) => category === 'all' || i.category === category)
      .filter((i) => typeFilter === 'all' || i.itemType === typeFilter)
      .filter((i) => !needsOnly || attentionRank(i) < 4)
      .filter(
        (i) =>
          !q ||
          i.name.toLowerCase().includes(q) ||
          String(i.category || '').toLowerCase().includes(q) ||
          (i.supplierName || '').toLowerCase().includes(q),
      )
      .sort((a, b) => attentionRank(a) - attentionRank(b) || a.name.localeCompare(b.name));
  }, [allItems, category, needsOnly, search, typeFilter]);

  const usedCategories = useMemo(() => {
    const counts = new Map();
    for (const i of allItems) counts.set(i.category, (counts.get(i.category) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [allItems]);

  const needToBuy = (summary.lowStockCount ?? 0) + (summary.outOfStockCount ?? 0);

  const confirmDelete = async () => {
    const item = deleteTarget;
    setDeleteTarget(null);
    if (!item) return;
    try {
      await inventoryApi.deleteItem(item.id);
      afterChange(`“${item.name}” removed.`);
    } catch (err) {
      flash(err?.message || "Couldn't remove item.", 'error');
    }
  };

  const tabs = [
    { id: 'stock', label: 'My stock', icon: 'cube-outline', count: allItems.length },
    { id: 'buy', label: 'To buy', icon: 'cart-outline', count: needToBuy + (summary.runningOutSoonCount ?? 0), tone: 'warning' },
    { id: 'count', label: 'Daily count', icon: 'clipboard-outline' },
    { id: 'cost', label: 'Dish cost', icon: 'restaurant-outline' },
    { id: 'history', label: 'History', icon: 'time-outline' },
    { id: 'cash', label: 'Staff cash', icon: 'person-outline', count: pendingCash > 0 ? formatCurrency(pendingCash) : undefined, tone: 'warning' },
  ];

  return (
    <View>
      <PageHeader
        eyebrow="OPERATIONS · STOCK"
        title="Stock"
        description="See what you have, what is running out and what to buy. Orders reduce stock automatically."
        action={
          canUpdate ? (
            <View style={styles.headerActions}>
              <Btn size="sm" variant="secondary" icon="sparkles-outline" title="Quick add" onPress={() => setQuickAddOpen(true)} />
              <Btn size="sm" icon="add" title="Add item" onPress={() => setItemModal({ open: true, item: null })} />
            </View>
          ) : null
        }
      />

      <View style={styles.sections}>
        {isOwner && branches.length > 1 ? (
          <ChipRow>
            {branches.map((b) => (
              <Chip
                key={b.id}
                icon="storefront-outline"
                label={b.name}
                active={activeBranchId === b.id}
                onPress={() => {
                  setBranchId(b.id);
                  setHistoryItem(null);
                  setStatus('loading');
                }}
              />
            ))}
          </ChipRow>
        ) : null}

        {notice ? (
          <Notice tone={notice.tone} onClose={() => setNotice(null)}>
            {notice.text}
          </Notice>
        ) : null}

        {status === 'loading' && !overview ? (
          <Card>
            <LoadingBlock label="Loading stock…" />
          </Card>
        ) : status === 'error' && !overview ? (
          <Card>
            <EmptyState icon="alert-circle-outline" title="Couldn't load stock" action={<Btn variant="secondary" title="Try again" onPress={reload} />}>
              {loadError}
            </EmptyState>
          </Card>
        ) : (
          <>
            {/* Summary */}
            <View style={styles.tiles}>
              <StatTile label="Items tracked" value={String(summary.totalItems ?? 0)} sub={overview?.branch?.name} />
              <StatTile
                label="Need to buy"
                value={String(needToBuy)}
                valueColor={needToBuy > 0 ? colors.warning : colors.success}
                sub={`${summary.outOfStockCount ? `${summary.outOfStockCount} finished · ` : ''}Tap for list`}
                onPress={() => setTab('buy')}
              />
              <StatTile label="Stock value" value={formatCurrency(summary.totalStockValue)} sub="At your buying price" />
              <StatTile
                label="Auto-reducing with orders"
                value={`${summary.linkedCount ?? 0} / ${summary.totalItems ?? 0}`}
                valueColor={colors.accent}
                sub={canUpdate ? 'Tap to smart-link more' : 'Items linked to menu'}
                onPress={canUpdate ? () => setAutoLinkOpen(true) : undefined}
              />
            </View>

            {/* Helpful nudges */}
            {canUpdate && (summary.unlinkedPackagedCount ?? 0) > 0 ? (
              <Notice tone="info" action={<Btn size="sm" variant="soft" icon="link-outline" title="Smart link now" style={{ alignSelf: 'flex-start' }} onPress={() => setAutoLinkOpen(true)} />}>
                {`${summary.unlinkedPackagedCount} packed item${summary.unlinkedPackagedCount > 1 ? 's are' : ' is'} not linked to the menu yet, so sales won't reduce ${summary.unlinkedPackagedCount > 1 ? 'them' : 'it'}.`}
              </Notice>
            ) : null}
            {(summary.expiringCount ?? 0) > 0 ? (
              <Notice tone="warning">{`${summary.expiringCount} item${summary.expiringCount > 1 ? 's' : ''} expired or expiring within 3 days. Use them first.`}</Notice>
            ) : null}

            {/* Tabs */}
            <ChipRow>
              {tabs.map((t) => {
                const active = tab === t.id;
                return (
                  <Pressable
                    key={t.id}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => setTab(t.id)}
                    style={[styles.tab, active && styles.tabActive]}
                  >
                    <Ionicons name={t.icon} size={15} color={active ? '#FFFFFF' : colors.textMuted} />
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
                    {t.count !== undefined && t.count !== 0 ? (
                      <View style={[styles.tabCount, { backgroundColor: active ? 'rgba(255,255,255,0.25)' : t.tone === 'warning' ? colors.warningSoft : colors.surfaceMuted }]}>
                        <Text style={{ fontSize: 10, fontWeight: '800', color: active ? '#FFFFFF' : t.tone === 'warning' ? colors.warning : colors.textMuted }}>{t.count}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </ChipRow>

            {tab === 'stock' ? (
              allItems.length === 0 ? (
                <Card style={{ gap: 14 }}>
                  <View style={{ alignItems: 'center', gap: 4 }}>
                    <Text style={styles.setupTitle}>{"Let's set up your stock"}</Text>
                    <Text style={styles.mutedCenter}>Three simple steps. After that, the app does the counting for you.</Text>
                  </View>
                  {[
                    { n: 1, title: 'Add your items', text: 'Tap Quick add for common items, or Add item for anything else.' },
                    { n: 2, title: 'Link to menu', text: 'Tell us which dish uses which item. Packed drinks link in one tap.' },
                    { n: 3, title: 'Relax', text: 'Every order reduces stock. You get alerts and a shopping list.' },
                  ].map((s) => (
                    <View key={s.n} style={styles.setupStep}>
                      <View style={styles.stepNum}>
                        <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>{s.n}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{s.title}</Text>
                        <Text style={{ color: colors.textMuted, fontSize: 12 }}>{s.text}</Text>
                      </View>
                    </View>
                  ))}
                  {canUpdate ? (
                    <View style={styles.headerActions}>
                      <Btn variant="secondary" icon="sparkles-outline" title="Quick add common items" onPress={() => setQuickAddOpen(true)} />
                      <Btn icon="add" title="Add my first item" onPress={() => setItemModal({ open: true, item: null })} />
                    </View>
                  ) : null}
                </Card>
              ) : (
                <View style={{ gap: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Input style={{ flex: 1 }} value={search} onChangeText={setSearch} placeholder="Search items or supplier…" />
                    <Chip icon="alert-circle-outline" label="Needs attention" tone="warning" active={needsOnly} onPress={() => setNeedsOnly((v) => !v)} />
                  </View>
                  <ChipRow>
                    {TYPE_FILTERS.map((t) => (
                      <Chip key={t.id} label={t.title} active={typeFilter === t.id} onPress={() => setTypeFilter(t.id)} />
                    ))}
                  </ChipRow>
                  <ChipRow>
                    {[['all', allItems.length], ...usedCategories].map(([c, count]) => (
                      <Chip
                        key={c}
                        label={`${c === 'all' ? 'All categories' : `${categoryEmoji(c)} ${c}`}  ${count}`}
                        active={category === c}
                        onPress={() => setCategory(c)}
                      />
                    ))}
                  </ChipRow>
                  {items.length === 0 ? (
                    <Card>
                      <EmptyState icon="search-outline" title="No items match">
                        Try another search or clear the filters.
                      </EmptyState>
                    </Card>
                  ) : (
                    <View style={styles.grid}>
                      {items.map((item) => (
                        <StockItemCard
                          key={item.id}
                          item={item}
                          canUpdate={canUpdate}
                          onMove={(type) => setMoveModal({ open: true, item, type })}
                          onEdit={() => setItemModal({ open: true, item })}
                          onLink={() => setLinkItem(item)}
                          onDelete={() => setDeleteTarget(item)}
                          onHistory={() => {
                            setHistoryItem(item);
                            setTab('history');
                          }}
                        />
                      ))}
                    </View>
                  )}
                </View>
              )
            ) : null}

            {tab === 'buy' ? <ShoppingListPanel branchParam={branchParam} canUpdate={canUpdate} refreshKey={refreshKey} onChanged={afterChange} /> : null}
            {tab === 'count' ? <StockCountPanel items={allItems} canUpdate={canUpdate} onChanged={afterChange} /> : null}
            {tab === 'cost' ? <DishCostPanel branchParam={branchParam} refreshKey={refreshKey} /> : null}
            {tab === 'history' ? (
              <HistoryPanel branchParam={branchParam} refreshKey={refreshKey} focusItem={historyItem} onClearFocus={() => setHistoryItem(null)} />
            ) : null}
            {/* Staff cash stays mounted so the tab badge shows the pending amount. */}
            <View style={tab === 'cash' ? null : styles.hidden}>
              <StaffCashPanel branchParam={branchParam} canUpdate={canUpdate} onPendingChange={setPendingCash} />
            </View>
          </>
        )}
      </View>

      <ItemFormSheet
        visible={itemModal.open}
        item={itemModal.item}
        categories={overview?.categories}
        branchParam={branchParam}
        onClose={() => setItemModal({ open: false, item: null })}
        onSaved={(message, meta) => {
          setItemModal({ open: false, item: null });
          afterChange(meta?.isNew && meta.itemType !== 'supply' ? `${message} Tip: use “⋯ → Link to menu dishes” so orders reduce it automatically.` : message);
        }}
      />
      <StockMoveSheet
        visible={moveModal.open}
        item={moveModal.item}
        type={moveModal.type}
        onClose={() => setMoveModal({ open: false, item: null, type: 'restock' })}
        onSaved={(message, menuSync) => {
          setMoveModal({ open: false, item: null, type: 'restock' });
          afterChange(message, menuSync);
        }}
      />
      <LinkDishesSheet
        visible={Boolean(linkItem)}
        item={linkItem}
        onClose={() => setLinkItem(null)}
        onSaved={(message, menuSync) => {
          setLinkItem(null);
          afterChange(message, menuSync);
        }}
      />
      <AutoLinkSheet
        visible={autoLinkOpen}
        branchParam={branchParam}
        onClose={() => setAutoLinkOpen(false)}
        onSaved={(message, menuSync) => {
          setAutoLinkOpen(false);
          afterChange(message, menuSync);
        }}
      />
      <QuickAddSheet
        visible={quickAddOpen}
        existingNames={allItems.map((i) => i.name)}
        branchParam={branchParam}
        onClose={() => setQuickAddOpen(false)}
        onSaved={(message) => {
          setQuickAddOpen(false);
          afterChange(message);
        }}
      />
      <ConfirmationModal
        visible={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title={deleteTarget ? `Remove “${deleteTarget.name}”?` : ''}
        message={
          deleteTarget?.linkedDishCount > 0
            ? `It will also be unlinked from ${deleteTarget.linkedDishCount} dish(es). Past history is kept for reports.`
            : 'It will disappear from your stock list. Past history is kept for reports.'
        }
        confirmLabel="Remove"
        destructive
      />
    </View>
  );
}

function createStyles(colors) {
  return StyleSheet.create({
    sections: { gap: 14 },
    headerActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    tab: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, paddingVertical: 9, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
    tabActive: { backgroundColor: colors.accent, borderColor: colors.accent },
    tabText: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
    tabTextActive: { color: '#FFFFFF' },
    tabCount: { borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 1 },
    hidden: { display: 'none' },
    setupTitle: { color: colors.text, fontSize: 17, fontWeight: '800', textAlign: 'center' },
    mutedCenter: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
    setupStep: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted },
    stepNum: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  });
}
