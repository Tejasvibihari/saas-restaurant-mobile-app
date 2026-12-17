import { useMemo, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { Spinner } from '../../components/ui/Spinner';
import { Badge, Btn, Checkbox, Chip, ChipRow, Input, Notice } from '../../components/ui/controls';
import { useConfirm } from '../../components/ui/form-fields';
import { resolveMediaUrl } from '../../services/media';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';
import { useAuth } from '../auth/AuthProvider';
import { EditBranchSheet, IssuedPinModal, ManagerSheet, NewBranchSheet, ROLE_LABELS, StaffMemberSheet } from './staff-sheets';
import { useStaff } from './use-staff';

const STATUS_TONES = { active: 'success', invited: 'accent', inactive: 'neutral', suspended: 'danger' };

export function StaffScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  // The server lets only the owner create/delete branches and change managers.
  const isOwner = user?.userType === 'admin' || (!user?.userType && user?.role === 'admin');
  const isManager = user?.userType === 'branch_manager';
  const perms = Array.isArray(user?.permissions) ? user.permissions : [];
  const canManageStaff = isOwner || isManager || perms.includes('*') || perms.includes('staff.manage');

  const store = useStaff();
  const { branches, branch, staff, metadata, status } = store;
  const [confirm, confirmNode] = useConfirm();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('all');
  const [selectedIds, setSelectedIds] = useState([]);
  const [sheet, setSheet] = useState(null); // { type: 'newBranch' | 'editBranch' | 'manager' | 'staff', member? }
  const closeSheet = () => setSheet(null);

  const restaurantName = user?.restaurant?.name || '';
  const permissionLabels = useMemo(() => new Map((metadata.permissions ?? []).map((p) => [p.key, p.label])), [metadata.permissions]);
  const q = search.trim().toLowerCase();
  const visible = staff.filter(
    (s) => (role === 'all' || s.role === role) && (!q || `${s.name} ${s.email ?? ''} ${s.phone ?? ''}`.toLowerCase().includes(q)),
  );
  const allSelected = visible.length > 0 && visible.every((s) => selectedIds.includes(s.id));
  const countOf = (r) => staff.filter((s) => s.role === r).length;

  const selectBranch = (id) => {
    setSelectedIds([]);
    setRole('all');
    setSearch('');
    store.selectBranch(id);
  };
  const toggleSelect = (id) => setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const askDeleteBranch = () =>
    confirm({
      title: `Delete "${branch.name}"?`,
      message: 'This branch, its manager assignment, and its staff will be removed.',
      confirmLabel: 'Delete branch',
      destructive: true,
      onConfirm: async () => {
        await store.deleteBranch();
        setSelectedIds([]);
      },
    });
  const askDeleteStaff = (member) =>
    confirm({
      title: `Remove "${member.name}"?`,
      message: 'This staff member will lose access to this branch.',
      confirmLabel: 'Remove staff',
      destructive: true,
      onConfirm: async () => {
        await store.deleteStaff(member.id);
        setSelectedIds((prev) => prev.filter((id) => id !== member.id));
      },
    });
  const askBulkDelete = () =>
    confirm({
      title: `Remove ${selectedIds.length} selected staff?`,
      message: 'Selected staff members will be permanently removed from this branch.',
      confirmLabel: `Remove ${selectedIds.length}`,
      destructive: true,
      onConfirm: async () => {
        await store.bulkDeleteStaff(selectedIds);
        setSelectedIds([]);
      },
    });
  const askResetPin = (name, run) =>
    confirm({
      title: `Reset PIN for ${name}?`,
      message: 'Their current PIN stops working. A new PIN is shown to you once to pass on.',
      confirmLabel: 'Reset PIN',
      onConfirm: run,
    });

  return (
    <View style={{ gap: 12 }}>
      <PageHeader
        eyebrow="MANAGE"
        title="Branches & Staff"
        description="Manage branches, assign branch managers, and control staff roles & permissions."
        action={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {isOwner ? <Btn size="sm" variant="secondary" icon="business-outline" title="New Branch" disabled={status !== 'ready'} onPress={() => setSheet({ type: 'newBranch' })} /> : null}
            {canManageStaff ? <Btn size="sm" icon="person-add-outline" title="Add Staff" disabled={!branch} onPress={() => setSheet({ type: 'staff' })} /> : null}
          </View>
        }
      />

      {store.error ? <Notice tone="error" action={<Btn size="sm" variant="secondary" title="Try again" onPress={store.reload} />}>{store.error}</Notice> : null}

      {status === 'loading' ? (
        <SectionCard>
          <Spinner size="large" label="Loading branches & staff…" />
        </SectionCard>
      ) : null}

      {status === 'ready' ? (
        <>
          {branches.length > 1 ? (
            <ChipRow>
              {branches.map((b) => (
                <Chip key={b._id} label={`${b.name} · ${b.staffCount ?? 0}`} active={b._id === store.branchId} onPress={() => selectBranch(b._id)} />
              ))}
            </ChipRow>
          ) : null}

          {branch ? (
            <BranchCard
              branch={branch}
              isOwner={isOwner}
              canEdit={isOwner || isManager}
              canDelete={isOwner && !branch.isMainBranch && branches.length > 1}
              onEdit={() => setSheet({ type: 'editBranch' })}
              onDelete={askDeleteBranch}
              onChangeManager={() => setSheet({ type: 'manager' })}
              onResetPin={() => askResetPin(branch.manager?.name || 'the branch manager', () => store.resetManagerPin(branch))}
            />
          ) : null}

          <Input accessibilityLabel="Search staff" value={search} onChangeText={setSearch} placeholder="Search staff by name, email, or phone" autoCorrect={false} autoCapitalize="none" clearButtonMode="while-editing" />
          <ChipRow>
            <Chip label={`All · ${staff.length}`} active={role === 'all'} onPress={() => setRole('all')} />
            {(metadata.roles ?? []).map((r) => (
              <Chip key={r} label={`${ROLE_LABELS[r] ?? r} · ${countOf(r)}`} active={role === r} onPress={() => setRole(r)} />
            ))}
          </ChipRow>

          {canManageStaff && visible.length > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 }}>
              <Checkbox label={`Select all (${visible.length})`} checked={allSelected} onChange={() => setSelectedIds(allSelected ? [] : visible.map((s) => s.id))} />
              {selectedIds.length > 0 ? <Btn size="sm" variant="danger" title={`Remove (${selectedIds.length})`} onPress={askBulkDelete} /> : null}
            </View>
          ) : null}

          {store.staffLoading ? (
            <SectionCard>
              <Spinner label="Loading staff…" />
            </SectionCard>
          ) : null}
          {!store.staffLoading && !store.error && visible.length === 0 ? (
            <SectionCard>
              <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700', textAlign: 'center' }}>
                {staff.length ? 'No staff match your search' : `No staff in ${branch?.name ?? 'this branch'} yet`}
              </Text>
              {staff.length === 0 && canManageStaff ? (
                <>
                  <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center', marginTop: 4, marginBottom: 14 }}>
                    Add cooks, waiters, or cashiers and choose exactly what each can do.
                  </Text>
                  <Btn icon="person-add-outline" title="Add first staff member" disabled={!branch} onPress={() => setSheet({ type: 'staff' })} />
                </>
              ) : null}
            </SectionCard>
          ) : null}
          {visible.map((member) => (
            <StaffCard
              key={member.id}
              member={member}
              permissionLabels={permissionLabels}
              canManage={canManageStaff}
              selected={selectedIds.includes(member.id)}
              onToggle={() => toggleSelect(member.id)}
              onEdit={() => setSheet({ type: 'staff', member })}
              onResetPin={() => askResetPin(member.name, () => store.resetStaffPin(member))}
              onDelete={() => askDeleteStaff(member)}
            />
          ))}
        </>
      ) : null}

      {sheet?.type === 'newBranch' ? (
        <NewBranchSheet restaurantName={restaurantName} ownerManagesOne={branches.some((b) => b.managerType === 'owner')} onClose={closeSheet} onCreate={store.createBranch} />
      ) : null}
      {sheet?.type === 'editBranch' && branch ? <EditBranchSheet branch={branch} restaurantName={restaurantName} onClose={closeSheet} onSave={store.updateBranch} /> : null}
      {sheet?.type === 'manager' && branch ? (
        <ManagerSheet branch={branch} ownerManagesOther={branches.some((b) => b.managerType === 'owner' && b._id !== branch._id)} onClose={closeSheet} onSave={store.updateManager} />
      ) : null}
      {sheet?.type === 'staff' && branch ? (
        <StaffMemberSheet
          member={sheet.member}
          branchName={branch.name}
          metadata={metadata}
          onClose={closeSheet}
          onSave={(payload) => (sheet.member ? store.updateStaff(sheet.member.id, payload) : store.createStaff(payload))}
        />
      ) : null}
      <IssuedPinModal issued={store.issuedPin} onClose={store.clearIssuedPin} />
      {confirmNode}
    </View>
  );
}

function BranchCard({ branch, isOwner, canEdit, canDelete, onEdit, onDelete, onChangeManager, onResetPin }) {
  const { colors } = useTheme();
  const assigned = branch.managerType !== 'owner';
  const managerContact = assigned ? branch.manager?.phone || branch.manager?.email : '';
  return (
    <SectionCard style={{ padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>{branch.name}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
            {[branch.contactNumber, branch.address?.fullAddress || branch.address?.city].filter(Boolean).join(' · ') || 'No contact details'}
          </Text>
        </View>
        {branch.isMainBranch ? <Badge tone="accent" label="Main" /> : null}
        {branch.status === 'inactive' ? <Badge label="Inactive" /> : null}
      </View>
      <View style={{ padding: 12, gap: 10, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted }}>
        <View>
          <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '600' }}>Branch manager</Text>
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700', marginTop: 2 }}>{assigned ? branch.manager?.name || 'Assigned manager' : 'Owner'}</Text>
          {managerContact ? <Text style={{ color: colors.textMuted, fontSize: 12 }}>{managerContact}</Text> : null}
        </View>
        {isOwner ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Btn size="sm" variant="secondary" title="Change Manager" onPress={onChangeManager} />
            {assigned && branch.manager ? <Btn size="sm" variant="secondary" icon="key-outline" title="Reset PIN" onPress={onResetPin} /> : null}
          </View>
        ) : null}
      </View>
      {canEdit ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn size="sm" variant="secondary" icon="create-outline" title="Edit branch" onPress={onEdit} />
          {canDelete ? <Btn size="sm" variant="dangerSoft" icon="trash-outline" title="Delete branch" onPress={onDelete} /> : null}
        </View>
      ) : null}
    </SectionCard>
  );
}

function StaffCard({ member, permissionLabels, canManage, selected, onToggle, onEdit, onResetPin, onDelete }) {
  const { colors } = useTheme();
  const permissions = Array.isArray(member.permissions) ? member.permissions : [];
  const shown = permissions.slice(0, 3).map((key) => permissionLabels.get(key) ?? key).join(', ');
  const initials = (member.name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return (
    <SectionCard style={{ padding: 14, gap: 10, borderColor: selected ? colors.accent : colors.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {canManage ? <Checkbox checked={selected} onChange={onToggle} /> : null}
        {member.avatarUrl ? (
          <Image source={{ uri: resolveMediaUrl(member.avatarUrl) }} style={{ width: 40, height: 40, borderRadius: 20 }} />
        ) : (
          <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft }}>
            <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>{initials}</Text>
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{member.name}</Text>
          <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 12, marginTop: 1 }}>{member.phone || member.email}</Text>
        </View>
        <Badge label={member.status} tone={STATUS_TONES[member.status] ?? 'neutral'} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Badge tone="accent" label={ROLE_LABELS[member.role] ?? member.role} />
        {member.employmentType ? <Badge label={member.employmentType.replace('_', ' ')} /> : null}
      </View>
      <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 17 }}>
        {permissions.length ? `Can: ${shown}${permissions.length > 3 ? ` +${permissions.length - 3} more` : ''}` : 'No permissions'}
      </Text>
      {canManage ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn size="sm" variant="secondary" icon="create-outline" title="Edit" style={{ flex: 1 }} onPress={onEdit} />
          <Btn size="sm" variant="secondary" icon="key-outline" title="Reset PIN" style={{ flex: 1 }} onPress={onResetPin} />
          <Btn size="sm" variant="dangerSoft" icon="trash-outline" accessibilityLabel={`Remove ${member.name}`} onPress={onDelete} />
        </View>
      ) : null}
    </SectionCard>
  );
}
