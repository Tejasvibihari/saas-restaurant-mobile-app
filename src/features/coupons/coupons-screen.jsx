import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { AppModal, DialogButton } from '../../components/ui/AppModal';
import { Spinner } from '../../components/ui/Spinner';
import { couponsApi } from '../../services/api';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';

export function CouponsScreen() {
  const { colors } = useTheme();
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState('percentage');
  const [discountValue, setDiscountValue] = useState('');
  const [minOrderAmount, setMinOrderAmount] = useState('');
  const [maxDiscountAmount, setMaxDiscountAmount] = useState('');
  const [usageLimit, setUsageLimit] = useState('');
  const [formErr, setFormErr] = useState('');
  const [saving, setSaving] = useState(false);

  const loadCoupons = useCallback(async () => {
    setError('');
    try {
      const res = await couponsApi.list();
      setCoupons(Array.isArray(res?.coupons) ? res.coupons : []);
    } catch (err) {
      setError(err?.message || "Couldn't load coupons.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => loadCoupons(), 0);
    return () => clearTimeout(t);
  }, [loadCoupons]);

  const createCoupon = async () => {
    setFormErr('');
    const cleanCode = code.trim().toUpperCase();
    const val = Number(discountValue);
    if (!cleanCode) return setFormErr('Coupon code is required.');
    if (Number.isNaN(val) || val <= 0) return setFormErr('Enter a valid discount value.');
    setSaving(true);
    try {
      await couponsApi.create({
        code: cleanCode,
        discountType,
        discountValue: val,
        minOrderAmount: Number(minOrderAmount) || 0,
        maxDiscountAmount: maxDiscountAmount ? Number(maxDiscountAmount) : null,
        usageLimit: usageLimit ? Number(usageLimit) : null,
        isActive: true,
      });
      setModalOpen(false);
      setCode('');
      setDiscountValue('');
      setMinOrderAmount('');
      setMaxDiscountAmount('');
      setUsageLimit('');
      await loadCoupons();
    } catch (err) {
      setFormErr(err?.message || "Couldn't create coupon.");
    } finally {
      setSaving(false);
    }
  };

  const styles = makeStyles(colors);

  return (
    <View style={styles.root}>
      <PageHeader
        eyebrow="PROMOTIONS"
        title="Coupons"
        description="Create promo codes, set minimum order & max discount limits, and track usage."
        action={
          <Pressable
            onPress={() => {
              setFormErr('');
              setModalOpen(true);
            }}
            style={styles.addBtn}
          >
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text style={styles.addBtnText}>New Coupon</Text>
          </Pressable>
        }
      />

      {loading && coupons.length === 0 ? (
        <SectionCard>
          <Spinner size="large" label="Loading coupons…" />
        </SectionCard>
      ) : error ? (
        <SectionCard>
          <Text style={styles.errorText}>{error}</Text>
        </SectionCard>
      ) : coupons.length === 0 ? (
        <SectionCard>
          <Text style={styles.emptyText}>No coupons created yet. Tap &ldquo;+ New Coupon&rdquo; to add one.</Text>
        </SectionCard>
      ) : (
        <View style={styles.list}>
          {coupons.map((c) => (
            <View key={c.id || c._id} style={styles.card}>
              <View style={styles.topRow}>
                <View>
                  <Text style={styles.code}>{c.code}</Text>
                  <Text style={styles.meta}>
                    {c.discountType === 'percentage'
                      ? `${c.discountValue}% off`
                      : `₹${c.discountValue} flat off`}
                    {c.minOrderAmount > 0 ? ` · Min ₹${c.minOrderAmount}` : ''}
                    {c.maxDiscountAmount ? ` · Max ₹${c.maxDiscountAmount}` : ''}
                  </Text>
                  <Text style={styles.meta}>
                    Used: {c.usedCount ?? 0}
                    {c.usageLimit ? ` / ${c.usageLimit}` : ' times'}
                  </Text>
                </View>
                <Pressable
                  onPress={async () => {
                    await couponsApi.update(c.id || c._id, { isActive: !c.isActive });
                    loadCoupons();
                  }}
                  style={[
                    styles.badge,
                    { backgroundColor: c.isActive ? colors.successSoft : colors.surfaceMuted },
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      { color: c.isActive ? colors.success : colors.textMuted },
                    ]}
                  >
                    {c.isActive ? 'Active' : 'Paused'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      )}

      <AppModal
        visible={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title="Create Coupon"
        actions={
          <>
            <DialogButton title="Cancel" variant="secondary" onPress={() => setModalOpen(false)} />
            <DialogButton title={saving ? 'Saving…' : 'Create'} onPress={createCoupon} />
          </>
        }
      >
        <ScrollView style={{ maxHeight: 340 }} keyboardShouldPersistTaps="handled">
          <View style={styles.modalForm}>
            {formErr ? <Text style={styles.errorText}>{formErr}</Text> : null}
            <Text style={styles.label}>Coupon Code *</Text>
            <TextInput
              value={code}
              onChangeText={(v) => setCode(v.toUpperCase())}
              placeholder="e.g. WELCOME10"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="characters"
              style={styles.input}
            />
            <View style={styles.row}>
              {[
                { id: 'percentage', label: '% Percent' },
                { id: 'flat', label: '₹ Flat' },
              ].map((t) => (
                <Pressable
                  key={t.id}
                  onPress={() => setDiscountType(t.id)}
                  style={[styles.chip, discountType === t.id && styles.chipActive]}
                >
                  <Text style={[styles.chipText, discountType === t.id && styles.chipTextActive]}>
                    {t.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.label}>Discount Value *</Text>
            <TextInput
              value={discountValue}
              onChangeText={setDiscountValue}
              keyboardType="decimal-pad"
              placeholder="e.g. 10"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
            <Text style={styles.label}>Min Order Amount (₹, optional)</Text>
            <TextInput
              value={minOrderAmount}
              onChangeText={setMinOrderAmount}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
            <Text style={styles.label}>Max Discount (₹, optional)</Text>
            <TextInput
              value={maxDiscountAmount}
              onChangeText={setMaxDiscountAmount}
              keyboardType="decimal-pad"
              placeholder="No cap"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
            <Text style={styles.label}>Total Usage Limit (optional)</Text>
            <TextInput
              value={usageLimit}
              onChangeText={setUsageLimit}
              keyboardType="number-pad"
              placeholder="Unlimited"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
          </View>
        </ScrollView>
      </AppModal>
    </View>
  );
}

function makeStyles(colors) {
  return StyleSheet.create({
    root: { gap: 12 },
    addBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.sm,
      backgroundColor: colors.accent,
    },
    addBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    list: { gap: 10 },
    card: {
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 12,
    },
    topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    code: { color: colors.text, fontSize: 15, fontWeight: '800' },
    meta: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
    badge: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
    badgeText: { fontSize: 11, fontWeight: '800' },
    errorText: { color: colors.danger, fontSize: 12, fontWeight: '700' },
    emptyText: { color: colors.textMuted, fontSize: 12, textAlign: 'center', paddingVertical: 16 },
    modalForm: { gap: 10 },
    label: { color: colors.text, fontSize: 12, fontWeight: '700' },
    input: {
      minHeight: 42,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 12,
      color: colors.text,
      fontSize: 13,
    },
    row: { flexDirection: 'row', gap: 8 },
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
  });
}
