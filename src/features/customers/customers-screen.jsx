import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { Spinner } from '../../components/ui/Spinner';
import { Badge, Btn, Chip, ChipRow, Input, Notice } from '../../components/ui/controls';
import { customersApi, tablesApi } from '../../services/api';
import { useTheme } from '../../theme/ThemeProvider';

const PAGE_SIZE = 40;

function formatCurrency(val) {
  return `₹${(Number(val) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function formatWhen(value) {
  return value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
}

export function CustomersScreen() {
  const { colors } = useTheme();
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState(null); // null until the branch list has loaded
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [customers, setCustomers] = useState([]);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  useEffect(() => {
    tablesApi
      .getOverview()
      .then((res) => {
        setBranches(Array.isArray(res?.branches) ? res.branches : []);
        setBranchId(res?.branch?._id ?? '');
      })
      .catch(() => setBranchId(''));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    if (branchId === null) return;
    const id = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const res = await customersApi.list({ branchId, search: query });
      if (id !== requestId.current) return;
      setCustomers(Array.isArray(res?.customers) ? res.customers : []);
      setLimit(PAGE_SIZE);
    } catch (err) {
      if (id === requestId.current) setError(err?.message || "Couldn't load customers.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [branchId, query]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <View style={{ gap: 12 }}>
      <PageHeader
        eyebrow="MANAGE"
        title="Customers"
        description="Customer names, mobile numbers, and how many times they have ordered."
        action={<Btn size="sm" variant="secondary" icon="refresh-outline" title="Refresh" loading={loading} onPress={load} />}
      />

      {branches.length > 1 ? (
        <ChipRow>
          {branches.map((b) => (
            <Chip key={b._id} label={`${b.name}${b.isMainBranch ? ' (Main)' : ''}`} active={b._id === branchId} onPress={() => setBranchId(b._id)} />
          ))}
        </ChipRow>
      ) : null}

      <Input
        accessibilityLabel="Search customers"
        value={search}
        onChangeText={setSearch}
        placeholder="Search by name or mobile number"
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
      />

      {error ? (
        <Notice tone="error" action={<Btn size="sm" variant="secondary" title="Try again" onPress={load} />}>{error}</Notice>
      ) : loading && customers.length === 0 ? (
        <SectionCard>
          <Spinner size="large" label="Loading customers…" />
        </SectionCard>
      ) : customers.length === 0 ? (
        <SectionCard>
          <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700', textAlign: 'center' }}>{query ? 'No matching customers' : 'No customers yet'}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center', marginTop: 4 }}>
            {query ? 'Try a different name or number.' : 'Names and mobile numbers appear here as orders are placed.'}
          </Text>
        </SectionCard>
      ) : (
        <>
          <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '600' }}>
            {customers.length} {customers.length === 1 ? 'customer' : 'customers'}
          </Text>
          {customers.slice(0, limit).map((c, i) => (
            <SectionCard key={c.customerPhone || `guest-${i}`} style={{ padding: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{c.customerName || 'Guest'}</Text>
                  <Text selectable style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>{c.customerPhone || 'No number'}</Text>
                </View>
                <Badge tone="accent" label={`${c.orderCount} ${c.orderCount === 1 ? 'order' : 'orders'}`} />
                {c.customerPhone ? (
                  <Btn size="sm" variant="secondary" icon="call-outline" accessibilityLabel={`Call ${c.customerName || c.customerPhone}`} onPress={() => Linking.openURL(`tel:${c.customerPhone}`).catch(() => {})} />
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border }}>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                  Spent <Text style={{ color: colors.text, fontWeight: '800' }}>{formatCurrency(c.totalSpent)}</Text>
                </Text>
                <Text style={{ color: colors.textMuted, fontSize: 12, flexShrink: 1, textAlign: 'right' }}>Last: {formatWhen(c.lastOrderAt)}</Text>
              </View>
            </SectionCard>
          ))}
          {customers.length > limit ? (
            <Btn variant="secondary" title={`Show more (${customers.length - limit} left)`} onPress={() => setLimit((n) => n + PAGE_SIZE)} />
          ) : null}
        </>
      )}
    </View>
  );
}
