import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { AppModal } from '../../components/ui/AppModal';
import { Spinner } from '../../components/ui/Spinner';
import { Badge, Btn, Notice } from '../../components/ui/controls';
import { useConfirm } from '../../components/ui/form-fields';
import { couponsApi } from '../../services/api';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';
import { useAuth } from '../auth/AuthProvider';
import { CouponSheet } from './coupon-sheet';

function formatCurrency(val) {
  return `₹${(Number(val) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function formatWhen(value) {
  return value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '';
}

export function CouponsScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  // Restaurant-wide coupons belong to the owner; a branch manager can only view them.
  const isBranchManager = user?.userType === 'branch_manager';
  const [confirm, confirmNode] = useConfirm();
  const [coupons, setCoupons] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [sheet, setSheet] = useState(null); // { coupon: null | coupon }
  const [history, setHistory] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await couponsApi.list();
      setCoupons(Array.isArray(res?.coupons) ? res.coupons : []);
      setBranches(Array.isArray(res?.branches) ? res.branches : []);
    } catch (err) {
      setError(err?.message || "Couldn't load coupons.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const toggleActive = async (coupon) => {
    setBusyId(coupon.id);
    try {
      await couponsApi.update(coupon.id, { isActive: !coupon.isActive });
      await load();
    } catch (err) {
      setError(err?.message || "Couldn't update the coupon.");
    } finally {
      setBusyId('');
    }
  };

  const askDelete = (coupon) =>
    confirm({
      title: `Delete coupon ${coupon.code}?`,
      message: 'Customers will no longer be able to apply this coupon.',
      confirmLabel: 'Delete Coupon',
      destructive: true,
      onConfirm: async () => {
        await couponsApi.remove(coupon.id);
        await load();
      },
    });

  const activeCount = coupons.filter((c) => c.isActive).length;
  const totalUsed = coupons.reduce((sum, c) => sum + (c.usedCount || 0), 0);
  const totalDiscount = coupons.reduce((sum, c) => sum + (c.totalDiscountGiven || 0), 0);

  return (
    <View style={{ gap: 12 }}>
      <PageHeader
        eyebrow="MANAGE"
        title="Coupons & Promo Codes"
        description="Discount codes with minimum order, max discount caps, validity dates, and redemption tracking."
        action={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn size="sm" variant="secondary" icon="refresh-outline" title="Refresh" onPress={load} />
            <Btn size="sm" icon="add" title="Create Coupon" onPress={() => setSheet({ coupon: null })} />
          </View>
        }
      />

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Stat label="Active" value={activeCount} note={`${coupons.length} total`} />
        <Stat label="Redeemed" value={totalUsed} note="orders" />
        <Stat label="Discount given" value={formatCurrency(totalDiscount)} note="total savings" />
      </View>

      {error ? <Notice tone="error" onClose={() => setError('')}>{error}</Notice> : null}

      {loading ? (
        <SectionCard>
          <Spinner size="large" label="Loading coupons…" />
        </SectionCard>
      ) : null}
      {!loading && !error && coupons.length === 0 ? (
        <SectionCard>
          <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700', textAlign: 'center' }}>No coupons yet</Text>
          <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center', marginTop: 4, marginBottom: 14 }}>
            Create your first promo code (e.g. SAVE20) with a minimum order, max discount, and expiry date.
          </Text>
          <Btn icon="add" title="Create Coupon" onPress={() => setSheet({ coupon: null })} />
        </SectionCard>
      ) : null}

      {coupons.map((c) => (
        <CouponCard
          key={c.id}
          coupon={c}
          busy={busyId === c.id}
          readOnly={isBranchManager && !c.branchId}
          onHistory={() => setHistory(c)}
          onToggle={() => toggleActive(c)}
          onEdit={() => setSheet({ coupon: c })}
          onDelete={() => askDelete(c)}
        />
      ))}

      {sheet ? (
        <CouponSheet
          coupon={sheet.coupon}
          branches={branches}
          lockBranch={isBranchManager}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null);
            load();
          }}
        />
      ) : null}

      <AppModal
        visible={Boolean(history)}
        onClose={() => setHistory(null)}
        title={`Usage History — ${history?.code ?? ''}`}
        description={`Used ${history?.usedCount ?? 0} time(s) · Total saved ${formatCurrency(history?.totalDiscountGiven)}`}
        actions={<Btn variant="secondary" title="Close" onPress={() => setHistory(null)} />}
      >
        <ScrollView style={{ maxHeight: 380 }}>
          {history && !history.recentRedemptions?.length ? (
            <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center', paddingVertical: 20 }}>No orders have used this coupon yet.</Text>
          ) : null}
          {(history?.recentRedemptions ?? []).map((r, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 10, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>{r.orderNumber || 'Order'} · {r.customerName || 'Guest'}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>{[r.customerPhone, formatWhen(r.usedAt)].filter(Boolean).join(' · ')}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: colors.success, fontSize: 12, fontWeight: '800' }}>-{formatCurrency(r.discountAmount)}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>Total: {formatCurrency(r.orderTotal)}</Text>
              </View>
            </View>
          ))}
        </ScrollView>
      </AppModal>
      {confirmNode}
    </View>
  );
}

function Stat({ label, value, note }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 0, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
      <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 11, fontWeight: '600' }}>{label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.text, fontSize: 19, fontWeight: '800', marginTop: 4 }}>{value}</Text>
      <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 10, marginTop: 2 }}>{note}</Text>
    </View>
  );
}

function CouponCard({ coupon: c, busy, readOnly, onHistory, onToggle, onEdit, onDelete }) {
  const { colors } = useTheme();
  const discount =
    c.discountType === 'percentage'
      ? `${c.discountValue}% OFF${c.maxDiscount ? ` (up to ₹${c.maxDiscount})` : ''}`
      : `₹${c.discountValue} OFF`;
  const validity = [
    c.validFrom ? `From ${formatWhen(c.validFrom)}` : '',
    c.validUntil ? `Until ${formatWhen(c.validUntil)}` : '',
    c.perUserLimit ? `Max ${c.perUserLimit}x per customer` : '',
  ].filter(Boolean);
  const facts = [
    ['Min order', c.minOrderAmount > 0 ? formatCurrency(c.minOrderAmount) : 'None'],
    ['Used', c.usageLimit ? `${c.usedCount} / ${c.usageLimit}` : `${c.usedCount} (Unlimited)`],
    ['Total saved', formatCurrency(c.totalDiscountGiven)],
    ['Scope', c.branchName],
  ];
  return (
    <SectionCard style={{ padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <Text selectable style={{ color: colors.text, fontSize: 16, fontWeight: '800', letterSpacing: 0.5 }}>{c.code}</Text>
        <Badge label={c.isActive ? 'Active' : 'Paused'} tone={c.isActive ? 'success' : 'neutral'} />
        <Badge label={discount} tone="accent" />
      </View>
      {c.title ? <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{c.title}</Text> : null}
      {c.description ? <Text style={{ color: colors.textMuted, fontSize: 12 }}>{c.description}</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, padding: 10, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted }}>
        {facts.map(([label, value]) => (
          <View key={label} style={{ width: '50%', paddingRight: 8 }}>
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>{label}</Text>
            <Text numberOfLines={1} style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>{value}</Text>
          </View>
        ))}
      </View>
      {validity.length ? <Text style={{ color: colors.textMuted, fontSize: 11, lineHeight: 16 }}>{validity.join(' · ')}</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Btn size="sm" variant="secondary" icon="time-outline" title={`History (${c.recentRedemptions?.length ?? 0})`} onPress={onHistory} />
        {readOnly ? (
          <Text style={{ color: colors.textMuted, fontSize: 11, alignSelf: 'center', flexShrink: 1 }}>All-branch coupon · managed by the owner</Text>
        ) : (
          <>
            <Btn size="sm" variant="secondary" title={c.isActive ? 'Pause' : 'Activate'} loading={busy} onPress={onToggle} />
            <Btn size="sm" variant="secondary" icon="create-outline" title="Edit" onPress={onEdit} />
            <Btn size="sm" variant="dangerSoft" icon="trash-outline" accessibilityLabel={`Delete ${c.code}`} onPress={onDelete} />
          </>
        )}
      </View>
    </SectionCard>
  );
}
