import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Btn, Checkbox, Chip, ChipRow, Field, FormSheet, Input, Notice, TogglePill } from '../../../components/ui/controls';
import { inventoryApi } from '../../../services/api';
import { useTheme } from '../../../theme/ThemeProvider';
import { radius } from '../../../theme/tokens';
import { ITEM_TYPES, UNIT_OPTIONS, inferStockDefaults, unitLabel } from '../inventory-config';
import { QuantityStepper } from './inventory-shared';

const STEPS = ['What is it?', 'How do you count it?', 'How much do you have?'];

const PACK_PRESETS = [
  { label: '200 ml', size: '200', unit: 'ml' },
  { label: '250 ml', size: '250', unit: 'ml' },
  { label: '500 ml', size: '500', unit: 'ml' },
  { label: '750 ml', size: '750', unit: 'ml' },
  { label: '1 L', size: '1', unit: 'l' },
  { label: '2 L', size: '2', unit: 'l' },
];

const TYPE_ICONS = { ingredient: 'restaurant-outline', packaged: 'cube-outline', supply: 'clipboard-outline' };

function toDateInput(value) {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

function initialForm(item, categories) {
  if (item) {
    return {
      name: item.name,
      itemType: item.itemType || 'ingredient',
      category: item.category || 'Other',
      unit: item.unit || 'kg',
      packSize: String(item.packSize ?? 1),
      packUnit: item.packUnit || '',
      currentStock: String(item.currentStock ?? 0),
      minStock: String(item.minStock ?? 0),
      parLevel: item.parLevel ? String(item.parLevel) : '',
      costPerUnit: item.costPerUnit ? String(item.costPerUnit) : '',
      supplierName: item.supplierName || '',
      supplierPhone: item.supplierPhone || '',
      autoToggleMenu: item.autoToggleMenu !== false,
      expiresAt: toDateInput(item.expiresAt),
    };
  }
  return {
    name: '',
    itemType: 'ingredient',
    category: categories?.[0] || 'Other',
    unit: 'kg',
    packSize: '1',
    packUnit: '',
    currentStock: '',
    minStock: '',
    parLevel: '',
    costPerUnit: '',
    supplierName: '',
    supplierPhone: '',
    autoToggleMenu: true,
    expiresAt: '',
  };
}

/**
 * Three short questions instead of one long form. Unit, category and pack size are
 * filled in from the item name so most people only type the name and the quantity.
 */
export function ItemFormSheet({ visible, item, categories, branchParam, onClose, onSaved }) {
  if (!visible) return null;
  return <ItemForm key={item?.id || 'new'} item={item} categories={categories} branchParam={branchParam} onClose={onClose} onSaved={onSaved} />;
}

function ItemForm({ item, categories, branchParam, onClose, onSaved }) {
  const { colors } = useTheme();
  const isEdit = Boolean(item);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(() => initialForm(item, categories));
  const [hasPack, setHasPack] = useState(Boolean(item?.packUnit));
  const [touched, setTouched] = useState(isEdit ? { unit: true, category: true, itemType: true } : {});
  const [showMore, setShowMore] = useState(Boolean(item?.supplierName || item?.parLevel || item?.expiresAt));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [smartHint, setSmartHint] = useState('');

  const set = (key, value) => setForm((p) => ({ ...p, [key]: value }));
  const unit = unitLabel(form.unit);

  const onNameChange = (name) => {
    set('name', name);
    if (isEdit) return;
    const guess = inferStockDefaults(name, touched.category ? form.category : '');
    if (!guess) {
      setSmartHint('');
      return;
    }
    setForm((p) => ({
      ...p,
      name,
      ...(touched.itemType ? {} : { itemType: guess.itemType || p.itemType }),
      ...(touched.category || !guess.category ? {} : { category: guess.category }),
      ...(touched.unit ? {} : { unit: guess.unit, packSize: guess.packSize, packUnit: guess.packUnit }),
    }));
    if (!touched.unit) setHasPack(Boolean(guess.hasPackSize));
    setSmartHint('We filled in the type, category and unit for you. You can change them.');
  };

  const next = () => {
    setError('');
    if (step === 0 && !form.name.trim()) {
      setError('Please type the item name.');
      return;
    }
    if (step === 1 && hasPack && !(Number(form.packSize) > 0)) {
      setError('Please enter the size of one pack (for example 500 ml).');
      return;
    }
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const save = async () => {
    if (step < STEPS.length - 1) {
      next();
      return;
    }
    if (!form.name.trim()) {
      setStep(0);
      setError('Please type the item name.');
      return;
    }
    if (form.expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(form.expiresAt.trim())) {
      setShowMore(true);
      setError('Best before date should look like 2026-12-31.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = {
        ...branchParam,
        name: form.name.trim(),
        itemType: form.itemType,
        category: form.category.trim() || 'Other',
        unit: form.unit,
        packSize: hasPack ? Number(form.packSize) || 1 : 1,
        packUnit: hasPack ? form.packUnit : '',
        minStock: Number(form.minStock) || 0,
        parLevel: Number(form.parLevel) || 0,
        costPerUnit: Number(form.costPerUnit) || 0,
        supplierName: form.supplierName,
        supplierPhone: form.supplierPhone,
        autoToggleMenu: form.autoToggleMenu,
        expiresAt: form.expiresAt.trim() || null,
      };
      if (isEdit) {
        await inventoryApi.updateItem(item.id, payload);
      } else {
        await inventoryApi.createItem({ ...payload, currentStock: Number(form.currentStock) || 0 });
      }
      onSaved?.(isEdit ? `"${payload.name}" updated.` : `"${payload.name}" added to stock.`, {
        isNew: !isEdit,
        itemType: payload.itemType,
      });
    } catch (err) {
      setError(err?.message || "Couldn't save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const optionCard = (active) => ({
    borderRadius: radius.sm,
    borderWidth: 1,
    padding: 12,
    borderColor: active ? colors.accent : colors.border,
    backgroundColor: active ? colors.accentSoft : colors.surface,
  });

  const categoryOptions = [...new Set([...(categories ?? []), form.category].filter(Boolean))];

  return (
    <FormSheet
      visible
      onClose={onClose}
      dismissible={!saving}
      title={isEdit ? `Edit ${item.name}` : 'Add a stock item'}
      subtitle={`Step ${step + 1} of ${STEPS.length} · ${STEPS[step]}`}
      footer={
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          {step > 0 ? (
            <Btn
              title="Back"
              icon="arrow-back"
              variant="secondary"
              disabled={saving}
              onPress={() => {
                setError('');
                setStep((s) => s - 1);
              }}
            />
          ) : (
            <Btn title="Cancel" variant="ghost" onPress={onClose} disabled={saving} />
          )}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {isEdit && step < STEPS.length - 1 ? <Btn title="Skip" variant="secondary" onPress={() => setStep(STEPS.length - 1)} /> : null}
            <Btn title={step < STEPS.length - 1 ? 'Next' : isEdit ? 'Save changes' : 'Save item'} onPress={save} loading={saving} />
          </View>
        </View>
      }
    >
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {STEPS.map((label, i) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={`Go to step ${i + 1}: ${label}`}
            onPress={() => (i < step || isEdit ? setStep(i) : undefined)}
            style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= step ? colors.accent : colors.surfaceMuted }}
          />
        ))}
      </View>

      {error ? <Notice tone="error">{error}</Notice> : null}

      {step === 0 ? (
        <>
          <Field label="Item name" hint={'Write it the way your staff say it, e.g. “Water 1L”, “Paneer”, “Parcel box”.'}>
            <Input value={form.name} onChangeText={onNameChange} placeholder="e.g. Water Bottle 1L" maxLength={120} autoFocus={!isEdit} />
            {smartHint ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="sparkles" size={13} color={colors.accent} />
                <Text style={{ color: colors.accent, fontSize: 11, flex: 1 }}>{smartHint}</Text>
              </View>
            ) : null}
          </Field>

          <Field label="What kind of item is it?">
            <View style={{ gap: 8 }}>
              {ITEM_TYPES.map((t) => {
                const active = form.itemType === t.id;
                return (
                  <Pressable
                    key={t.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      setTouched((p) => ({ ...p, itemType: true }));
                      set('itemType', t.id);
                    }}
                    style={[optionCard(active), { flexDirection: 'row', alignItems: 'center', gap: 12 }]}
                  >
                    <View style={{ width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? colors.accent : colors.surfaceMuted }}>
                      <Ionicons name={TYPE_ICONS[t.id]} size={20} color={active ? '#FFFFFF' : colors.textMuted} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{t.title}</Text>
                      <Text style={{ color: colors.textMuted, fontSize: 12 }}>{t.description}</Text>
                    </View>
                    {active ? <Ionicons name="checkmark-circle" size={20} color={colors.accent} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </Field>

          <Field label="Category" hint="Pick one or type your own.">
            <Input
              value={form.category}
              onChangeText={(v) => {
                setTouched((p) => ({ ...p, category: true }));
                set('category', v);
              }}
              placeholder="e.g. Beverages"
            />
            {categoryOptions.length > 0 ? (
              <ChipRow>
                {categoryOptions.map((c) => (
                  <Chip
                    key={c}
                    label={c}
                    active={form.category === c}
                    onPress={() => {
                      setTouched((p) => ({ ...p, category: true }));
                      set('category', c);
                    }}
                  />
                ))}
              </ChipRow>
            ) : null}
          </Field>
        </>
      ) : null}

      {step === 1 ? (
        <>
          <Field label={`How do you count “${form.name || 'this item'}”?`}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {UNIT_OPTIONS.map((u) => {
                const active = form.unit === u.id;
                return (
                  <Pressable
                    key={u.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      setTouched((p) => ({ ...p, unit: true }));
                      set('unit', u.id);
                    }}
                    style={[optionCard(active), { flexGrow: 1, flexBasis: '46%' }]}
                  >
                    <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{u.label}</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 11 }}>{u.hint}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Field>

          {['pkt', 'box', 'pcs'].includes(form.unit) ? (
            <View style={{ gap: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>Does one {unit} have a fixed size?</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                    Example: 1 bottle = 500 ml. Lets recipes use ml and still reduce bottles correctly.
                  </Text>
                </View>
                <TogglePill
                  value={hasPack}
                  onLabel="Yes"
                  offLabel="No"
                  onChange={(nextVal) => {
                    setHasPack(nextVal);
                    if (nextVal && !form.packUnit) setForm((p) => ({ ...p, packSize: '500', packUnit: 'ml' }));
                  }}
                />
              </View>
              {hasPack ? (
                <>
                  <ChipRow scroll={false}>
                    {PACK_PRESETS.map((p) => (
                      <Chip
                        key={p.label}
                        label={p.label}
                        active={String(form.packSize) === p.size && form.packUnit === p.unit}
                        onPress={() => setForm((f) => ({ ...f, packSize: p.size, packUnit: p.unit }))}
                      />
                    ))}
                  </ChipRow>
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <Input
                      style={{ flex: 1 }}
                      value={form.packSize}
                      onChangeText={(v) => set('packSize', v)}
                      keyboardType="decimal-pad"
                      accessibilityLabel="Size of one pack"
                    />
                    <ChipRow>
                      {['ml', 'l', 'g', 'kg', 'pcs'].map((u) => (
                        <Chip key={u} label={unitLabel(u)} active={(form.packUnit || 'ml') === u} onPress={() => set('packUnit', u)} />
                      ))}
                    </ChipRow>
                  </View>
                </>
              ) : null}
            </View>
          ) : null}
        </>
      ) : null}

      {step === 2 ? (
        <>
          {!isEdit ? (
            <Field label="How much do you have right now?">
              <QuantityStepper
                value={form.currentStock}
                onChange={(v) => set('currentStock', v)}
                unit={unit}
                quickValues={['kg', 'l'].includes(form.unit) ? [1, 5, 10] : [1, 12, 24]}
              />
            </Field>
          ) : null}

          <Field label="Warn me when it falls to" hint="We'll warn you and add it to the shopping list when stock falls to this.">
            <QuantityStepper value={form.minStock} onChange={(v) => set('minStock', v)} unit={unit} quickValues={[]} />
          </Field>

          <Field label={`Price you pay for 1 ${unit} (₹)`} hint="Optional. Used for stock value and dish cost.">
            <Input value={form.costPerUnit} onChangeText={(v) => set('costPerUnit', v)} keyboardType="decimal-pad" placeholder="e.g. 20" />
          </Field>

          {form.itemType !== 'supply' ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 14 }}>
              <Checkbox checked={form.autoToggleMenu} onChange={(v) => set('autoToggleMenu', v)} />
              <Pressable style={{ flex: 1 }} onPress={() => set('autoToggleMenu', !form.autoToggleMenu)}>
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>Hide linked dishes when this finishes</Text>
                <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                  {"Customers can't order a dish if this item is out. It comes back by itself after you add stock."}
                </Text>
              </Pressable>
            </View>
          ) : null}

          <Pressable accessibilityRole="button" onPress={() => setShowMore((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name={showMore ? 'chevron-up' : 'chevron-down'} size={16} color={colors.accent} />
            <Text style={{ color: colors.accent, fontSize: 13, fontWeight: '700' }}>
              {showMore ? 'Hide extra details' : 'Add supplier, refill level & expiry (optional)'}
            </Text>
          </Pressable>

          {showMore ? (
            <View style={{ gap: 12 }}>
              <Field label="Supplier name">
                <Input value={form.supplierName} onChangeText={(v) => set('supplierName', v)} placeholder="e.g. Sharma Traders" />
              </Field>
              <Field label="Supplier phone">
                <Input value={form.supplierPhone} onChangeText={(v) => set('supplierPhone', v)} keyboardType="phone-pad" placeholder="e.g. 98xxxxxx10" />
              </Field>
              <Field label={`Fill up to (${unit})`} hint="When buying, we suggest enough to reach this.">
                <Input value={form.parLevel} onChangeText={(v) => set('parLevel', v)} keyboardType="decimal-pad" placeholder="e.g. 48" />
              </Field>
              <Field label="Best before" hint="For milk, paneer, bread… Format: YYYY-MM-DD">
                <Input value={form.expiresAt} onChangeText={(v) => set('expiresAt', v)} placeholder="2026-12-31" keyboardType="numbers-and-punctuation" maxLength={10} />
              </Field>
            </View>
          ) : null}
        </>
      ) : null}
    </FormSheet>
  );
}
