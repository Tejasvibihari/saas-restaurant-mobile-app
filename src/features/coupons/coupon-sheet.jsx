import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Field, FormSheet, Input, Notice, SelectField } from '../../components/ui/controls';
import { DateField, Segmented, ToggleRow } from '../../components/ui/form-fields';
import { couponsApi } from '../../services/api';

const digits = (text) => text.replace(/\D/g, '');
const decimal = (text) => text.replace(/[^\d.]/g, '');
const toText = (n) => (n === null || n === undefined ? '' : String(n));
const toDate = (value) => (value ? new Date(value) : null);

export function CouponSheet({ coupon, branches, lockBranch, onClose, onSaved }) {
  const [form, setForm] = useState(() => ({
    code: coupon?.code ?? '',
    title: coupon?.title ?? '',
    description: coupon?.description ?? '',
    branchId: coupon?.branchId ?? '',
    discountType: coupon?.discountType ?? 'percentage',
    discountValue: toText(coupon?.discountValue),
    maxDiscount: toText(coupon?.maxDiscount),
    minOrderAmount: toText(coupon?.minOrderAmount ?? 0),
    validFrom: toDate(coupon?.validFrom),
    validUntil: toDate(coupon?.validUntil),
    usageLimit: toText(coupon?.usageLimit),
    perUserLimit: toText(coupon?.perUserLimit),
    isActive: coupon ? coupon.isActive !== false : true,
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const isPercent = form.discountType === 'percentage';
  const code = form.code.trim().toUpperCase();
  const discountValue = Number(form.discountValue);

  const findProblem = () => {
    if (code.length < 3) return 'Coupon code must be at least 3 characters.';
    if (!(discountValue > 0)) return 'Enter a discount greater than 0.';
    if (isPercent && discountValue > 100) return 'Percentage discount cannot exceed 100%.';
    if (form.validFrom && form.validUntil && form.validUntil <= form.validFrom) return '"Valid until" must be after "Valid from".';
    return '';
  };

  const save = async () => {
    const problem = findProblem();
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      const payload = {
        ...form,
        code,
        discountValue,
        branchId: form.branchId || null,
        maxDiscount: isPercent && form.maxDiscount ? Number(form.maxDiscount) : null,
        minOrderAmount: Number(form.minOrderAmount) || 0,
        usageLimit: form.usageLimit ? Number(form.usageLimit) : null,
        perUserLimit: form.perUserLimit ? Number(form.perUserLimit) : null,
      };
      await (coupon ? couponsApi.update(coupon.id, payload) : couponsApi.create(payload));
      onSaved();
    } catch (err) {
      setError(err?.message || "Couldn't save coupon.");
      setSaving(false);
    }
  };

  return (
    <FormSheet
      visible
      dismissible={!saving}
      onClose={onClose}
      title={coupon ? `Edit Coupon ${coupon.code}` : 'Create Coupon'}
      footer={
        <View style={{ gap: 10 }}>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Btn title={coupon ? 'Save Changes' : 'Create Coupon'} loading={saving} onPress={save} />
        </View>
      }
    >
      <Field label="Coupon code *">
        <Input value={form.code} onChangeText={(t) => set('code')(t.toUpperCase())} placeholder="e.g. WELCOME20" autoCapitalize="characters" autoCorrect={false} maxLength={30} />
      </Field>
      <Field label="Title">
        <Input value={form.title} onChangeText={set('title')} placeholder="e.g. Weekend 20% Off" maxLength={100} />
      </Field>
      {lockBranch ? null : (
        <Field label="Branch">
          <SelectField title="Branch" value={form.branchId} onChange={set('branchId')} options={[{ value: '', label: 'All Branches' }, ...branches.map((b) => ({ value: b.id, label: b.name }))]} />
        </Field>
      )}
      <Field label="Discount type *">
        <Segmented
          value={form.discountType}
          onChange={set('discountType')}
          options={[
            { value: 'percentage', label: 'Percentage (%)' },
            { value: 'flat', label: 'Flat Amount (₹)' },
          ]}
        />
      </Field>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Field label={isPercent ? 'Discount % *' : 'Discount ₹ *'} style={{ flex: 1 }}>
          <Input value={form.discountValue} onChangeText={(t) => set('discountValue')(decimal(t))} keyboardType="decimal-pad" />
        </Field>
        {isPercent ? (
          <Field label="Max discount (₹)" style={{ flex: 1 }}>
            <Input value={form.maxDiscount} onChangeText={(t) => set('maxDiscount')(decimal(t))} keyboardType="decimal-pad" placeholder="No cap" />
          </Field>
        ) : null}
      </View>
      <Field label="Minimum order (₹)">
        <Input value={form.minOrderAmount} onChangeText={(t) => set('minOrderAmount')(decimal(t))} keyboardType="decimal-pad" />
      </Field>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Field label="Total usage limit" style={{ flex: 1 }}>
          <Input value={form.usageLimit} onChangeText={(t) => set('usageLimit')(digits(t))} keyboardType="number-pad" placeholder="Unlimited" />
        </Field>
        <Field label="Per customer limit" style={{ flex: 1 }}>
          <Input value={form.perUserLimit} onChangeText={(t) => set('perUserLimit')(digits(t))} keyboardType="number-pad" placeholder="Unlimited" />
        </Field>
      </View>
      <DateField label="Valid from" withTime clearable placeholder="Starts immediately" value={form.validFrom} onChange={set('validFrom')} />
      <DateField label="Valid until" withTime clearable placeholder="Never expires" defaultTime={[23, 55]} value={form.validUntil} onChange={set('validUntil')} />
      <ToggleRow label="Coupon is active" value={form.isActive} onChange={set('isActive')} />
    </FormSheet>
  );
}
