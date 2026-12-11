import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  Btn,
  ChipRow,
  Chip,
  Field,
  FormSheet,
  Input,
  Notice,
  Panel,
  SelectField,
  TogglePill,
} from '../../../components/ui/controls';
import { inventoryApi, menuApi } from '../../../services/api';
import { useTheme } from '../../../theme/ThemeProvider';
import { radius } from '../../../theme/tokens';
import { applyDiscount } from '../menu-pricing';
import { DishImageFinder } from './dish-image-finder';

export const FOOD_TYPES = [
  { value: 'veg', label: 'Veg' },
  { value: 'non_veg', label: 'Non-Veg' },
  { value: 'egg', label: 'Egg' },
  { value: 'vegan', label: 'Vegan' },
];

const VARIANT_PRESETS = {
  pizza: [
    { name: 'Regular', price: '199', isDefault: true, isAvailable: true },
    { name: 'Medium', price: '349', isDefault: false, isAvailable: true },
    { name: 'Large', price: '499', isDefault: false, isAvailable: true },
  ],
  portion: [
    { name: 'Quarter', price: '80', isDefault: false, isAvailable: true },
    { name: 'Half', price: '140', isDefault: true, isAvailable: true },
    { name: 'Full', price: '240', isDefault: false, isAvailable: true },
  ],
};

const CUSTOMIZATION_PRESETS = {
  style: { label: 'Style (Steam/Fried/Kurkure)', group: { name: 'Preparation Style', selectionType: 'single', required: true, options: [{ name: 'Steam', price: '0', isDefault: true }, { name: 'Fried', price: '20' }, { name: 'Kurkure', price: '40' }] } },
  crust: { label: 'Crust', group: { name: 'Pizza Crust', selectionType: 'single', required: true, options: [{ name: 'Classic Hand Tossed', price: '0', isDefault: true }, { name: 'Thin Crust', price: '30' }, { name: 'Cheese Burst', price: '80' }] } },
  toppings: { label: 'Toppings', group: { name: 'Extra Toppings', selectionType: 'multiple', required: false, options: [{ name: 'Extra Cheese', price: '50' }, { name: 'Black Olives', price: '30' }, { name: 'Sweet Corn', price: '25' }] } },
  spicy: { label: 'Spicy', group: { name: 'Spicy Level', selectionType: 'single', required: false, options: [{ name: 'Mild', price: '0', isDefault: true }, { name: 'Medium', price: '0' }, { name: 'Extra Spicy', price: '0' }] } },
  extras: { label: 'Extras', group: { name: 'Extras & Add-ons', selectionType: 'multiple', required: false, options: [{ name: 'Extra Onion', price: '15' }, { name: 'Extra Sauce', price: '20' }] } },
};

const INGREDIENT_UNITS = ['pkt', 'pcs', 'box', 'ml', 'l', 'g', 'kg'];

function clonePreset(group) {
  return {
    ...group,
    options: group.options.map((o) => ({ isDefault: false, isAvailable: true, ...o })),
  };
}

function pad(n) {
  return String(n).padStart(2, '0');
}

/** ISO → "YYYY-MM-DD HH:MM" in local time. */
function toDateTimeText(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "YYYY-MM-DD HH:MM" (local) → Date, or null when blank; NaN Date when invalid. */
function parseDateTimeText(text) {
  const t = text.trim();
  if (!t) return null;
  const m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?$/);
  if (!m) return new Date(NaN);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0));
}

function toStr(v) {
  return v === undefined || v === null ? '' : String(v);
}

export function MenuItemForm({ visible, initial, defaultCombo = false, categories, allItems, branchId, onClose, onSave }) {
  const { colors } = useTheme();

  const [name, setName] = useState(initial?.name ?? '');
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? '');
  const [foodType, setFoodType] = useState(initial?.foodType ?? 'veg');
  const [price, setPrice] = useState(toStr(initial?.price));
  const [prepTimeMinutes, setPrepTimeMinutes] = useState(toStr(initial?.prepTimeMinutes ?? 15));
  const [description, setDescription] = useState(initial?.description ?? '');
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? '');
  const [isAvailable, setIsAvailable] = useState(initial?.isAvailable ?? true);

  const [variants, setVariants] = useState(() => (initial?.variants ?? []).map((v) => ({ ...v, price: toStr(v.price) })));
  const [groups, setGroups] = useState(() =>
    (initial?.customizationGroups ?? []).map((g) => ({ ...g, options: (g.options ?? []).map((o) => ({ ...o, price: toStr(o.price) })) })),
  );

  const [isCombo, setIsCombo] = useState(initial?.isCombo ?? defaultCombo);
  const [comboItems, setComboItems] = useState(initial?.comboItems ?? []);
  const [comboPickId, setComboPickId] = useState('');

  const [discountEnabled, setDiscountEnabled] = useState(initial?.discount?.enabled ?? false);
  const [discountType, setDiscountType] = useState(initial?.discount?.type ?? 'percentage');
  const [discountValue, setDiscountValue] = useState(toStr(initial?.discount?.value ?? 30));
  const [discountLabel, setDiscountLabel] = useState(initial?.discount?.label ?? '');
  const [startsAt, setStartsAt] = useState(toDateTimeText(initial?.discount?.startsAt));
  const [endsAt, setEndsAt] = useState(toDateTimeText(initial?.discount?.endsAt));

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [ingredients, setIngredients] = useState(() =>
    Array.isArray(initial?.ingredients)
      ? initial.ingredients.map((ing) => ({
          inventoryItemId: String(ing.inventoryItemId || ''),
          name: ing.name || '',
          quantityPerUnit: String(ing.quantityPerUnit ?? 1),
          unit: ing.unit || '',
          variantName: ing.variantName || '',
          customizationOption: ing.customizationOption || '',
        }))
      : [],
  );
  const [ingPickId, setIngPickId] = useState('');
  const [generatingDesc, setGeneratingDesc] = useState(false);
  const [genBurstCount, setGenBurstCount] = useState(0);
  const [genTotalCount, setGenTotalCount] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (!visible) return undefined;
    let cancelled = false;
    inventoryApi
      .overview({ branchId })
      .then((res) => {
        if (!cancelled && Array.isArray(res?.items)) setInventoryItems(res.items);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [visible, branchId]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return undefined;
    const id = setInterval(() => setCooldownSeconds((s) => (s > 1 ? s - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [cooldownSeconds]);

  const categoryName = categories.find((c) => c.id === categoryId)?.name ?? '';

  const handleGenerateDescription = async () => {
    if (cooldownSeconds > 0 || generatingDesc) return;
    if (!name.trim()) {
      setError('Enter a dish name first to generate a description.');
      return;
    }
    setError('');
    setGeneratingDesc(true);
    try {
      const res = await menuApi.generateDescription({
        name: name.trim(),
        category: categoryName,
        foodType,
        variants,
        customizationGroups: groups,
        isCombo,
        comboItems,
        previousDescription: description,
        variation: genTotalCount,
      });
      if (res?.description) setDescription(res.description);
      const nextBurst = genBurstCount + 1;
      setGenTotalCount((c) => c + 1);
      if (nextBurst >= 3) {
        setGenBurstCount(0);
        setCooldownSeconds(10);
      } else {
        setGenBurstCount(nextBurst);
      }
    } catch (err) {
      setError(err?.message || "Couldn't generate description.");
    } finally {
      setGeneratingDesc(false);
    }
  };

  const previewBase = variants.length > 0 ? Math.min(...variants.map((v) => Number(v.price) || 0)) : Number(price) || 100;
  const previewFinal = applyDiscount(previewBase, { enabled: discountEnabled, type: discountType, value: Number(discountValue) || 0 });

  const patchVariant = (idx, patch) => setVariants((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  const patchGroup = (idx, patch) => setGroups((prev) => prev.map((g, i) => (i === idx ? { ...g, ...patch } : g)));
  const patchOption = (gIdx, oIdx, patch) =>
    setGroups((prev) => prev.map((g, i) => (i === gIdx ? { ...g, options: g.options.map((o, oi) => (oi === oIdx ? { ...o, ...patch } : o)) } : g)));
  const patchIngredient = (idx, patch) => setIngredients((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));

  const addComboDish = () => {
    const picked = allItems.find((it) => it.id === comboPickId);
    if (!picked) return;
    setComboItems((prev) => [...prev, { itemId: picked.id, name: picked.name, variantName: '', quantity: 1 }]);
    setComboPickId('');
  };

  const addIngredient = () => {
    const picked = inventoryItems.find((i) => i.id === ingPickId);
    if (!picked) return;
    setIngredients((prev) => [
      ...prev,
      { inventoryItemId: picked.id, name: picked.name, quantityPerUnit: '1', unit: picked.unit, variantName: '', customizationOption: '' },
    ]);
    setIngPickId('');
  };

  const handleSubmit = async () => {
    setError('');
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Dish name is required.');
      return;
    }
    if (variants.length === 0 && (price.trim() === '' || Number.isNaN(Number(price)) || Number(price) < 0)) {
      setError('Enter a valid price or add at least one size/variant.');
      return;
    }
    const start = parseDateTimeText(startsAt);
    const end = parseDateTimeText(endsAt);
    if (discountEnabled && ((start && Number.isNaN(start.getTime())) || (end && Number.isNaN(end.getTime())))) {
      setError('Offer dates must look like 2026-12-31 18:30.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          name: trimmedName,
          categoryId: categoryId || null,
          foodType,
          price: variants.length > 0 && price.trim() === '' ? Math.min(...variants.map((v) => Number(v.price) || 0)) : Number(price),
          prepTimeMinutes: Number(prepTimeMinutes) || 15,
          description: description.trim(),
          imageUrl,
          isAvailable,
          variants: variants.map((v) => ({
            name: (v.name || '').trim(),
            price: Number(v.price) || 0,
            isDefault: Boolean(v.isDefault),
            isAvailable: v.isAvailable !== false,
          })),
          customizationGroups: groups.map((g) => ({
            name: (g.name || '').trim(),
            selectionType: g.selectionType,
            required: Boolean(g.required),
            minSelect: g.required ? 1 : 0,
            maxSelect: g.selectionType === 'single' ? 1 : Math.max(1, g.options?.length || 5),
            options: (g.options ?? []).map((o) => ({
              name: (o.name || '').trim(),
              price: Number(o.price) || 0,
              isDefault: Boolean(o.isDefault),
              isAvailable: o.isAvailable !== false,
            })),
          })),
          isCombo,
          comboItems: isCombo ? comboItems : [],
          ingredients: ingredients
            .filter((ing) => ing.inventoryItemId && Number(ing.quantityPerUnit) > 0)
            .map((ing) => ({
              inventoryItemId: ing.inventoryItemId,
              name: ing.name,
              quantityPerUnit: Number(ing.quantityPerUnit),
              unit: ing.unit,
              variantName: ing.variantName || '',
              customizationOption: ing.customizationOption || '',
            })),
          discount: {
            enabled: discountEnabled,
            type: discountType,
            value: Number(discountValue) || 0,
            label: discountLabel.trim(),
            startsAt: start ? start.toISOString() : null,
            endsAt: end ? end.toISOString() : null,
          },
        },
        initial?.id ?? null,
      );
      onClose();
    } catch (err) {
      setError(err?.message || "Couldn't save menu item.");
    } finally {
      setSaving(false);
    }
  };

  const removeText = (onPress, label) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress} style={{ paddingHorizontal: 8, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: colors.dangerSoft }}>
      <Ionicons name="trash-outline" size={14} color={colors.danger} />
    </Pressable>
  );

  const customOptions = groups.flatMap((g) =>
    (g.options || []).map((o) => (o.name || '').trim()).filter(Boolean).map((optName) => ({ group: g.name || 'Option', name: optName })),
  );
  const targetOptions = [
    { value: 'all', label: 'Always (all orders)' },
    ...variants.filter((v) => v.name?.trim()).map((v) => ({ value: `v:${v.name.trim()}`, label: `Variant: ${v.name.trim()}` })),
    ...customOptions.map((opt) => ({ value: `c:${opt.name}`, label: `Option: ${opt.name}` })),
  ];

  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      dismissible={!saving}
      title={initial ? `Edit ${initial.name}` : isCombo ? 'Create combo deal' : 'Create menu item'}
      subtitle="Configure sizes, customizable add-ons, combo items, and timed offers."
      footer={
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <TogglePill value={isAvailable} onChange={setIsAvailable} tone="success" onLabel="Available for ordering" offLabel="Marked out of stock" />
          <Btn title={initial ? 'Save changes' : 'Add to menu'} loading={saving} onPress={handleSubmit} />
        </View>
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : null}

      <Panel>
        <Field label="Dish / Deal name">
          <Input value={name} onChangeText={setName} placeholder="e.g. Margherita Pizza, Veg Chowmein, Family Combo" />
        </Field>
        <Field label="Category">
          <SelectField
            title="Category"
            value={categoryId || ''}
            onChange={setCategoryId}
            options={[{ value: '', label: 'Uncategorized' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
          />
        </Field>
        <Field label="Dietary type">
          <ChipRow scroll={false}>
            {FOOD_TYPES.map((ft) => (
              <Chip key={ft.value} label={ft.label} active={foodType === ft.value} onPress={() => setFoodType(ft.value)} />
            ))}
          </ChipRow>
        </Field>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Field label="Base price (₹)" style={{ flex: 1 }}>
            <Input value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder={variants.length > 0 ? 'Auto from variants' : '100'} />
          </Field>
          <Field label="Prep time (mins)" style={{ flex: 1 }}>
            <Input value={prepTimeMinutes} onChangeText={setPrepTimeMinutes} keyboardType="number-pad" />
          </Field>
        </View>
        <Field
          label="Description (short bullet points)"
          right={
            <Btn
              size="sm"
              variant="soft"
              loading={generatingDesc}
              disabled={cooldownSeconds > 0}
              title={cooldownSeconds > 0 ? `Cooldown (${cooldownSeconds}s)` : `✦ AI Generate${genTotalCount > 0 ? ' (New)' : ''}`}
              onPress={handleGenerateDescription}
            />
          }
        >
          <Input
            multiline
            value={description}
            onChangeText={setDescription}
            placeholder={'• Freshly prepared to order\n• Customizable sizes & toppings\n• Served hot for dine-in & delivery'}
          />
        </Field>
      </Panel>

      <DishImageFinder dishName={name} category={categoryName} value={imageUrl} onChange={setImageUrl} />

      <Panel title="Sizes / Portions (Variants)" subtitle="Optional: e.g. Regular / Medium / Large for Pizza, or Quarter / Half / Full for Chowmein.">
        <ChipRow scroll={false}>
          <Btn size="sm" variant="secondary" title="+ Pizza Sizes" onPress={() => setVariants(VARIANT_PRESETS.pizza.map((v) => ({ ...v })))} />
          <Btn size="sm" variant="secondary" title="+ Quarter/Half/Full" onPress={() => setVariants(VARIANT_PRESETS.portion.map((v) => ({ ...v })))} />
          <Btn size="sm" variant="ghost" title="+ Custom" onPress={() => setVariants((prev) => [...prev, { name: '', price: '', isDefault: prev.length === 0, isAvailable: true }])} />
        </ChipRow>
        {variants.map((v, idx) => (
          <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Input small style={{ flex: 1 }} value={v.name} placeholder="Size name (e.g. Medium)" onChangeText={(t) => patchVariant(idx, { name: t })} />
            <Input small style={{ width: 90 }} value={v.price} keyboardType="decimal-pad" placeholder="Price ₹" onChangeText={(t) => patchVariant(idx, { price: t })} />
            {removeText(() => setVariants((prev) => prev.filter((_, i) => i !== idx)), `Remove size ${v.name || idx + 1}`)}
          </View>
        ))}
      </Panel>

      <Panel title="Customizations & Add-ons" subtitle="Let customers pick crust, extra toppings, spicy level, extra onion, etc.">
        <ChipRow scroll={false}>
          {Object.entries(CUSTOMIZATION_PRESETS).map(([key, preset]) => (
            <Btn key={key} size="sm" variant="secondary" title={`+ ${preset.label}`} onPress={() => setGroups((prev) => [...prev, clonePreset(preset.group)])} />
          ))}
          <Btn
            size="sm"
            variant="ghost"
            title="+ Custom Group"
            onPress={() => setGroups((prev) => [...prev, { name: '', selectionType: 'multiple', required: false, options: [{ name: '', price: '0', isDefault: false, isAvailable: true }] }])}
          />
        </ChipRow>
        {groups.map((grp, gIdx) => (
          <View key={gIdx} style={{ borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, padding: 10, gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Input small style={{ flex: 1 }} value={grp.name} placeholder="Group name (e.g. Extra Toppings)" onChangeText={(t) => patchGroup(gIdx, { name: t })} />
              {removeText(() => setGroups((prev) => prev.filter((_, i) => i !== gIdx)), `Remove group ${grp.name || gIdx + 1}`)}
            </View>
            <ChipRow scroll={false}>
              <Chip label="Single" active={grp.selectionType === 'single'} onPress={() => patchGroup(gIdx, { selectionType: 'single' })} />
              <Chip label="Multiple" active={grp.selectionType === 'multiple'} onPress={() => patchGroup(gIdx, { selectionType: 'multiple' })} />
              <Chip label={grp.required ? 'Required' : 'Optional'} active={grp.required} onPress={() => patchGroup(gIdx, { required: !grp.required })} />
            </ChipRow>
            {(grp.options ?? []).map((opt, oIdx) => (
              <View key={oIdx} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Input small style={{ flex: 1 }} value={opt.name} placeholder="Option (e.g. Extra Cheese)" onChangeText={(t) => patchOption(gIdx, oIdx, { name: t })} />
                <Input small style={{ width: 76 }} value={toStr(opt.price)} keyboardType="decimal-pad" placeholder="+ ₹" onChangeText={(t) => patchOption(gIdx, oIdx, { price: t })} />
                {removeText(() => patchGroup(gIdx, { options: grp.options.filter((_, oi) => oi !== oIdx) }), `Remove option ${opt.name || oIdx + 1}`)}
              </View>
            ))}
            <Pressable
              accessibilityRole="button"
              onPress={() => patchGroup(gIdx, { options: [...(grp.options ?? []), { name: '', price: '0', isDefault: false, isAvailable: true }] })}
            >
              <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '700' }}>+ Add option</Text>
            </Pressable>
          </View>
        ))}
      </Panel>

      <Panel title="Combo Deal" subtitle="Bundle multiple dishes into one meal deal." right={<TogglePill value={isCombo} onChange={setIsCombo} onLabel="Combo On" offLabel="Off" />}>
        {isCombo ? (
          <>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <SelectField
                  small
                  title="Pick a dish to bundle"
                  placeholder="Pick a dish to bundle…"
                  value={comboPickId}
                  onChange={setComboPickId}
                  options={allItems.filter((it) => it.id !== initial?.id).map((it) => ({ value: it.id, label: `${it.name} (₹${it.price})` }))}
                />
              </View>
              <Btn size="sm" variant="secondary" title="Add" disabled={!comboPickId} onPress={addComboDish} />
            </View>
            {comboItems.map((ci, idx) => (
              <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 8 }}>
                <Text numberOfLines={1} style={{ flex: 1, color: colors.text, fontSize: 12, fontWeight: '600' }}>{ci.quantity}× {ci.name}</Text>
                {removeText(() => setComboItems((prev) => prev.filter((_, i) => i !== idx)), `Remove ${ci.name} from combo`)}
              </View>
            ))}
          </>
        ) : null}
      </Panel>

      <Panel
        title="Timed Offer / Discount"
        subtitle={`e.g. ₹${previewBase} with ${discountValue || 0}${discountType === 'percentage' ? '%' : '₹'} off → Grab it at ₹${previewFinal}`}
        right={<TogglePill value={discountEnabled} onChange={setDiscountEnabled} tone="success" onLabel="Offer Active" offLabel="Off" />}
      >
        {discountEnabled ? (
          <>
            <ChipRow scroll={false}>
              <Chip label="Percentage (%)" active={discountType === 'percentage'} onPress={() => setDiscountType('percentage')} />
              <Chip label="Flat amount (₹)" active={discountType === 'flat'} onPress={() => setDiscountType('flat')} />
            </ChipRow>
            <Input value={discountValue} onChangeText={setDiscountValue} keyboardType="decimal-pad" placeholder="30" />
            <Input value={discountLabel} onChangeText={setDiscountLabel} placeholder={`Promo badge (e.g. Grab it at ₹${previewFinal})`} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Field label="Starts at (optional)" style={{ flex: 1 }}>
                <Input small value={startsAt} onChangeText={setStartsAt} placeholder="YYYY-MM-DD HH:MM" autoCapitalize="none" />
              </Field>
              <Field label="Ends at (optional)" style={{ flex: 1 }}>
                <Input small value={endsAt} onChangeText={setEndsAt} placeholder="YYYY-MM-DD HH:MM" autoCapitalize="none" />
              </Field>
            </View>
          </>
        ) : null}
      </Panel>

      <Panel
        title="Inventory Auto-Deduction (Stock / Recipe Link)"
        subtitle="Automatically deducts linked stock when an order is placed (supports pack & ml/l/g/kg conversion)."
      >
        {inventoryItems.length === 0 ? (
          <Text style={{ color: colors.textMuted, fontSize: 11 }}>No inventory items found in this branch yet. Add items in Inventory first.</Text>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <SelectField
                  small
                  title="Select inventory item to link"
                  placeholder="Select inventory item to link…"
                  value={ingPickId}
                  onChange={setIngPickId}
                  options={inventoryItems.map((inv) => ({
                    value: inv.id,
                    label: inv.name,
                    description: `${inv.currentStock} ${inv.unit}${inv.packUnit ? ` · ${inv.packSize} ${inv.packUnit}/${inv.unit}` : ''}`,
                  }))}
                />
              </View>
              <Btn size="sm" variant="secondary" title="+ Link Stock" disabled={!ingPickId} onPress={addIngredient} />
            </View>
            {ingredients.map((ing, idx) => {
              const targetValue = ing.variantName ? `v:${ing.variantName}` : ing.customizationOption ? `c:${ing.customizationOption}` : 'all';
              return (
                <View key={`${ing.inventoryItemId}-${idx}`} style={{ borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, padding: 10, gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text numberOfLines={1} style={{ flex: 1, color: colors.text, fontSize: 12, fontWeight: '700' }}>{ing.name || 'Inventory Item'}</Text>
                    {removeText(() => setIngredients((prev) => prev.filter((_, i) => i !== idx)), `Unlink ${ing.name}`)}
                  </View>
                  <SelectField
                    small
                    title="Deduct when"
                    value={targetValue}
                    onChange={(val) => {
                      if (val.startsWith('v:')) patchIngredient(idx, { variantName: val.slice(2), customizationOption: '' });
                      else if (val.startsWith('c:')) patchIngredient(idx, { variantName: '', customizationOption: val.slice(2) });
                      else patchIngredient(idx, { variantName: '', customizationOption: '' });
                    }}
                    options={targetOptions}
                  />
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Input small style={{ width: 90 }} keyboardType="decimal-pad" value={ing.quantityPerUnit} onChangeText={(t) => patchIngredient(idx, { quantityPerUnit: t })} />
                    <ChipRow>
                      {INGREDIENT_UNITS.map((u) => (
                        <Chip key={u} label={u} active={(ing.unit || 'pcs') === u} onPress={() => patchIngredient(idx, { unit: u })} />
                      ))}
                    </ChipRow>
                  </View>
                </View>
              );
            })}
          </>
        )}
      </Panel>
    </FormSheet>
  );
}
