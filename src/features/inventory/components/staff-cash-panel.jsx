import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ConfirmationModal } from '../../../components/ui/FeedbackDialogs';
import { Badge, Btn, Chip, ChipRow, Field, FormSheet, Input, Notice } from '../../../components/ui/controls';
import { inventoryApi } from '../../../services/api';
import { useTheme } from '../../../theme/ThemeProvider';
import { radius } from '../../../theme/tokens';
import { formatCurrency } from '../inventory-config';
import { Card, EmptyState, LoadingBlock, Segmented, StatTile } from './inventory-shared';

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;

function salaryMonthLabel(key) {
  if (!/^\d{4}-\d{2}$/.test(key || '')) return '';
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString([], { month: 'short', year: 'numeric' });
}

const EMPTY_FORM = { staffId: '', staffName: '', staffRole: '', category: 'Personal Expense', amount: '', note: '' };

/** Cash given to staff (advances, petty cash) and whether it has been settled. */
export function StaffCashPanel({ branchParam, canUpdate, onPendingChange }) {
  const { colors } = useTheme();
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('all');
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [salaryRefresh, setSalaryRefresh] = useState(0);
  const [confirm, setConfirm] = useState(null); // { kind: 'undo' | 'delete', exp }
  const branchKey = branchParam?.branchId;

  const load = useCallback(async () => {
    try {
      const res = await inventoryApi.expenses({ ...(branchKey ? { branchId: branchKey } : {}), status });
      setData(res);
      onPendingChange?.(res?.summary?.pendingTotal ?? 0);
      setError('');
    } catch (err) {
      setError(err?.message || "Couldn't load staff cash.");
    }
  }, [branchKey, onPendingChange, status]);

  useEffect(() => {
    const t = setTimeout(() => load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const doSettle = async (exp) => {
    try {
      await inventoryApi.settleExpense(exp.id, { method: 'cash_returned' });
      setSalaryRefresh((x) => x + 1);
      load();
    } catch (err) {
      setError(err?.message || "Couldn't update.");
    }
  };

  const settle = (exp) => {
    if (exp.status === 'settled') setConfirm({ kind: 'undo', exp });
    else doSettle(exp);
  };

  const doDelete = async (exp) => {
    try {
      await inventoryApi.deleteExpense(exp.id);
      setSalaryRefresh((x) => x + 1);
      load();
    } catch (err) {
      setError(err?.message || "Couldn't delete.");
    }
  };

  const onConfirm = () => {
    const c = confirm;
    setConfirm(null);
    if (!c) return;
    if (c.kind === 'undo') doSettle(c.exp);
    else doDelete(c.exp);
  };

  if (!data && !error) return <Card><LoadingBlock /></Card>;

  const expenses = data?.expenses ?? [];

  return (
    <View style={{ gap: 12 }}>
      {error ? <Notice tone="error" onClose={() => setError('')}>{error}</Notice> : null}

      <StaffSalaryPanel scopeParams={branchKey ? { branchId: branchKey } : {}} canUpdate={canUpdate} refreshKey={salaryRefresh} onChanged={load} />

      <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800', paddingTop: 6 }}>All cash records</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <StatTile label="To get back (pending)" value={formatCurrency(data?.summary?.pendingTotal)} valueColor={colors.warning} />
        <StatTile label="Settled" value={formatCurrency(data?.summary?.settledTotal)} valueColor={colors.success} />
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <ChipRow scroll={false}>
          {[
            { id: 'all', label: 'All' },
            { id: 'pending', label: 'Pending' },
            { id: 'settled', label: 'Settled' },
          ].map((f) => (
            <Chip key={f.id} label={f.label} active={status === f.id} onPress={() => setStatus(f.id)} />
          ))}
        </ChipRow>
        {canUpdate ? <Btn size="sm" icon="add" title="Give staff cash" onPress={() => setModalOpen(true)} /> : null}
      </View>

      <Card padded={false}>
        {expenses.length === 0 ? (
          <EmptyState icon="person-outline" title="No staff cash recorded">
            {"Record cash advances or money given to staff, and mark it settled when it's returned or adjusted."}
          </EmptyState>
        ) : (
          expenses.map((exp, idx) => (
            <View key={exp.id} style={{ padding: 12, gap: 8, borderTopWidth: idx === 0 ? 0 : 1, borderTopColor: colors.border }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>
                    {exp.staffName}
                    {exp.staffRole ? <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '500' }}>  {exp.staffRole}</Text> : null}
                  </Text>
                  <Text numberOfLines={2} style={{ color: colors.textMuted, fontSize: 11 }}>
                    {new Date(exp.createdAt).toLocaleDateString([], { day: 'numeric', month: 'short' })} · {exp.category}
                    {exp.note ? ` · ${exp.note}` : ''}
                  </Text>
                </View>
                <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>{formatCurrency(exp.amount)}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <Badge
                  tone={exp.status === 'settled' ? 'success' : 'warning'}
                  label={
                    exp.status !== 'settled'
                      ? 'Pending — to deduct'
                      : exp.settlementMethod === 'salary_deduction'
                        ? `Cut from ${salaryMonthLabel(exp.salaryMonth)} salary`
                        : 'Cash returned'
                  }
                />
                {canUpdate ? (
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Btn size="sm" variant="secondary" title={exp.status === 'settled' ? 'Undo' : 'Cash returned'} onPress={() => settle(exp)} />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Delete record"
                      onPress={() => setConfirm({ kind: 'delete', exp })}
                      style={{ width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.dangerSoft }}
                    >
                      <Ionicons name="trash-outline" size={16} color={colors.danger} />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            </View>
          ))
        )}
      </Card>

      {modalOpen ? (
        <ExpenseForm
          data={data}
          branchParam={branchParam}
          onClose={() => setModalOpen(false)}
          onSaved={() => {
            setModalOpen(false);
            setSalaryRefresh((x) => x + 1);
            load();
          }}
        />
      ) : null}

      <ConfirmationModal
        visible={Boolean(confirm)}
        onCancel={() => setConfirm(null)}
        onConfirm={onConfirm}
        title={confirm?.kind === 'undo' ? 'Mark as pending again?' : 'Delete this record?'}
        message={
          confirm?.kind === 'undo'
            ? confirm.exp.settlementMethod === 'salary_deduction'
              ? `This was deducted from the ${salaryMonthLabel(confirm.exp.salaryMonth)} salary. Undo only if the salary was not actually cut.`
              : 'Use this if the cash was not actually returned.'
            : confirm
              ? `${confirm.exp.staffName} · ${formatCurrency(confirm.exp.amount)}. This cannot be undone.`
              : ''
        }
        confirmLabel={confirm?.kind === 'undo' ? 'Mark pending' : 'Delete'}
        destructive={confirm?.kind === 'delete'}
      />
    </View>
  );
}

function ExpenseForm({ data, branchParam, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  const submit = async () => {
    const amount = Number(form.amount);
    if (!form.staffName.trim()) return setError("Pick or type the staff member's name.");
    if (!(amount > 0)) return setError('Enter an amount greater than ₹0.');
    setSaving(true);
    setError('');
    try {
      await inventoryApi.createExpense({ ...form, amount, ...branchParam });
      onSaved();
    } catch (err) {
      setError(err?.message || "Couldn't save.");
    } finally {
      setSaving(false);
    }
  };

  const categories = data?.categories?.length ? data.categories : ['Personal Expense', 'Advance', 'Other'];

  return (
    <FormSheet
      visible
      onClose={onClose}
      dismissible={!saving}
      title="Give staff cash"
      subtitle="Record money given to a staff member."
      footer={
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
          <Btn title="Cancel" variant="ghost" onPress={onClose} disabled={saving} />
          <Btn title="Save" onPress={submit} loading={saving} />
        </View>
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {(data?.staff ?? []).length > 0 ? (
        <Field label="Who?">
          <ChipRow scroll={false}>
            {data.staff.map((s) => (
              <Chip key={s.id} label={s.name} active={form.staffId === s.id} onPress={() => setForm((p) => ({ ...p, staffId: s.id, staffName: s.name, staffRole: s.role }))} />
            ))}
          </ChipRow>
        </Field>
      ) : null}
      <Field label="Staff name">
        <Input value={form.staffName} onChangeText={(v) => setForm((p) => ({ ...p, staffId: '', staffName: v }))} placeholder="e.g. Rahul" />
      </Field>
      <Field label="Amount (₹)">
        <Input value={form.amount} onChangeText={(v) => set('amount', v)} keyboardType="decimal-pad" placeholder="e.g. 500" />
      </Field>
      <Field label="Reason">
        <ChipRow scroll={false}>
          {categories.map((c) => (
            <Chip key={c} label={c} active={form.category === c} onPress={() => set('category', c)} />
          ))}
        </ChipRow>
      </Field>
      <Field label="Note (optional)">
        <Input value={form.note} onChangeText={(v) => set('note', v)} maxLength={300} />
      </Field>
    </FormSheet>
  );
}

/**
 * "Salary day" view: for every staff member, how much cash they took today, this month and
 * last month, and how much is still to be cut from their salary — with one button to settle it.
 */
export function StaffSalaryPanel({ scopeParams, canUpdate, refreshKey, onChanged }) {
  const { colors } = useTheme();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [deducting, setDeducting] = useState(null);
  const [notice, setNotice] = useState('');
  const [undoTarget, setUndoTarget] = useState(null); // { row, month }
  const scopeKey = JSON.stringify(scopeParams);

  const load = useCallback(async () => {
    try {
      const res = await inventoryApi.staffCashSummary({ ...JSON.parse(scopeKey), tz: TZ });
      setData(res);
      setError('');
    } catch (err) {
      setError(err?.message || "Couldn't load staff cash.");
    }
  }, [scopeKey]);

  useEffect(() => {
    const t = setTimeout(() => load(), 0);
    return () => clearTimeout(t);
  }, [load, refreshKey]);

  const undo = async () => {
    const target = undoTarget;
    setUndoTarget(null);
    if (!target) return;
    const { row, month } = target;
    try {
      await inventoryApi.undoSalary({ branchId: row.branchId, staffId: row.staffId, staffName: row.staffName, salaryMonth: month.key });
      setNotice(`Deduction undone for ${row.staffName}.`);
      load();
      onChanged?.();
    } catch (err) {
      setError(err?.message || "Couldn't undo.");
    }
  };

  if (!data && !error) return <Card><LoadingBlock label="Loading staff cash…" /></Card>;

  const rows = data?.staff ?? [];
  const months = data?.months;
  const t = data?.totals ?? {};
  const showBranch = !data?.scope?.branchId;

  const undoAmount = undoTarget
    ? undoTarget.month.key === months?.thisMonth?.key
      ? undoTarget.row.deductedThisMonthSalary
      : undoTarget.row.deductedLastMonthSalary
    : 0;

  return (
    <Card padded={false}>
      <View style={{ padding: 14, gap: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ flex: 1, color: colors.text, fontSize: 14, fontWeight: '800' }}>Staff cash & salary deduction</Text>
          {data ? <Badge label={t.pendingTotal > 0 ? `${formatCurrency(t.pendingTotal)} to deduct` : 'Nothing pending'} tone={t.pendingTotal > 0 ? 'warning' : 'success'} /> : null}
        </View>
        <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 17 }}>
          Money staff took as advance. On salary day, press <Text style={{ color: colors.text, fontWeight: '800' }}>Deduct from salary</Text> — pay them their salary minus the amount shown.
        </Text>
      </View>

      {error ? <View style={{ padding: 12 }}><Notice tone="error" onClose={() => setError('')}>{error}</Notice></View> : null}
      {notice ? <View style={{ padding: 12 }}><Notice tone="success" onClose={() => setNotice('')}>{notice}</Notice></View> : null}

      {data && months ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <StatTile label="Taken today" value={formatCurrency(t.today)} />
          <StatTile label={`Taken in ${months.thisMonth.label}`} value={formatCurrency(t.thisMonth)} />
          <StatTile label={`Taken in ${months.lastMonth.label}`} value={formatCurrency(t.lastMonth)} />
          <StatTile label="Still to deduct (all)" value={formatCurrency(t.pendingTotal)} valueColor={t.pendingTotal > 0 ? colors.warning : colors.success} />
        </View>
      ) : null}

      {data && rows.length === 0 ? (
        <EmptyState icon="person-outline" title="No staff cash this month or last month">
          When you give cash to a staff member, it appears here for salary day.
        </EmptyState>
      ) : data && months ? (
        rows.map((r, idx) => (
          <View key={r.key} style={{ padding: 12, gap: 8, borderTopWidth: idx === 0 ? 0 : 1, borderTopColor: colors.border }}>
            <View>
              <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{r.staffName}</Text>
              <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 11, textTransform: 'capitalize' }}>
                {[r.staffRole, showBranch ? r.branchName : ''].filter(Boolean).join(' · ') || 'Staff'}
              </Text>
            </View>
            {[
              { label: 'Today', value: r.today },
              { label: months.thisMonth.label, value: r.thisMonth },
              { label: months.lastMonth.label, value: r.lastMonth },
            ].map((c) => (
              <View key={c.label} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>{c.label}</Text>
                <Text style={{ color: c.value > 0 ? colors.text : colors.textMuted, fontSize: 12, fontWeight: c.value > 0 ? '700' : '400' }}>{formatCurrency(c.value)}</Text>
              </View>
            ))}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>To deduct</Text>
              <Text style={{ color: r.pendingTotal > 0 ? colors.warning : colors.textMuted, fontSize: 14, fontWeight: '800' }}>{formatCurrency(r.pendingTotal)}</Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
              {r.deductedThisMonthSalary > 0 ? (
                <Pressable accessibilityRole="button" accessibilityHint={canUpdate ? 'Tap to undo' : undefined} disabled={!canUpdate} onPress={() => setUndoTarget({ row: r, month: months.thisMonth })}>
                  <Badge tone="success" label={`✓ ${formatCurrency(r.deductedThisMonthSalary)} cut · ${months.thisMonth.label}`} />
                </Pressable>
              ) : null}
              {r.deductedLastMonthSalary > 0 ? (
                <Pressable accessibilityRole="button" accessibilityHint={canUpdate ? 'Tap to undo' : undefined} disabled={!canUpdate} onPress={() => setUndoTarget({ row: r, month: months.lastMonth })}>
                  <Badge tone="success" label={`✓ ${formatCurrency(r.deductedLastMonthSalary)} cut · ${months.lastMonth.label}`} />
                </Pressable>
              ) : null}
              {canUpdate && r.pendingTotal > 0 ? <Btn size="sm" title="Deduct from salary" onPress={() => setDeducting(r)} /> : null}
              {r.pendingTotal <= 0 && r.deductedThisMonthSalary <= 0 && r.deductedLastMonthSalary <= 0 ? (
                <Text style={{ color: colors.textMuted, fontSize: 11 }}>Nothing to deduct</Text>
              ) : null}
            </View>
          </View>
        ))
      ) : null}

      {deducting && months ? (
        <DeductForm
          row={deducting}
          months={months}
          onClose={() => setDeducting(null)}
          onDone={(res) => {
            setDeducting(null);
            setNotice(
              `${formatCurrency(res?.total)} marked as deducted from ${res?.staffName}'s ${res?.salaryMonthLabel} salary (${res?.count} record${res?.count === 1 ? '' : 's'}).`,
            );
            load();
            onChanged?.();
          }}
        />
      ) : null}

      <ConfirmationModal
        visible={Boolean(undoTarget)}
        onCancel={() => setUndoTarget(null)}
        onConfirm={undo}
        title={undoTarget ? `Undo ${undoTarget.month.label} salary deduction?` : ''}
        message={
          undoTarget
            ? `${undoTarget.row.staffName}'s ${formatCurrency(undoAmount)} will go back to "pending". Use this only if the salary was not actually cut.`
            : ''
        }
        confirmLabel="Undo deduction"
        destructive
      />
    </Card>
  );
}

function DeductForm({ row, months, onClose, onDone }) {
  const { colors } = useTheme();
  // Salaries are usually paid at the start of the next month, so default to last month in the first 10 days.
  const [month, setMonth] = useState(() => (new Date().getDate() <= 10 ? months.lastMonth.key : months.thisMonth.key));
  const [include, setInclude] = useState('upto_month');
  const [salary, setSalary] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const monthLabel = month === months.thisMonth.key ? months.thisMonth.label : months.lastMonth.label;
  const amount = include === 'all' || month === months.thisMonth.key ? row.pendingTotal : row.pendingLastMonthAndBefore;
  const salaryNum = Number(salary) || 0;

  const submit = async () => {
    if (!(amount > 0)) {
      setError(`Nothing pending up to ${monthLabel}. Choose "Everything pending" to include this month's cash.`);
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await inventoryApi.settleSalary({
        branchId: row.branchId,
        staffId: row.staffId,
        staffName: row.staffName,
        salaryMonth: month,
        include,
        tz: TZ,
      });
      onDone(res);
    } catch (err) {
      setError(err?.message || "Couldn't save.");
    } finally {
      setSaving(false);
    }
  };

  const includeOptions = [
    { id: 'upto_month', title: `Cash taken up to end of ${monthLabel}`, value: month === months.thisMonth.key ? row.pendingTotal : row.pendingLastMonthAndBefore },
    { id: 'all', title: 'Everything pending (including this month)', value: row.pendingTotal },
  ];

  return (
    <FormSheet
      visible
      onClose={onClose}
      dismissible={!saving}
      title={`Deduct from ${row.staffName}'s salary`}
      subtitle="Settle staff cash while paying salary."
      footer={
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
          <Btn title="Cancel" variant="ghost" onPress={onClose} disabled={saving} />
          <Btn title={`Deduct ${formatCurrency(amount)}`} onPress={submit} loading={saving} disabled={!(amount > 0)} />
        </View>
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Field label="Which month's salary are you paying?">
        <Segmented
          value={month}
          onChange={setMonth}
          options={[months.lastMonth, months.thisMonth].map((m) => ({ id: m.key, label: m.label }))}
        />
      </Field>
      <Field label="What should be deducted?">
        <View style={{ gap: 8 }}>
          {includeOptions.map((opt) => {
            const active = include === opt.id;
            return (
              <Pressable
                key={opt.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                onPress={() => setInclude(opt.id)}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: active ? colors.accent : colors.border, backgroundColor: active ? colors.accentSoft : colors.surface }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={18} color={active ? colors.accent : colors.textMuted} />
                  <Text style={{ flex: 1, color: colors.text, fontSize: 13 }}>{opt.title}</Text>
                </View>
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>{formatCurrency(opt.value)}</Text>
              </Pressable>
            );
          })}
        </View>
      </Field>
      <Field label={`${row.staffName}'s monthly salary (₹)`} hint="Optional — only to show you how much to pay in hand. Not saved.">
        <Input value={salary} onChangeText={setSalary} keyboardType="decimal-pad" placeholder="e.g. 12000" />
      </Field>
      <View style={{ gap: 6, padding: 14, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.warning, backgroundColor: colors.warningSoft }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>Cut from {monthLabel} salary</Text>
          <Text style={{ color: colors.warning, fontSize: 13, fontWeight: '800' }}>− {formatCurrency(amount)}</Text>
        </View>
        {salaryNum > 0 ? (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: colors.textMuted, fontSize: 13 }}>Salary</Text>
              <Text style={{ color: colors.text, fontSize: 13 }}>{formatCurrency(salaryNum)}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.warning, paddingTop: 6 }}>
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>Pay in hand</Text>
              <Text style={{ color: colors.text, fontSize: 16, fontWeight: '900' }}>{formatCurrency(Math.max(0, salaryNum - amount))}</Text>
            </View>
            {amount > salaryNum ? (
              <Text style={{ color: colors.danger, fontSize: 11 }}>
                The advance is more than the salary. {formatCurrency(amount - salaryNum)} will still be owed — consider deducting only up to the salary month.
              </Text>
            ) : null}
          </>
        ) : null}
        <Text style={{ color: colors.textMuted, fontSize: 11 }}>
          These records will be marked “Settled — deducted from {monthLabel} salary”. You can undo it from the badge.
        </Text>
      </View>
    </FormSheet>
  );
}
