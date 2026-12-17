import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { AppModal, DialogButton } from '../../components/ui/AppModal';
import { ConfirmationModal } from '../../components/ui/FeedbackDialogs';
import { Spinner } from '../../components/ui/Spinner';
import { canAccessPath } from '../../config/navigation';
import { useAuth } from '../../features/auth/AuthProvider';
import { ordersApi, settingsApi, tablesApi } from '../../services/api';
import { subscribeOrderUpdates } from '../../services/notifications/order-notifications';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';

const STATUS_TABS = [
  { id: 'active', label: 'Active Orders' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'all', label: 'All' },
];

const NEXT_STATUS = {
  placed: { next: 'preparing', label: 'Start Preparing' },
  preparing: { next: 'ready', label: 'Mark Ready' },
  ready: { next: 'served', label: 'Mark Served' },
  served: { next: 'completed', label: 'Bill Settle' },
};

const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '');

function resolveImageUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  const val = raw.trim();
  if (val.startsWith('/uploads/') && BASE_URL) return `${BASE_URL}${val}`;
  return val;
}

function formatCurrency(val) {
  const n = Number(val) || 0;
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

/** Heading lines for the receipt; falls back to whichever name exists. */
function receiptNames(inv, display) {
  const restaurant = inv.restaurantName || '';
  const branch = inv.branchName || '';
  if (display === 'branch') return { title: branch || restaurant || 'Restaurant', subtitle: '' };
  if (display === 'restaurant') return { title: restaurant || branch || 'Restaurant', subtitle: '' };
  return { title: restaurant || 'Restaurant', subtitle: branch };
}

function formatDateTime(value) {
  const d = value ? new Date(value) : new Date();
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString();
}

function receiptOrderType(order) {
  if (order.orderType === 'takeaway') return 'Takeaway';
  if (order.orderType === 'delivery') return 'Delivery';
  return `Table ${order.tableNumber ?? '—'}`;
}

function getStatusTone(status, colors) {
  if (status === 'cancelled') return { bg: colors.dangerSoft, fg: colors.danger };
  if (status === 'completed' || status === 'ready' || status === 'served') {
    return { bg: colors.successSoft, fg: colors.success };
  }
  if (status === 'placed') return { bg: colors.accentSoft, fg: colors.accent };
  return { bg: colors.warningSoft, fg: colors.warning };
}

export function OrdersScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();

  const isOwnerOrManager =
    user?.userType === 'admin' ||
    user?.userType === 'branch_manager' ||
    (!user?.userType && user?.role === 'admin');
  const perms = Array.isArray(user?.permissions) ? user.permissions : [];
  const canTakeOrder = useMemo(() => canAccessPath(user, '/take-order'), [user]);
  const canUpdateStatus =
    isOwnerOrManager ||
    perms.includes('*') ||
    perms.includes('orders.update_status') ||
    perms.includes('kitchen.kds') ||
    perms.includes('billing.collect');
  const canVerifyPayment =
    isOwnerOrManager ||
    perms.includes('*') ||
    perms.includes('billing.collect') ||
    perms.includes('orders.update_status');
  const canApplyDiscount =
    isOwnerOrManager ||
    user?.role === 'cashier' ||
    perms.includes('*') ||
    perms.includes('billing.collect');
  const [branches, setBranches] = useState([]);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [deliveryEnabled, setDeliveryEnabled] = useState(false);
  const [previewOrder, setPreviewOrder] = useState(null);
  const [invoiceOrder, setInvoiceOrder] = useState(null);
  const [receiptNameDisplay, setReceiptNameDisplay] = useState('both');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [discountOrder, setDiscountOrder] = useState(null);
  const [discountType, setDiscountType] = useState('percentage');
  const [discountValue, setDiscountValue] = useState('');
  const [discountError, setDiscountError] = useState('');

  useEffect(() => {
    ordersApi
      .platformFeatures()
      .then((res) => setDeliveryEnabled(Boolean(res?.deliveryEnabled)))
      .catch(() => {});
    tablesApi
      .getOverview()
      .then((res) => {
        const list = Array.isArray(res?.branches) ? res.branches : [];
        setBranches(list);
        if (list.length > 0) {
          const main = list.find((b) => b.isMainBranch) ?? list[0];
          setSelectedBranchId((prev) => prev || main._id || main.id || '');
        }
      })
      .catch(() => {});
  }, []);

  // The saved choice lives in web admin Settings > Billing & Receipts.
  const invoiceOrderId = invoiceOrder?.id;
  useEffect(() => {
    if (!invoiceOrderId) return undefined;
    let active = true;
    settingsApi
      .get()
      .then((res) => {
        const value = res?.settings?.billing?.receiptNameDisplay;
        if (active && value) setReceiptNameDisplay(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [invoiceOrderId]);

  const loadOrders = useCallback(async () => {
    setError('');
    try {
      const res = await ordersApi.list({
        status: statusFilter,
        branchId: selectedBranchId || undefined,
      });
      setOrders(Array.isArray(res?.orders) ? res.orders : []);
    } catch (err) {
      setError(err?.message || "Couldn't load orders.");
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId, statusFilter]);

  useEffect(() => {
    const initial = setTimeout(() => {
      setLoading(true);
      loadOrders();
    }, 0);
    const timer = setInterval(loadOrders, 3000);
    const unsubscribe = subscribeOrderUpdates(loadOrders);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
      unsubscribe();
    };
  }, [loadOrders]);

  const handleStatusChange = async (order, nextStatus) => {
    setBusyId(order.id);
    setActionError('');
    try {
      const res = await ordersApi.updateStatus(order.id, {
        status: nextStatus,
        markPaid: nextStatus === 'completed' && order.paymentMode === 'pay_at_desk',
      });
      if (res?.order) {
        setOrders((prev) => prev.map((o) => (o.id === order.id ? res.order : o)));
      }
      loadOrders();
    } catch (err) {
      setActionError(err?.message || 'Failed to update order status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyPayment = async (order, action) => {
    setBusyId(order.id);
    setActionError('');
    try {
      const res = await ordersApi.verifyPayment(order.id, action);
      if (res?.order) {
        setOrders((prev) => prev.map((o) => (o.id === order.id ? res.order : o)));
      }
      loadOrders();
    } catch (err) {
      setActionError(err?.message || 'Failed to update payment status.');
    } finally {
      setBusyId(null);
    }
  };

  const openDiscountModal = (order) => {
    setDiscountOrder(order);
    setDiscountType(order.manualDiscountType || 'percentage');
    setDiscountValue(order.manualDiscountValue > 0 ? String(order.manualDiscountValue) : '');
    setDiscountError('');
  };

  const handleApplyDiscount = async () => {
    if (!discountOrder) return;
    setBusyId(discountOrder.id);
    setDiscountError('');
    try {
      const res = await ordersApi.applyDiscount(discountOrder.id, {
        discountType,
        discountValue: Number(discountValue) || 0,
      });
      if (res?.order) {
        setOrders((prev) => prev.map((o) => (o.id === discountOrder.id ? res.order : o)));
      }
      setDiscountOrder(null);
      loadOrders();
    } catch (err) {
      setDiscountError(err?.message || 'Failed to apply discount.');
    } finally {
      setBusyId(null);
    }
  };

  const styles = makeStyles(colors);
  const previewUrl = resolveImageUrl(previewOrder?.paymentScreenshotUrl);
  const inv = invoiceOrder?.invoice ?? {};
  const names = receiptNames(inv, receiptNameDisplay);
  const invoiceNumber =
    inv.invoiceNumber ||
    `INV-${String(invoiceOrder?.orderNumber || '').replace(/^ORD-/, '')}`;

  return (
    <View>
      <PageHeader
        eyebrow="SERVICE · LIVE QUEUE"
        title="Orders"
        description={
          deliveryEnabled
            ? 'Track live dine-in, takeaway, and delivery orders, kitchen status, and verify UPI payments.'
            : 'Track live dine-in and takeaway orders, kitchen status, and verify UPI payments.'
        }
        action={
          <View style={styles.headerActions}>
            {canTakeOrder && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Take Order"
                onPress={() => router.navigate('/take-order')}
                style={styles.primaryBtn}
              >
                <Text style={styles.primaryBtnText}>+ Take Order</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh orders"
              onPress={loadOrders}
              style={styles.refreshBtn}
            >
              <Ionicons name="refresh-outline" size={16} color={colors.text} />
              <Text style={styles.refreshText}>Refresh</Text>
            </Pressable>
          </View>
        }
      />

      {branches.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          style={styles.branchScroll}
        >
          {branches.map((b) => {
            const id = b._id || b.id;
            const selected = selectedBranchId === id;
            return (
              <Pressable
                key={id}
                onPress={() => setSelectedBranchId(id)}
                style={[styles.chip, selected && styles.chipActive]}
              >
                <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                  {b.name}
                  {b.isMainBranch ? ' (Main)' : ''}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        style={styles.tabScroll}
      >
        {STATUS_TABS.map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setStatusFilter(tab.id)}
              style={[styles.tabPill, active && styles.tabPillActive]}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {actionError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{actionError}</Text>
        </View>
      ) : null}

      {loading && orders.length === 0 ? (
        <SectionCard>
          <Spinner size="large" label="Loading live orders…" />
        </SectionCard>
      ) : error && orders.length === 0 ? (
        <SectionCard title="Couldn't load orders">
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={loadOrders} style={styles.retryBtn}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </SectionCard>
      ) : orders.length === 0 ? (
        <SectionCard>
          <View style={styles.emptyBox}>
            <Ionicons name="receipt-outline" size={32} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No orders found</Text>
            <Text style={styles.emptyCopy}>
              Orders placed via table or takeaway QR codes will appear here live.
            </Text>
          </View>
        </SectionCard>
      ) : (
        <View style={styles.orderList}>
          {orders.map((order) => {
            const nextAction = NEXT_STATUS[order.status];
            const isPendingVerify = order.paymentStatus === 'verification_pending';
            const isBusy = busyId === order.id;
            const statusTone = getStatusTone(order.status, colors);
            const paymentTone =
              order.paymentStatus === 'paid'
                ? { bg: colors.successSoft, fg: colors.success }
                : { bg: colors.surfaceMuted, fg: colors.textMuted };
            const typeLabel =
              order.orderType === 'takeaway'
                ? 'Takeaway'
                : order.orderType === 'delivery'
                  ? 'Delivery'
                  : `Table ${order.tableNumber ?? '—'}`;

            return (
              <SectionCard key={order.id} style={styles.orderCard}>
                {/* Header */}
                <View style={styles.cardHeader}>
                  <View style={styles.cardHeaderLeft}>
                    <View style={styles.titleRow}>
                      <Text style={styles.orderNumber}>{order.orderNumber}</Text>
                      <View style={[styles.badge, { backgroundColor: colors.surfaceMuted }]}>
                        <Text style={[styles.badgeText, { color: colors.textMuted }]}>{typeLabel}</Text>
                      </View>
                    </View>
                    <Text style={styles.customerMeta}>
                      {order.customerName || 'Guest'}
                      {order.customerPhone ? ` · ${order.customerPhone}` : ''}
                      {' · '}
                      {new Date(order.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  </View>

                  <View style={styles.badgeGroup}>
                    <View style={[styles.badge, { backgroundColor: statusTone.bg }]}>
                      <Text style={[styles.badgeText, { color: statusTone.fg, textTransform: 'capitalize' }]}>
                        {order.status}
                      </Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: paymentTone.bg }]}>
                      <Text style={[styles.badgeText, { color: paymentTone.fg, textTransform: 'capitalize' }]}>
                        {(order.paymentStatus || '').replace(/_/g, ' ')}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Items */}
                <View style={styles.itemsBox}>
                  {(order.items ?? []).map((it, idx) => (
                    <View key={idx} style={styles.itemRow}>
                      <View style={styles.itemInfo}>
                        <Text style={styles.itemName}>
                          {it.quantity}x {it.name}
                          {it.variantName ? <Text style={styles.itemVariant}> ({it.variantName})</Text> : null}
                        </Text>
                        {it.customizations?.length > 0 && (
                          <Text style={styles.itemExtra}>
                            {it.customizations
                              .map((g) => `${g.groupName}: ${(g.optionNames || []).join(', ')}`)
                              .join(' · ')}
                          </Text>
                        )}
                        {it.notes ? <Text style={styles.itemNote}>Note: {it.notes}</Text> : null}
                      </View>
                      <Text style={styles.itemPrice}>{formatCurrency(it.lineTotal)}</Text>
                    </View>
                  ))}

                  {(order.discountAmount > 0 ||
                    order.taxAmount > 0 ||
                    order.serviceChargeAmount > 0 ||
                    order.deliveryCharge > 0) && (
                    <View style={styles.breakdown}>
                      <View style={styles.breakdownRow}>
                        <Text style={styles.breakdownLabel}>Subtotal</Text>
                        <Text style={styles.breakdownLabel}>{formatCurrency(order.subtotal)}</Text>
                      </View>
                      {order.discountAmount > 0 && (
                        <View style={styles.breakdownRow}>
                          <Text style={[styles.breakdownLabel, { color: colors.success, fontWeight: '700' }]}>
                            Discount
                            {order.couponCode
                              ? ` (${order.couponCode})`
                              : order.manualDiscountType === 'percentage'
                                ? ` (${order.manualDiscountValue}%)`
                                : ''}
                          </Text>
                          <Text style={[styles.breakdownLabel, { color: colors.success, fontWeight: '700' }]}>
                            -{formatCurrency(order.discountAmount)}
                          </Text>
                        </View>
                      )}
                      {order.taxAmount > 0 && (
                        <View style={styles.breakdownRow}>
                          <Text style={styles.breakdownLabel}>
                            Tax ({order.taxRate}%{order.taxInclusive ? ' Incl.' : ''})
                          </Text>
                          <Text style={styles.breakdownLabel}>{formatCurrency(order.taxAmount)}</Text>
                        </View>
                      )}
                      {order.serviceChargeAmount > 0 && (
                        <View style={styles.breakdownRow}>
                          <Text style={styles.breakdownLabel}>Service ({order.serviceChargePercent}%)</Text>
                          <Text style={styles.breakdownLabel}>
                            {formatCurrency(order.serviceChargeAmount)}
                          </Text>
                        </View>
                      )}
                      {order.deliveryCharge > 0 && (
                        <View style={styles.breakdownRow}>
                          <Text style={styles.breakdownLabel}>Delivery</Text>
                          <Text style={styles.breakdownLabel}>{formatCurrency(order.deliveryCharge)}</Text>
                        </View>
                      )}
                    </View>
                  )}

                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Total</Text>
                    <Text style={styles.totalValue}>{formatCurrency(order.totalAmount)}</Text>
                  </View>
                </View>

                {/* UPI Payment Verification */}
                {isPendingVerify && canVerifyPayment && (
                  <View style={styles.verifyBox}>
                    <View>
                      <Text style={styles.verifyTitle}>UPI Payment Verification Requested</Text>
                      <Text style={styles.verifySub}>
                        App: {(order.paymentApp || 'UPI').toUpperCase()}
                        {order.paymentReference ? ` · Ref: ${order.paymentReference}` : ''}
                      </Text>
                    </View>
                    <View style={styles.actionRow}>
                      {order.paymentScreenshotUrl ? (
                        <Pressable
                          onPress={() => setPreviewOrder(order)}
                          style={styles.secondaryBtn}
                        >
                          <Text style={styles.secondaryBtnText}>View Screenshot</Text>
                        </Pressable>
                      ) : null}
                      <Pressable
                        disabled={isBusy}
                        onPress={() => handleVerifyPayment(order, 'confirm')}
                        style={[styles.primaryBtn, isBusy && styles.btnDisabled]}
                      >
                        <Text style={styles.primaryBtnText}>
                          {isBusy ? 'Saving…' : 'Bill Settle'}
                        </Text>
                      </Pressable>
                      <Pressable
                        disabled={isBusy}
                        onPress={() => handleVerifyPayment(order, 'reject')}
                        style={[styles.dangerBtn, isBusy && styles.btnDisabled]}
                      >
                        <Text style={styles.dangerBtnText}>Reject</Text>
                      </Pressable>
                    </View>
                  </View>
                )}

                {/* Order Actions & Thermal Receipt */}
                <View style={styles.actionsFooter}>
                  {!order.sessionClosed && canUpdateStatus && (
                    <View style={styles.actionRow}>
                      {nextAction && (
                        <Pressable
                          disabled={isBusy}
                          onPress={() => handleStatusChange(order, nextAction.next)}
                          style={[styles.primaryBtn, isBusy && styles.btnDisabled]}
                        >
                          <Text style={styles.primaryBtnText}>
                            {isBusy ? 'Updating…' : nextAction.label}
                          </Text>
                        </Pressable>
                      )}
                      {canApplyDiscount &&
                        order.status !== 'cancelled' &&
                        order.status !== 'completed' && (
                          <Pressable
                            disabled={isBusy}
                            onPress={() => openDiscountModal(order)}
                            style={styles.secondaryBtn}
                          >
                            <Text style={styles.secondaryBtnText}>
                              {order.discountAmount > 0 ? 'Edit Discount' : 'Discount'}
                            </Text>
                          </Pressable>
                        )}
                      {order.status !== 'cancelled' && order.status !== 'completed' && (
                        <Pressable
                          disabled={isBusy}
                          onPress={() => setCancelTarget(order)}
                          style={styles.ghostBtn}
                        >
                          <Text style={styles.ghostBtnText}>Cancel</Text>
                        </Pressable>
                      )}
                    </View>
                  )}

                  {(order.paymentStatus === 'paid' || order.invoice?.invoiceNumber) && (
                    <Pressable
                      onPress={() => setInvoiceOrder(order)}
                      style={styles.secondaryBtn}
                    >
                      <Ionicons name="receipt-outline" size={14} color={colors.text} />
                      <Text style={styles.secondaryBtnText}>
                        Thermal Receipt ({order.invoice?.invoiceNumber || 'INV'})
                      </Text>
                    </Pressable>
                  )}
                </View>
              </SectionCard>
            );
          })}
        </View>
      )}

      {/* Payment Screenshot Modal */}
      <AppModal
        visible={Boolean(previewOrder)}
        onClose={() => setPreviewOrder(null)}
        title={`Payment Screenshot — ${previewOrder?.orderNumber || ''}`}
        actions={<DialogButton title="Close" variant="secondary" onPress={() => setPreviewOrder(null)} />}
      >
        {previewUrl ? (
          <Image source={{ uri: previewUrl }} style={styles.screenshotImg} resizeMode="contain" />
        ) : (
          <Text style={styles.emptyCopy}>No screenshot URL available.</Text>
        )}
      </AppModal>

      {/* Thermal Receipt Modal */}
      <AppModal
        visible={Boolean(invoiceOrder)}
        onClose={() => setInvoiceOrder(null)}
        title={`Thermal Receipt — ${invoiceNumber}`}
        actions={<DialogButton title="Close" onPress={() => setInvoiceOrder(null)} />}
      >
        {invoiceOrder ? (
          <ScrollView style={styles.receiptScroll}>
            <View style={styles.receiptPaper}>
              <Text style={styles.receiptTitle}>{names.title}</Text>
              {names.subtitle ? <Text style={styles.receiptSubtitle}>{names.subtitle}</Text> : null}
              {inv.branchAddress ? <Text style={styles.receiptContact}>{inv.branchAddress}</Text> : null}
              {inv.branchPhone ? <Text style={styles.receiptContact}>Tel: {inv.branchPhone}</Text> : null}
              {inv.businessTaxId ? (
                <Text style={[styles.receiptContact, styles.receiptBold]}>TAX ID: {inv.businessTaxId}</Text>
              ) : null}
              <View style={styles.receiptDivider} />
              <View style={styles.receiptRow}>
                <Text style={styles.receiptMeta}>Invoice:</Text>
                <Text style={[styles.receiptMeta, styles.receiptValue, styles.receiptBold]}>{invoiceNumber}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptMeta}>Order:</Text>
                <Text style={[styles.receiptMeta, styles.receiptValue]}>{invoiceOrder.orderNumber}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptMeta}>Date:</Text>
                <Text style={[styles.receiptMeta, styles.receiptValue]}>{formatDateTime(inv.issuedAt || invoiceOrder.paidAt || invoiceOrder.createdAt)}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptMeta}>Type:</Text>
                <Text style={[styles.receiptMeta, styles.receiptValue]}>{receiptOrderType(invoiceOrder).toUpperCase()}</Text>
              </View>
              {invoiceOrder.customerName ? (
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptMeta}>Customer:</Text>
                  <Text style={[styles.receiptMeta, styles.receiptValue]}>{invoiceOrder.customerName}</Text>
                </View>
              ) : null}
              <View style={styles.receiptDivider} />
              {(invoiceOrder.items ?? []).map((it, i) => (
                <View key={i} style={styles.receiptRow}>
                  <Text style={styles.receiptText}>
                    {it.quantity}x {it.name}
                    {it.variantName ? ` (${it.variantName})` : ''}
                  </Text>
                  <Text style={styles.receiptText}>{formatCurrency(it.lineTotal)}</Text>
                </View>
              ))}
              <View style={styles.receiptDivider} />
              <View style={styles.receiptRow}>
                <Text style={styles.receiptText}>Subtotal</Text>
                <Text style={styles.receiptText}>{formatCurrency(invoiceOrder.subtotal)}</Text>
              </View>
              {invoiceOrder.taxAmount > 0 && (
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptText}>Tax ({invoiceOrder.taxRate}%)</Text>
                  <Text style={styles.receiptText}>{formatCurrency(invoiceOrder.taxAmount)}</Text>
                </View>
              )}
              {invoiceOrder.serviceChargeAmount > 0 && (
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptText}>
                    Service ({invoiceOrder.serviceChargePercent}%)
                  </Text>
                  <Text style={styles.receiptText}>
                    {formatCurrency(invoiceOrder.serviceChargeAmount)}
                  </Text>
                </View>
              )}
              <View style={[styles.receiptRow, { marginTop: 4 }]}>
                <Text style={styles.receiptTotal}>TOTAL</Text>
                <Text style={styles.receiptTotal}>
                  {formatCurrency(invoiceOrder.totalAmount)}
                </Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptMeta}>Payment</Text>
                <Text style={[styles.receiptMeta, styles.receiptValue]}>
                  {(invoiceOrder.paymentStatus || '').replace(/_/g, ' ').toUpperCase()}
                  {invoiceOrder.paymentMode
                    ? ` (${invoiceOrder.paymentMode.replace(/_/g, ' ').toUpperCase()})`
                    : ''}
                </Text>
              </View>
              <View style={styles.receiptDivider} />
              <Text style={styles.receiptFooter}>
                {inv.receiptFooter || 'Thank you for dining with us!'}
              </Text>
            </View>
          </ScrollView>
        ) : null}
      </AppModal>

      {/* Cancel Order Confirmation */}
      <ConfirmationModal
        visible={Boolean(cancelTarget)}
        title={`Cancel ${cancelTarget?.orderNumber || 'order'}?`}
        message="This will notify staff and close the customer's table session."
        confirmLabel="Cancel Order"
        cancelLabel="Keep Order"
        destructive
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => {
          const target = cancelTarget;
          setCancelTarget(null);
          if (target) handleStatusChange(target, 'cancelled');
        }}
      />

      {/* Manual Discount Modal */}
      <AppModal
        visible={Boolean(discountOrder)}
        onClose={() => setDiscountOrder(null)}
        title={`Discount — ${discountOrder?.orderNumber || ''}`}
        actions={
          <>
            <DialogButton title="Cancel" variant="secondary" onPress={() => setDiscountOrder(null)} />
            <DialogButton title="Apply" onPress={handleApplyDiscount} />
          </>
        }
      >
        <View style={{ gap: 12 }}>
          <View style={styles.discountTypeRow}>
            <Pressable
              onPress={() => setDiscountType('percentage')}
              style={[styles.chip, discountType === 'percentage' && styles.chipActive, { flex: 1, alignItems: 'center' }]}
            >
              <Text style={[styles.chipText, discountType === 'percentage' && styles.chipTextActive]}>
                Percentage (%)
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setDiscountType('flat')}
              style={[styles.chip, discountType === 'flat' && styles.chipActive, { flex: 1, alignItems: 'center' }]}
            >
              <Text style={[styles.chipText, discountType === 'flat' && styles.chipTextActive]}>
                Flat (₹)
              </Text>
            </Pressable>
          </View>
          <TextInput
            value={discountValue}
            onChangeText={setDiscountValue}
            placeholder={discountType === 'percentage' ? 'Enter % (0 to remove)' : 'Enter ₹ (0 to remove)'}
            placeholderTextColor={colors.textMuted}
            keyboardType="decimal-pad"
            style={styles.discountInput}
          />
          {discountError ? <Text style={styles.errorBannerText}>{discountError}</Text> : null}
        </View>
      </AppModal>
    </View>
  );
}

function makeStyles(colors) {
  return StyleSheet.create({
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    refreshBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    refreshText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    branchScroll: { marginBottom: 10 },
    tabScroll: { marginBottom: 16 },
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
    tabPill: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    tabPillActive: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
    tabText: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
    tabTextActive: { color: colors.accent },
    errorBanner: {
      marginBottom: 12,
      padding: 12,
      borderRadius: radius.sm,
      backgroundColor: colors.dangerSoft,
    },
    errorBannerText: { color: colors.danger, fontSize: 12, fontWeight: '700' },
    errorText: { color: colors.danger, fontSize: 13, marginBottom: 12 },
    retryBtn: {
      alignSelf: 'flex-start',
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: radius.sm,
      backgroundColor: colors.accent,
    },
    retryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
    emptyBox: { alignItems: 'center', paddingVertical: 28, gap: 6 },
    emptyTitle: { color: colors.text, fontSize: 14, fontWeight: '700', marginTop: 4 },
    emptyCopy: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
    orderList: { gap: 14 },
    orderCard: { gap: 12 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
    cardHeaderLeft: { flex: 1, minWidth: 0 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    orderNumber: { color: colors.text, fontSize: 16, fontWeight: '800' },
    customerMeta: { color: colors.textMuted, fontSize: 11, marginTop: 4 },
    badgeGroup: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6 },
    badge: { borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 4 },
    badgeText: { fontSize: 10, fontWeight: '800' },
    itemsBox: {
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
      padding: 12,
      gap: 8,
    },
    itemRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
    itemInfo: { flex: 1, minWidth: 0 },
    itemName: { color: colors.text, fontSize: 12, fontWeight: '700' },
    itemVariant: { color: colors.textMuted, fontWeight: '500' },
    itemExtra: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
    itemNote: { color: colors.textMuted, fontSize: 11, fontStyle: 'italic', marginTop: 2 },
    itemPrice: { color: colors.text, fontSize: 12, fontWeight: '700' },
    breakdown: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 8,
      gap: 4,
    },
    breakdownRow: { flexDirection: 'row', justifyContent: 'space-between' },
    breakdownLabel: { color: colors.textMuted, fontSize: 11 },
    totalRow: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 8,
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    totalLabel: { color: colors.text, fontSize: 13, fontWeight: '800' },
    totalValue: { color: colors.text, fontSize: 14, fontWeight: '800' },
    verifyBox: {
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.accent,
      backgroundColor: colors.accentSoft,
      padding: 12,
      gap: 10,
    },
    verifyTitle: { color: colors.accent, fontSize: 12, fontWeight: '800' },
    verifySub: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
    actionsFooter: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    primaryBtn: {
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: radius.sm,
      backgroundColor: colors.accent,
    },
    primaryBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    secondaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
    },
    secondaryBtnText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    dangerBtn: {
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: radius.sm,
      backgroundColor: colors.danger,
    },
    dangerBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    ghostBtn: {
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
    },
    ghostBtnText: { color: colors.danger, fontSize: 12, fontWeight: '700' },
    btnDisabled: { opacity: 0.6 },
    screenshotImg: { width: '100%', height: 320, borderRadius: radius.sm },
    receiptScroll: { maxHeight: 360 },
    receiptPaper: {
      backgroundColor: '#FFFFFF',
      borderRadius: radius.sm,
      padding: 14,
      gap: 4,
    },
    receiptTitle: { color: '#111111', fontSize: 14, fontWeight: '800', fontFamily: 'monospace', textAlign: 'center', textTransform: 'uppercase' },
    receiptSubtitle: { color: '#111111', fontSize: 11, fontWeight: '600', fontFamily: 'monospace', textAlign: 'center' },
    receiptContact: { color: '#444444', fontSize: 10, fontFamily: 'monospace', textAlign: 'center' },
    receiptBold: { color: '#111111', fontWeight: '700' },
    receiptValue: { flexShrink: 1, textAlign: 'right' },
    receiptMeta: { color: '#333333', fontSize: 11, fontFamily: 'monospace' },
    receiptDivider: { borderTopWidth: 1, borderTopColor: '#CCCCCC', borderStyle: 'dashed', marginVertical: 6 },
    receiptRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    receiptText: { color: '#111111', fontSize: 11, fontFamily: 'monospace', flexShrink: 1 },
    receiptTotal: { color: '#000000', fontSize: 13, fontWeight: '800', fontFamily: 'monospace' },
    receiptFooter: { color: '#444444', fontSize: 10, fontFamily: 'monospace', textAlign: 'center' },
    discountTypeRow: { flexDirection: 'row', gap: 8 },
    discountInput: {
      height: 42,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 12,
      color: colors.text,
      fontSize: 13,
    },
  });
}
