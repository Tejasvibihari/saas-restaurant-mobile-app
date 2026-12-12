import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Btn, Checkbox, Chip, ChipRow, FormSheet, Input, Notice, SelectField } from '../../../components/ui/controls';
import { inventoryApi } from '../../../services/api';
import { resolveMediaUrl } from '../../../services/media';
import { useTheme } from '../../../theme/ThemeProvider';
import { radius } from '../../../theme/tokens';
import { unitLabel } from '../inventory-config';
import { EmptyState, LoadingBlock } from './inventory-shared';

/** Units a recipe may use for this item (the server converts them). */
function allowedUnits(item) {
  const set = new Set([item.unit]);
  const add = (u) => {
    if (u === 'kg' || u === 'g') ['kg', 'g'].forEach((x) => set.add(x));
    if (u === 'l' || u === 'ml') ['l', 'ml'].forEach((x) => set.add(x));
  };
  add(item.unit);
  if (item.packUnit) add(item.packUnit);
  return [...set];
}

function defaultQty(item) {
  if (item.itemType === 'packaged') return '1';
  if (item.unit === 'kg' || item.unit === 'l') return '0.1';
  if (item.unit === 'g' || item.unit === 'ml') return '50';
  return '1';
}

/**
 * Connects one stock item to the dishes that use it. After saving, every order of
 * those dishes reduces the stock automatically.
 */
export function LinkDishesSheet({ visible, item, onClose, onSaved }) {
  if (!visible || !item) return null;
  return <LinkForm key={item.id} item={item} onClose={onClose} onSaved={onSaved} />;
}

function LinkForm({ item, onClose, onSaved }) {
  const { colors } = useTheme();
  const [dishes, setDishes] = useState([]);
  const [rows, setRows] = useState({}); // dishId -> [{ quantityPerUnit, unit, when }]
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [onlyLinked, setOnlyLinked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    inventoryApi
      .getLinks(item.id)
      .then((res) => {
        if (cancelled) return;
        setDishes(res?.dishes || []);
        const initial = {};
        for (const d of res?.dishes || []) {
          if (d.links?.length) {
            initial[d.id] = d.links.map((l) => ({
              quantityPerUnit: String(l.quantityPerUnit),
              unit: l.unit || item.unit,
              when: l.variantName ? `v:${l.variantName}` : l.customizationOption ? `c:${l.customizationOption}` : 'all',
            }));
          }
        }
        setRows(initial);
        setOnlyLinked(Object.keys(initial).length > 0);
      })
      .catch((err) => !cancelled && setError(err?.message || "Couldn't load dishes."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [item.id, item.unit]);

  const units = allowedUnits(item);
  const linkedCount = Object.keys(rows).length;

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dishes.filter((d) => {
      if (onlyLinked && !rows[d.id]) return false;
      if (!q) return true;
      return d.name.toLowerCase().includes(q) || String(d.category || '').toLowerCase().includes(q);
    });
  }, [dishes, onlyLinked, rows, search]);

  const toggleDish = (dish) =>
    setRows((prev) => {
      const next = { ...prev };
      if (next[dish.id]) delete next[dish.id];
      else next[dish.id] = [{ quantityPerUnit: defaultQty(item), unit: item.unit, when: 'all' }];
      return next;
    });

  const updateRow = (dishId, idx, patch) =>
    setRows((prev) => ({ ...prev, [dishId]: prev[dishId].map((r, i) => (i === idx ? { ...r, ...patch } : r)) }));

  const addRow = (dish) =>
    setRows((prev) => ({
      ...prev,
      [dish.id]: [
        ...(prev[dish.id] || []),
        {
          quantityPerUnit: defaultQty(item),
          unit: item.unit,
          when: dish.variants?.[0] ? `v:${dish.variants[0]}` : dish.options?.[0] ? `c:${dish.options[0]}` : 'all',
        },
      ],
    }));

  const removeRow = (dishId, idx) =>
    setRows((prev) => {
      const list = prev[dishId].filter((_, i) => i !== idx);
      const next = { ...prev };
      if (list.length === 0) delete next[dishId];
      else next[dishId] = list;
      return next;
    });

  const save = async () => {
    const links = [];
    for (const [menuItemId, list] of Object.entries(rows)) {
      for (const r of list) {
        const qty = Number(r.quantityPerUnit);
        if (!(qty > 0)) {
          setError('Every linked dish needs an amount greater than 0.');
          return;
        }
        links.push({
          menuItemId,
          quantityPerUnit: qty,
          unit: r.unit,
          variantName: r.when.startsWith('v:') ? r.when.slice(2) : '',
          customizationOption: r.when.startsWith('c:') ? r.when.slice(2) : '',
        });
      }
    }
    setSaving(true);
    setError('');
    try {
      const res = await inventoryApi.setLinks(item.id, links);
      onSaved?.(
        linkedCount > 0
          ? `${item.name} is now linked to ${linkedCount} dish${linkedCount > 1 ? 'es' : ''}. Stock will reduce automatically with every order.`
          : `${item.name} is no longer linked to any dish.`,
        res?.menuSync,
      );
    } catch (err) {
      setError(err?.message || "Couldn't save links.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormSheet
      visible
      onClose={onClose}
      dismissible={!saving}
      title={`Link “${item.name}” to menu`}
      subtitle="Tick the dishes that use this item. Each order of those dishes will reduce the stock for you."
      footer={
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>
            {linkedCount} dish{linkedCount === 1 ? '' : 'es'} selected
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn title="Cancel" variant="ghost" onPress={onClose} disabled={saving} />
            <Btn title="Save links" onPress={save} loading={saving} disabled={loading} />
          </View>
        </View>
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Input style={{ flex: 1 }} value={search} onChangeText={setSearch} placeholder="Search dishes…" />
        <Chip label={`Linked (${linkedCount})`} active={onlyLinked} onPress={() => setOnlyLinked((v) => !v)} />
      </View>
      {item.packUnit ? (
        <Text style={{ color: colors.textMuted, fontSize: 11 }}>
          Tip: 1 {unitLabel(item.unit)} = {item.packSize} {unitLabel(item.packUnit)}. You can enter the amount in {units.map(unitLabel).join(' or ')}.
        </Text>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      {loading ? (
        <LoadingBlock label="Loading dishes…" />
      ) : dishes.length === 0 ? (
        <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center', paddingVertical: 30 }}>
          {"No dishes in this branch's menu yet. Add dishes on the Menu page first."}
        </Text>
      ) : visible.length === 0 ? (
        <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center', paddingVertical: 30 }}>No dishes match.</Text>
      ) : (
        <View style={{ gap: 8 }}>
          {visible.map((dish) => {
            const list = rows[dish.id];
            const checked = Boolean(list);
            const variants = dish.variants || [];
            const options = dish.options || [];
            const whenOptions = [
              { value: 'all', label: 'Every order' },
              ...variants.map((v) => ({ value: `v:${v}`, label: `Only size: ${v}` })),
              ...options.map((o) => ({ value: `c:${o}`, label: `Only with: ${o}` })),
            ];
            return (
              <View
                key={dish.id}
                style={{ borderRadius: radius.sm, borderWidth: 1, borderColor: checked ? colors.accent : colors.border, backgroundColor: checked ? colors.accentSoft : colors.surface }}
              >
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => toggleDish(dish)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
                  <Checkbox checked={checked} onChange={() => toggleDish(dish)} />
                  {dish.imageUrl ? (
                    <Image source={{ uri: resolveMediaUrl(dish.imageUrl) }} style={{ width: 40, height: 40, borderRadius: 8 }} />
                  ) : (
                    <View style={{ width: 40, height: 40, borderRadius: 8, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="restaurant-outline" size={16} color={colors.textMuted} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{dish.name}</Text>
                    <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 11 }}>
                      {dish.category || 'Menu'}
                      {variants.length > 0 ? ` · Sizes: ${variants.join(', ')}` : ''}
                      {dish.isCombo ? ' · Combo' : ''}
                    </Text>
                  </View>
                  {dish.autoHidden ? <Badge label="Hidden" tone="warning" /> : null}
                </Pressable>
                {checked ? (
                  <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: colors.border, padding: 12 }}>
                    {list.map((r, idx) => (
                      <View key={idx} style={{ gap: 8 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Text style={{ color: colors.textMuted, fontSize: 12 }}>Uses</Text>
                          <Input
                            small
                            style={{ width: 80, textAlign: 'center' }}
                            value={r.quantityPerUnit}
                            keyboardType="decimal-pad"
                            accessibilityLabel="Amount used per plate"
                            onChangeText={(v) => updateRow(dish.id, idx, { quantityPerUnit: v })}
                          />
                          <ChipRow>
                            {units.map((u) => (
                              <Chip key={u} label={unitLabel(u)} active={r.unit === u} onPress={() => updateRow(dish.id, idx, { unit: u })} />
                            ))}
                          </ChipRow>
                          {list.length > 1 ? (
                            <Pressable accessibilityRole="button" accessibilityLabel="Remove this rule" hitSlop={8} onPress={() => removeRow(dish.id, idx)}>
                              <Ionicons name="close" size={18} color={colors.textMuted} />
                            </Pressable>
                          ) : null}
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Text style={{ color: colors.textMuted, fontSize: 12 }}>per plate,</Text>
                          {whenOptions.length > 1 ? (
                            <View style={{ flex: 1 }}>
                              <SelectField small title="When to reduce" value={r.when} options={whenOptions} onChange={(v) => updateRow(dish.id, idx, { when: v })} />
                            </View>
                          ) : (
                            <Text style={{ color: colors.textMuted, fontSize: 12 }}>every order</Text>
                          )}
                        </View>
                      </View>
                    ))}
                    {whenOptions.length > 1 ? (
                      <Pressable accessibilityRole="button" onPress={() => addRow(dish)}>
                        <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '700' }}>+ Different amount for another size / option</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </FormSheet>
  );
}

const CONFIDENCE = {
  high: { label: 'Sure match', tone: 'success' },
  medium: { label: 'Likely match', tone: 'accent' },
  low: { label: 'Please check', tone: 'warning' },
};

/**
 * Finds stock items whose name matches a dish (e.g. "Water Bottle 1L" ↔ "Mineral Water · 1L")
 * and links them in one tap — no recipe typing needed for packed items.
 */
export function AutoLinkSheet({ visible, branchParam, onClose, onSaved }) {
  if (!visible) return null;
  return <AutoLinkBody branchParam={branchParam} onClose={onClose} onSaved={onSaved} />;
}

function AutoLinkBody({ branchParam, onClose, onSaved }) {
  const { colors } = useTheme();
  const [suggestions, setSuggestions] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const branchKey = branchParam?.branchId;

  useEffect(() => {
    let cancelled = false;
    inventoryApi
      .linkSuggestions(branchKey ? { branchId: branchKey } : {})
      .then((res) => {
        if (cancelled) return;
        const list = res?.suggestions || [];
        setSuggestions(list);
        setSelected(new Set(list.map((s, i) => (s.confidence !== 'low' ? i : null)).filter((i) => i !== null)));
      })
      .catch((err) => !cancelled && setError(err?.message || "Couldn't find matches."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [branchKey]);

  const toggle = (i) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  const apply = async () => {
    const links = suggestions.filter((_, i) => selected.has(i));
    if (links.length === 0) {
      setError('Tick at least one match.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await inventoryApi.applyAutoLinks(links);
      const applied = res?.applied ?? links.length;
      onSaved?.(`${applied} item${applied === 1 ? '' : 's'} linked. They will now reduce automatically with orders.`, res?.menuSync);
    } catch (err) {
      setError(err?.message || "Couldn't link items.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormSheet
      visible
      onClose={onClose}
      dismissible={!saving}
      title="Smart link to menu"
      subtitle="We matched your stock items with dishes that have the same name. Tick the ones that are right."
      footer={
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
          <Btn title={suggestions.length === 0 ? 'Close' : 'Cancel'} variant="ghost" onPress={onClose} disabled={saving} />
          {suggestions.length > 0 ? <Btn title={`Link ${selected.size} item${selected.size === 1 ? '' : 's'}`} onPress={apply} loading={saving} /> : null}
        </View>
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {loading ? (
        <LoadingBlock label="Looking for matches…" />
      ) : suggestions.length === 0 ? (
        <EmptyState icon="link-outline" title="Nothing new to link">
          Every packed item is already linked, or no dish has a matching name. You can still link any item by hand from its “⋯” menu.
        </EmptyState>
      ) : (
        <View style={{ gap: 8 }}>
          {suggestions.map((s, i) => {
            const conf = CONFIDENCE[s.confidence] ?? CONFIDENCE.low;
            const on = selected.has(i);
            return (
              <Pressable
                key={`${s.inventoryItemId}-${s.menuItemId}-${s.variantName}`}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                onPress={() => toggle(i)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accentSoft : colors.surface }}
              >
                <Checkbox checked={on} onChange={() => toggle(i)} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>
                    {s.inventoryName} → {s.menuName}
                    {s.variantName ? <Text style={{ color: colors.textMuted, fontWeight: '500' }}> ({s.variantName})</Text> : null}
                  </Text>
                  <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                    Each order of this dish will remove {s.quantityPerUnit} {s.unit} from stock.
                  </Text>
                </View>
                <Badge label={conf.label} tone={conf.tone} />
              </Pressable>
            );
          })}
        </View>
      )}
    </FormSheet>
  );
}
