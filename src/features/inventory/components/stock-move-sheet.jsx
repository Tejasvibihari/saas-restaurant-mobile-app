import { useState } from 'react';
import { Text, View } from 'react-native';
import { Btn, Field, FormSheet, Input, Notice } from '../../../components/ui/controls';
import { inventoryApi } from '../../../services/api';
import { useTheme } from '../../../theme/ThemeProvider';
import { radius } from '../../../theme/tokens';
import { MOVE_TYPES, formatCurrency, formatQty, unitLabel } from '../inventory-config';
import { ItemAvatar, QuantityStepper, Segmented } from './inventory-shared';

/** Add / Use / Waste / Correct – one sheet, one big number. */
export function StockMoveSheet({ visible, item, type, onClose, onSaved }) {
  if (!visible || !item) return null;
  return <MoveForm key={`${item.id}-${type}`} item={item} initialType={type} onClose={onClose} onSaved={onSaved} />;
}

function MoveForm({ item, initialType, onClose, onSaved }) {
  const { colors } = useTheme();
  const [type, setType] = useState(initialType);
  const [quantity, setQuantity] = useState(initialType === 'adjustment' ? String(item.currentStock) : '');
  const [unitCost, setUnitCost] = useState(item.costPerUnit ? String(item.costPerUnit) : '');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const unit = unitLabel(item.unit);
  const meta = MOVE_TYPES[type];
  const qty = Number(quantity);
  const isRemoval = type === 'usage' || type === 'wastage';
  const preview =
    Number.isNaN(qty) || quantity === ''
      ? null
      : type === 'restock'
        ? item.currentStock + qty
        : isRemoval
          ? Math.max(0, item.currentStock - qty)
          : qty;

  const submit = async () => {
    if (quantity === '' || Number.isNaN(qty) || qty < 0 || (type !== 'adjustment' && qty === 0)) {
      setError('Please enter a quantity.');
      return;
    }
    if (isRemoval && qty > item.currentStock + 1e-9) {
      setError(`Only ${formatQty(item.currentStock)} ${unit} is in stock.`);
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await inventoryApi.adjust(item.id, {
        type,
        quantity: qty,
        ...(type === 'restock' && unitCost !== '' ? { unitCost: Number(unitCost) } : {}),
        note,
      });
      const verb = type === 'restock' ? 'Added' : type === 'adjustment' ? 'Count saved for' : 'Removed from';
      onSaved?.(
        type === 'adjustment'
          ? `${verb} ${item.name}: now ${formatQty(res.currentStock)} ${unit}.`
          : `${verb} ${item.name}: ${formatQty(qty)} ${unit}. Now ${formatQty(res.currentStock)} ${unit}.`,
        res.menuSync,
      );
    } catch (err) {
      setError(err?.message || "Couldn't update stock.");
    } finally {
      setSaving(false);
    }
  };

  const quick = ['kg', 'l'].includes(item.unit) ? [0.5, 1, 5] : ['g', 'ml'].includes(item.unit) ? [100, 250, 500] : [1, 6, 12, 24];

  return (
    <FormSheet
      visible
      onClose={onClose}
      dismissible={!saving}
      title={meta.title}
      subtitle={item.name}
      footer={
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
          <Btn title="Cancel" variant="ghost" onPress={onClose} disabled={saving} />
          <Btn title={meta.button} onPress={submit} loading={saving} />
        </View>
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
        <ItemAvatar category={item.category} size="sm" />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>{item.name}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>
            In stock now: <Text style={{ color: colors.text, fontWeight: '800' }}>{formatQty(item.currentStock)} {unit}</Text>
          </Text>
        </View>
      </View>

      {isRemoval ? (
        <Segmented
          value={type}
          onChange={setType}
          options={[
            { id: 'usage', label: 'Used in kitchen' },
            { id: 'wastage', label: 'Wasted / spoiled' },
          ]}
        />
      ) : null}

      {error ? <Notice tone="error">{error}</Notice> : null}

      <Field label={meta.verb}>
        <QuantityStepper
          value={quantity}
          onChange={setQuantity}
          unit={unit}
          quickValues={type === 'adjustment' ? [] : quick}
          step={['g', 'ml'].includes(item.unit) ? 50 : 1}
          autoFocus
        />
        {item.packUnit && Number(item.packSize) > 0 && qty > 0 ? (
          <Text style={{ color: colors.textMuted, fontSize: 11 }}>
            = {formatQty(qty * item.packSize)} {unitLabel(item.packUnit)}
          </Text>
        ) : null}
      </Field>

      {type === 'restock' ? (
        <Field label={`Price per ${unit} this time (₹)`} hint="Optional. Keeps your stock value and dish cost correct.">
          <Input value={unitCost} onChangeText={setUnitCost} keyboardType="decimal-pad" placeholder="0" />
          {qty > 0 && Number(unitCost) > 0 ? (
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>
              Bill total: <Text style={{ color: colors.text, fontWeight: '800' }}>{formatCurrency(qty * Number(unitCost))}</Text>
            </Text>
          ) : null}
        </Field>
      ) : null}

      <Field label="Note (optional)">
        <Input
          value={note}
          onChangeText={setNote}
          maxLength={250}
          placeholder={type === 'restock' ? 'e.g. Morning delivery' : type === 'wastage' ? 'e.g. Milk went sour' : 'e.g. Staff meal'}
        />
      </Field>

      {preview !== null ? (
        <View style={{ borderRadius: radius.sm, backgroundColor: colors.surfaceMuted, paddingHorizontal: 14, paddingVertical: 10 }}>
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>
            Stock after saving: <Text style={{ color: colors.text, fontWeight: '800' }}>{formatQty(preview)} {unit}</Text>
          </Text>
        </View>
      ) : null}
    </FormSheet>
  );
}
