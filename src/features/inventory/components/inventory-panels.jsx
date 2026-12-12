import { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, Share, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Badge, Btn, Checkbox, Chip, ChipRow, Input, Notice } from '../../../components/ui/controls';
import { inventoryApi } from '../../../services/api';
import { useTheme } from '../../../theme/ThemeProvider';
import { ACTIVITY_LABELS, formatCurrency, formatQty, unitLabel } from '../inventory-config';
import { Card, EmptyState, ItemAvatar, LoadingBlock, StatTile, toneOf } from './inventory-shared';

/* ───────────────────────── Shopping list ───────────────────────── */

function buildMessage(branchName, supplier) {
  const lines = supplier.rows.map((r) => `• ${r.name} — ${formatQty(r.qty)} ${unitLabel(r.unit)}`);
  return `Order for ${branchName || 'our restaurant'}:\n${lines.join('\n')}\n\nThank you.`;
}

/**
 * Auto-made shopping list: everything that is finished, low, or will finish in ~3 days,
 * with a suggested amount. Edit amounts, share with the supplier, then tap “I bought these”.
 */
export function ShoppingListPanel({ branchParam, canUpdate, refreshKey, onChanged }) {
  const { colors } = useTheme();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [qty, setQty] = useState({});
  const [checked, setChecked] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const branchKey = branchParam?.branchId;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await inventoryApi.shoppingList(branchKey ? { branchId: branchKey } : {});
      const items = res?.items ?? [];
      setData(res);
      setQty(Object.fromEntries(items.map((i) => [i.id, String(i.suggestedBuy || '')])));
      setChecked(new Set(items.map((i) => i.id)));
      setError('');
    } catch (err) {
      setError(err?.message || "Couldn't load shopping list.");
    } finally {
      setLoading(false);
    }
  }, [branchKey]);

  useEffect(() => {
    const t = setTimeout(() => load(), 0);
    return () => clearTimeout(t);
  }, [load, refreshKey]);

  const suppliers = useMemo(
    () =>
      (data?.suppliers ?? []).map((s) => ({
        ...s,
        rows: (s.items ?? [])
          .filter((i) => checked.has(i.id) && Number(qty[i.id]) > 0)
          .map((i) => ({ name: i.name, qty: Number(qty[i.id]), unit: i.unit })),
      })),
    [checked, data, qty],
  );

  const selectedTotal = useMemo(
    () =>
      (data?.items ?? [])
        .filter((i) => checked.has(i.id))
        .reduce((s, i) => s + (Number(qty[i.id]) || 0) * (i.costPerUnit || 0), 0),
    [checked, data, qty],
  );

  const shareList = async (supplier) => {
    try {
      await Share.share({ message: buildMessage(data?.branch?.name, supplier) });
    } catch {
      setError("Couldn't open the share sheet.");
    }
  };

  const openWhatsapp = async (supplier) => {
    const phone = String(supplier.supplierPhone || '').replace(/\D/g, '');
    const intl = phone.length === 10 ? `91${phone}` : phone;
    const text = encodeURIComponent(buildMessage(data?.branch?.name, supplier));
    const url = intl ? `https://wa.me/${intl}?text=${text}` : `https://wa.me/?text=${text}`;
    try {
      await Linking.openURL(url);
    } catch {
      setError("Couldn't open WhatsApp.");
    }
  };

  const markBought = async () => {
    const items = (data?.items ?? [])
      .filter((i) => checked.has(i.id) && Number(qty[i.id]) > 0)
      .map((i) => ({ id: i.id, quantity: Number(qty[i.id]) }));
    if (items.length === 0) {
      setError('Tick the items you bought and enter how much.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await inventoryApi.bulkRestock({ items, note: 'Bought from shopping list' });
      const updated = res?.updated?.length ?? items.length;
      onChanged?.(`${updated} item${updated === 1 ? '' : 's'} added to stock.`, res?.menuSync);
    } catch (err) {
      setError(err?.message || "Couldn't update stock.");
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) return <Card><LoadingBlock label="Making your shopping list…" /></Card>;

  if (!data || (data.items ?? []).length === 0) {
    return (
      <Card>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <EmptyState icon="cart-outline" title="Nothing to buy right now">
          Items appear here automatically when they finish, fall below their alert level, or will finish within about 3 days at your current sales.
        </EmptyState>
      </Card>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      {error ? <Notice tone="error" onClose={() => setError('')}>{error}</Notice> : null}
      <Card style={{ gap: 10 }}>
        <Text style={{ color: colors.textMuted, fontSize: 13 }}>
          {data.totalItems} item{data.totalItems === 1 ? '' : 's'} to buy · approx.{' '}
          <Text style={{ color: colors.text, fontWeight: '800' }}>{formatCurrency(selectedTotal)}</Text>
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 11 }}>Amounts are suggestions based on your usage. Change them if needed.</Text>
        {canUpdate ? <Btn title="I bought the ticked items" icon="checkmark" onPress={markBought} loading={saving} /> : null}
      </Card>

      {(data.suppliers ?? []).map((group, gi) => {
        const supplier = suppliers[gi];
        const empty = !supplier || supplier.rows.length === 0;
        return (
          <Card key={group.supplierName} padded={false}>
            <View style={{ padding: 14, gap: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <View>
                <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{group.supplierName}</Text>
                {group.supplierPhone ? <Text style={{ color: colors.textMuted, fontSize: 11 }}>{group.supplierPhone}</Text> : null}
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Btn size="sm" variant="secondary" icon="share-outline" title="Share list" disabled={empty} onPress={() => shareList(supplier)} />
                <Btn size="sm" variant="secondary" icon="logo-whatsapp" title="WhatsApp" disabled={empty} onPress={() => openWhatsapp(supplier)} />
              </View>
            </View>
            {(group.items ?? []).map((it, idx) => {
              const isChecked = checked.has(it.id);
              return (
                <View key={it.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderTopWidth: idx === 0 ? 0 : 1, borderTopColor: colors.border }}>
                  <Checkbox
                    checked={isChecked}
                    label={undefined}
                    onChange={() =>
                      setChecked((prev) => {
                        const next = new Set(prev);
                        if (next.has(it.id)) next.delete(it.id);
                        else next.add(it.id);
                        return next;
                      })
                    }
                  />
                  <ItemAvatar category={it.category} size="sm" />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{it.name}</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                      Have {formatQty(it.currentStock)} {unitLabel(it.unit)}
                    </Text>
                    <Badge label={it.reason} tone={it.priority === 0 ? 'danger' : 'warning'} />
                  </View>
                  <View style={{ alignItems: 'center', gap: 2 }}>
                    <Text style={{ color: colors.textMuted, fontSize: 10 }}>Buy</Text>
                    <Input
                      small
                      style={{ width: 70, textAlign: 'center' }}
                      value={qty[it.id] ?? ''}
                      keyboardType="decimal-pad"
                      accessibilityLabel={`Quantity of ${it.name} to buy`}
                      onChangeText={(v) => setQty((p) => ({ ...p, [it.id]: v }))}
                    />
                    <Text style={{ color: colors.textMuted, fontSize: 10 }}>{unitLabel(it.unit)}</Text>
                  </View>
                </View>
              );
            })}
          </Card>
        );
      })}
    </View>
  );
}

/* ───────────────────────── Daily count ───────────────────────── */

/**
 * End-of-day count. Staff walk the store, type what they see, and the system records
 * any difference (theft, spillage, missed entries) in one go.
 */
export function StockCountPanel({ items, canUpdate, onChanged }) {
  const { colors } = useTheme();
  const [counts, setCounts] = useState({});
  const [category, setCategory] = useState('all');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const categories = useMemo(() => [...new Set(items.map((i) => i.category))].sort(), [items]);
  const visible = category === 'all' ? items : items.filter((i) => i.category === category);
  const entered = Object.entries(counts).filter(([, v]) => v !== '' && v !== undefined);

  const submit = async () => {
    if (entered.length === 0) {
      setError('Type the counted amount for at least one item.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await inventoryApi.stockCount({ counts: entered.map(([id, actual]) => ({ id, actual: Number(actual) })) });
      setResult(res);
      setCounts({});
      const changes = res?.changes ?? [];
      onChanged?.(
        changes.length === 0 ? `Count saved. All ${res?.checked ?? entered.length} item(s) matched — great!` : `Count saved. ${changes.length} item(s) corrected.`,
        res?.menuSync,
      );
    } catch (err) {
      setError(err?.message || "Couldn't save the count.");
    } finally {
      setSaving(false);
    }
  };

  if (items.length === 0) {
    return (
      <Card>
        <EmptyState icon="clipboard-outline" title="Add stock items first">
          Once you have items, you can count them here at the end of each day.
        </EmptyState>
      </Card>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      <Notice tone="info">
        Count what is physically in the store and type it below. Leave a box empty to skip that item. Differences are saved in History as “Daily count”.
      </Notice>
      {error ? <Notice tone="error" onClose={() => setError('')}>{error}</Notice> : null}

      {result && (result.changes ?? []).length > 0 ? (
        <Card padded={false}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>Last count: differences found</Text>
            <Pressable accessibilityRole="button" onPress={() => setResult(null)}>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>Hide</Text>
            </Pressable>
          </View>
          {result.changes.map((c) => (
            <View key={c.id} style={{ padding: 12, gap: 2, borderTopWidth: 1, borderTopColor: colors.border }}>
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{c.name}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                expected {formatQty(c.expected)} → counted {formatQty(c.actual)} {unitLabel(c.unit)}{' '}
                <Text style={{ color: c.difference < 0 ? colors.danger : colors.success, fontWeight: '800' }}>
                  ({c.difference > 0 ? '+' : ''}
                  {formatQty(c.difference)}
                  {c.valueDifference ? `, ${formatCurrency(c.valueDifference)}` : ''})
                </Text>
              </Text>
            </View>
          ))}
        </Card>
      ) : null}

      <ChipRow>
        {['all', ...categories].map((c) => (
          <Chip key={c} label={c === 'all' ? 'All' : c} active={category === c} onPress={() => setCategory(c)} />
        ))}
      </ChipRow>

      <Card padded={false}>
        {visible.map((it, idx) => {
          const val = counts[it.id] ?? '';
          const diff = val === '' ? null : Number(val) - it.currentStock;
          return (
            <View key={it.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderTopWidth: idx === 0 ? 0 : 1, borderTopColor: colors.border }}>
              <ItemAvatar category={it.category} size="sm" />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{it.name}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                  System says {formatQty(it.currentStock)} {unitLabel(it.unit)}
                  {diff !== null && !Number.isNaN(diff) && Math.abs(diff) > 1e-9 ? (
                    <Text style={{ color: diff < 0 ? colors.danger : colors.success, fontWeight: '800' }}>
                      {'  '}
                      {diff > 0 ? '+' : ''}
                      {formatQty(diff)}
                    </Text>
                  ) : null}
                  {diff !== null && Math.abs(diff) <= 1e-9 ? <Text style={{ color: colors.success }}>{'  '}✓ matches</Text> : null}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Same as system for ${it.name}`}
                disabled={!canUpdate}
                onPress={() => setCounts((p) => ({ ...p, [it.id]: String(it.currentStock) }))}
                style={{ paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: colors.border, opacity: canUpdate ? 1 : 0.5 }}
              >
                <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '700' }}>Same</Text>
              </Pressable>
              <Input
                small
                style={{ width: 70, textAlign: 'center' }}
                editable={canUpdate}
                value={val}
                placeholder="Count"
                keyboardType="decimal-pad"
                accessibilityLabel={`Counted ${it.name}`}
                onChangeText={(v) => setCounts((p) => ({ ...p, [it.id]: v }))}
              />
              <Text style={{ width: 28, color: colors.textMuted, fontSize: 11 }}>{unitLabel(it.unit)}</Text>
            </View>
          );
        })}
      </Card>

      {canUpdate ? <Btn title={`Save count (${entered.length})`} icon="checkmark" onPress={submit} loading={saving} disabled={entered.length === 0} /> : null}
    </View>
  );
}

/* ───────────────────────── Dish cost ───────────────────────── */

function costTone(pct) {
  if (pct === null || pct === undefined) return 'neutral';
  if (pct <= 35) return 'success';
  if (pct <= 50) return 'warning';
  return 'danger';
}

/**
 * For every linked dish: what the ingredients cost, the profit per plate, and how many
 * more plates the current stock can make.
 */
export function DishCostPanel({ branchParam, refreshKey }) {
  const { colors } = useTheme();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(null);
  const branchKey = branchParam?.branchId;

  useEffect(() => {
    let cancelled = false;
    inventoryApi
      .recipeCosts(branchKey ? { branchId: branchKey } : {})
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError('');
      })
      .catch((err) => !cancelled && setError(err?.message || "Couldn't load dish costs."));
    return () => {
      cancelled = true;
    };
  }, [branchKey, refreshKey]);

  const dishes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.dishes ?? []).filter((d) => !q || d.name.toLowerCase().includes(q));
  }, [data, search]);

  if (!data && !error) return <Card><LoadingBlock label="Working out dish costs…" /></Card>;
  if (error) return <Notice tone="error">{error}</Notice>;
  if ((data?.dishes ?? []).length === 0) {
    return (
      <Card>
        <EmptyState icon="restaurant-outline" title="No dishes linked yet">
          Link stock items to dishes (use “Link to menu dishes” on any item). {"Then you'll see the cost of each plate, your profit, and how many plates you can still make."}
        </EmptyState>
      </Card>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      <Input value={search} onChangeText={setSearch} placeholder="Search dish…" />
      <Text style={{ color: colors.textMuted, fontSize: 11 }}>Cost only counts items you linked and gave a price. Green = healthy (≤35% of price).</Text>
      {dishes.map((d) => {
        const isOpen = open === d.id;
        const stats = [
          { label: 'Price', value: formatCurrency(d.price) },
          { label: 'Cost', value: formatCurrency(d.cost) },
          { label: 'Profit', value: formatCurrency(d.profit), color: d.profit < 0 ? colors.danger : colors.success },
        ];
        return (
          <Card key={d.id} padded={false}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen }} onPress={() => setOpen(isOpen ? null : d.id)} style={{ padding: 14, gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>{d.name}</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 11 }}>{d.category || 'Menu'}</Text>
                </View>
                {d.autoHidden ? (
                  <Badge label="Hidden (no stock)" tone="warning" />
                ) : d.servingsLeft !== null && d.servingsLeft !== undefined ? (
                  <Badge label={`${d.servingsLeft} plate${d.servingsLeft === 1 ? '' : 's'} left`} tone={d.servingsLeft <= 5 ? 'warning' : 'success'} />
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {stats.map((s) => (
                  <View key={s.label} style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10, backgroundColor: colors.surfaceMuted }}>
                    <Text style={{ color: colors.textMuted, fontSize: 11 }}>{s.label}</Text>
                    <Text style={{ color: s.color || colors.text, fontSize: 14, fontWeight: '800' }}>{s.value}</Text>
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ color: colors.textMuted, fontSize: 11 }}>Food cost</Text>
                  <Badge label={d.costPercent === null || d.costPercent === undefined ? '—' : `${d.costPercent}%`} tone={costTone(d.costPercent)} />
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={{ color: colors.textMuted, fontSize: 11 }}>{isOpen ? 'Hide' : 'Show'} ingredients</Text>
                  <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={14} color={colors.textMuted} />
                </View>
              </View>
            </Pressable>
            {isOpen
              ? (d.ingredients ?? []).map((ing, i) => (
                  <View key={`${ing.name}-${i}`} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
                    <Text numberOfLines={1} style={{ flex: 1, color: colors.text, fontSize: 12 }}>
                      {ing.name}
                      <Text style={{ color: colors.textMuted }}>
                        {'  '}
                        {formatQty(ing.quantity)} {unitLabel(ing.unit)} · {ing.when}
                      </Text>
                    </Text>
                    <Text style={{ color: colors.textMuted, fontSize: 12 }}>{formatCurrency(ing.cost)}</Text>
                  </View>
                ))
              : null}
          </Card>
        );
      })}
    </View>
  );
}

/* ───────────────────────── History ───────────────────────── */

const HISTORY_FILTERS = [
  { id: 'all', label: 'Everything' },
  { id: 'restock', label: 'Bought' },
  { id: 'order_deduction', label: 'Sold (auto)' },
  { id: 'usage', label: 'Used' },
  { id: 'wastage', label: 'Wasted' },
  { id: 'stock_count', label: 'Counts' },
];

function dayLabel(date) {
  const d = new Date(date);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
}

function toCsv(rows) {
  const header = ['Date', 'Item', 'What happened', 'Change', 'Unit', 'Stock after', 'Value (₹)', 'By', 'Note'];
  const esc = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const lines = rows.map((t) =>
    [
      new Date(t.createdAt).toLocaleString(),
      t.itemName,
      ACTIVITY_LABELS[t.type]?.label ?? t.type,
      t.quantityDelta,
      t.unit,
      t.newStock,
      t.totalCost,
      t.performedByName,
      t.note,
    ]
      .map(esc)
      .join(','),
  );
  return [header.map(esc).join(','), ...lines].join('\n');
}

/** Plain-language timeline of every stock change, grouped by day. */
export function HistoryPanel({ branchParam, refreshKey, focusItem, onClearFocus }) {
  const { colors } = useTheme();
  const [type, setType] = useState('all');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const branchKey = branchParam?.branchId;
  const focusId = focusItem?.id;

  useEffect(() => {
    let cancelled = false;
    inventoryApi
      .transactions({ ...(branchKey ? { branchId: branchKey } : {}), type, itemId: focusId, limit: 300 })
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError('');
      })
      .catch((err) => !cancelled && setError(err?.message || "Couldn't load history."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [branchKey, focusId, refreshKey, type]);

  const grouped = useMemo(() => {
    const map = new Map();
    for (const t of data?.transactions ?? []) {
      const key = dayLabel(t.createdAt);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(t);
    }
    return [...map.entries()];
  }, [data]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const file = new File(Paths.cache, `stock-history-${new Date().toISOString().slice(0, 10)}.csv`);
      file.create({ overwrite: true });
      await file.write(toCsv(data?.transactions ?? []));
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Stock history', UTI: 'public.comma-separated-values-text' });
      } else {
        setError('Sharing is not available on this device.');
      }
    } catch (err) {
      setError(err?.message || "Couldn't export the history.");
    } finally {
      setExporting(false);
    }
  };

  const today = data?.today;

  return (
    <View style={{ gap: 12 }}>
      {today ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <StatTile label="Bought today" value={formatCurrency(today.boughtValue)} valueColor={colors.success} />
          <StatTile label="Used today" value={formatCurrency(today.usedValue)} />
          <StatTile label="Wasted today" value={formatCurrency(today.wastedValue)} valueColor={today.wastedValue > 0 ? colors.danger : undefined} />
          <StatTile label="Auto-reduced by orders" value={`${today.autoDeductions} time${today.autoDeductions === 1 ? '' : 's'}`} valueColor={colors.accent} />
        </View>
      ) : null}

      {focusItem ? (
        <Notice tone="info" onClose={onClearFocus}>
          {`Showing history for ${focusItem.name} only.`}
        </Notice>
      ) : null}

      <ChipRow>
        {HISTORY_FILTERS.map((f) => (
          <Chip
            key={f.id}
            label={f.label}
            active={type === f.id}
            onPress={() => {
              setLoading(true);
              setType(f.id);
            }}
          />
        ))}
      </ChipRow>
      <Btn
        size="sm"
        variant="secondary"
        icon="download-outline"
        title="Download (Excel / CSV)"
        style={{ alignSelf: 'flex-start' }}
        loading={exporting}
        disabled={!data?.transactions?.length}
        onPress={exportCsv}
      />

      {error ? <Notice tone="error">{error}</Notice> : null}

      <Card padded={false}>
        {loading && !data ? (
          <LoadingBlock label="Loading history…" />
        ) : grouped.length === 0 ? (
          <EmptyState icon="time-outline" title="No activity yet">
            Every purchase, use, waste and order deduction will appear here.
          </EmptyState>
        ) : (
          grouped.map(([day, rows]) => (
            <View key={day}>
              <Text style={{ paddingHorizontal: 14, paddingVertical: 8, color: colors.textMuted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', backgroundColor: colors.surfaceMuted }}>
                {day}
              </Text>
              {rows.map((t) => {
                const info = ACTIVITY_LABELS[t.type] ?? { label: t.type, variant: 'neutral' };
                const positive = t.quantityDelta >= 0;
                return (
                  <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border }}>
                    <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: positive ? colors.successSoft : colors.surfaceMuted }}>
                      <Ionicons name={positive ? 'add' : 'remove'} size={16} color={positive ? colors.success : colors.textMuted} />
                    </View>
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>{t.itemName}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Badge label={info.label} tone={toneOf(info.variant)} />
                        <Text numberOfLines={1} style={{ flex: 1, color: colors.textMuted, fontSize: 11 }}>
                          {new Date(t.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {t.note || t.performedByName}
                        </Text>
                      </View>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ color: positive ? colors.success : colors.text, fontSize: 14, fontWeight: '800' }}>
                        {positive ? '+' : '−'}
                        {formatQty(Math.abs(t.quantityDelta))} {unitLabel(t.unit)}
                      </Text>
                      <Text style={{ color: colors.textMuted, fontSize: 11 }}>left {formatQty(t.newStock)}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          ))
        )}
      </Card>

      {(data?.usageSummary?.length ?? 0) > 0 && !focusItem ? (
        <Card padded={false}>
          <Text style={{ padding: 14, color: colors.text, fontSize: 14, fontWeight: '800', borderBottomWidth: 1, borderBottomColor: colors.border }}>Last 30 days — most used</Text>
          {data.usageSummary.map((u) => (
            <View key={u.itemName} style={{ paddingHorizontal: 14, paddingVertical: 10, gap: 4, borderTopWidth: 1, borderTopColor: colors.border }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ flex: 1, color: colors.text, fontSize: 13, fontWeight: '700' }}>{u.itemName}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>{formatCurrency(u.usedCost)}</Text>
              </View>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                Bought {formatQty(u.restocked)} {unitLabel(u.unit)} · Used{' '}
                <Text style={{ color: colors.text }}>
                  {formatQty(u.used)} {unitLabel(u.unit)}
                </Text>{' '}
                · Wasted{' '}
                <Text style={{ color: u.wasted > 0 ? colors.danger : colors.textMuted }}>
                  {formatQty(u.wasted)} {unitLabel(u.unit)}
                </Text>
              </Text>
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );
}
