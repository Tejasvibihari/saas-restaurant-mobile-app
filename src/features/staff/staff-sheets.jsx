import { useState } from 'react';
import { Share, Text, View } from 'react-native';
import { AppModal } from '../../components/ui/AppModal';
import { Btn, Checkbox, Field, FormSheet, Input, Notice, Panel, SelectField } from '../../components/ui/controls';
import { Segmented } from '../../components/ui/form-fields';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';

export const ROLE_LABELS = {
  kitchen: 'Cook / Kitchen',
  waiter: 'Waiter',
  cashier: 'Cashier',
  delivery: 'Delivery',
  host: 'Host / Reception',
  other: 'Other',
};

const onlyPin = (text) => text.replace(/\D/g, '').slice(0, 6);
const validPin = (pin) => !pin || /^\d{6}$/.test(pin);

/** Full-screen form with shared saving / error handling. `submit` returns an error string or a promise. */
function StaffSheet({ title, subtitle, saveLabel, submit, onClose, children }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setError('');
    const result = submit();
    if (typeof result === 'string') {
      setError(result);
      return;
    }
    setSaving(true);
    try {
      await result;
      onClose();
    } catch (err) {
      setError(err?.message || "Couldn't save. Try again.");
      setSaving(false);
    }
  };

  return (
    <FormSheet
      visible
      dismissible={!saving}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      footer={
        <View style={{ gap: 10 }}>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Btn title={saveLabel} loading={saving} onPress={save} />
        </View>
      }
    >
      {children}
    </FormSheet>
  );
}

function ManagerFields({ value, onChange, withPin }) {
  const set = (key) => (text) => onChange({ ...value, [key]: text });
  return (
    <>
      <Field label="Manager name *">
        <Input value={value.name} onChangeText={set('name')} placeholder="e.g. Rahul Kumar" autoCapitalize="words" />
      </Field>
      <Field label="Mobile number *" hint={withPin ? undefined : 'A login PIN is generated and shown once.'}>
        <Input value={value.phone} onChangeText={set('phone')} placeholder="+91 98765 00000" keyboardType="phone-pad" />
      </Field>
      <Field label="Email (optional)">
        <Input value={value.email} onChangeText={set('email')} placeholder="manager@restaurant.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
      </Field>
      {withPin ? (
        <Field label="6-digit login PIN (optional)" hint="Leave blank to keep the current PIN, or to generate one for a new manager.">
          <Input value={value.pin} onChangeText={(t) => set('pin')(onlyPin(t))} keyboardType="number-pad" secureTextEntry maxLength={6} />
        </Field>
      ) : null}
    </>
  );
}

function managerError(m) {
  if (!m.name.trim()) return 'Manager name is required.';
  if (!m.phone.trim()) return 'Manager mobile number is required.';
  if (!validPin(m.pin)) return 'Manager PIN must be exactly 6 digits.';
  return '';
}

function managerPayload(m) {
  return { name: m.name.trim(), email: m.email.trim(), phone: m.phone.trim(), ...(m.pin ? { pin: m.pin } : {}) };
}

export function NewBranchSheet({ restaurantName: globalName, ownerManagesOne, onClose, onCreate }) {
  const { colors } = useTheme();
  const [name, setName] = useState('');
  const [restaurantName, setRestaurantName] = useState(globalName);
  const [contactNumber, setContactNumber] = useState('');
  const [address, setAddress] = useState('');
  const [managerType, setManagerType] = useState(ownerManagesOne ? 'assigned' : 'owner');
  const [manager, setManager] = useState({ name: '', email: '', phone: '', pin: '' });
  const [copyMenu, setCopyMenu] = useState(true);

  const submit = () => {
    if (!name.trim()) return 'Branch name is required.';
    if (!contactNumber.trim()) return 'Branch contact number is required.';
    const problem = managerType === 'assigned' ? managerError(manager) : '';
    if (problem) return problem;
    return onCreate({
      name: name.trim(),
      restaurantName: restaurantName.trim() || globalName,
      contactNumber: contactNumber.trim(),
      address: { fullAddress: address.trim() },
      managerType,
      ...(managerType === 'assigned' ? { manager: managerPayload(manager) } : {}),
      copyMenuFromMainBranch: copyMenu,
    });
  };

  return (
    <StaffSheet title="Create New Branch" subtitle="Every branch has one dedicated manager." saveLabel="Create branch" submit={submit} onClose={onClose}>
      <Field label="Branch name (internal) *" hint="Identifies this branch by location. Customers don't see it as your brand.">
        <Input value={name} onChangeText={setName} placeholder="e.g. Boring Road Outlet" />
      </Field>
      <Field label="Contact number *">
        <Input value={contactNumber} onChangeText={setContactNumber} placeholder="+91 98765 43210" keyboardType="phone-pad" />
      </Field>
      <Field label="Restaurant name (customer-facing)" hint="Shown on this branch's QR menu, splash screen, and invoices.">
        <Input value={restaurantName} onChangeText={setRestaurantName} placeholder={globalName || 'Uses global restaurant name'} />
      </Field>
      <Field label="Address">
        <Input value={address} onChangeText={setAddress} placeholder="Street, area, city" />
      </Field>
      <Panel title="Who will manage this branch?">
        {ownerManagesOne ? <Notice tone="warning">You already manage another branch, so this one needs its own manager.</Notice> : null}
        <Segmented
          value={managerType}
          onChange={setManagerType}
          options={[
            { value: 'owner', label: 'I will', disabled: ownerManagesOne },
            { value: 'assigned', label: 'Assign a manager' },
          ]}
        />
        {managerType === 'assigned' ? <ManagerFields value={manager} onChange={setManager} /> : null}
      </Panel>
      <Panel title="Use the main branch's menu?" subtitle="Copies dishes and categories only. Stock and availability stay separate.">
        <Segmented
          value={copyMenu}
          onChange={setCopyMenu}
          options={[
            { value: true, label: 'Yes, copy menu' },
            { value: false, label: 'No, start empty' },
          ]}
        />
      </Panel>
      <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 18 }}>
        Next: open Table QRs, set the branch geo-fence, then add tables and the takeaway QR. Customers can only order at a table from inside the geo-fence.
      </Text>
    </StaffSheet>
  );
}

export function EditBranchSheet({ branch, restaurantName: globalName, onClose, onSave }) {
  const [form, setForm] = useState({
    name: branch.name || '',
    restaurantName: branch.restaurantName || '',
    contactNumber: branch.contactNumber || '',
    fullAddress: branch.address?.fullAddress || '',
    city: branch.address?.city || '',
    state: branch.address?.state || '',
    postalCode: branch.address?.postalCode || '',
    status: branch.status || 'active',
  });
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  const submit = () => {
    if (!form.name.trim()) return 'Branch name is required.';
    if (!form.contactNumber.trim()) return 'Contact number is required.';
    return onSave({
      name: form.name.trim(),
      restaurantName: form.restaurantName.trim(),
      contactNumber: form.contactNumber.trim(),
      status: form.status,
      address: {
        fullAddress: form.fullAddress.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        postalCode: form.postalCode.trim(),
      },
    });
  };

  return (
    <StaffSheet title="Edit Branch Details" subtitle={branch.name} saveLabel="Save Changes" submit={submit} onClose={onClose}>
      <Field label="Branch name (internal) *">
        <Input value={form.name} onChangeText={set('name')} />
      </Field>
      <Field label="Contact number *">
        <Input value={form.contactNumber} onChangeText={set('contactNumber')} keyboardType="phone-pad" />
      </Field>
      <Field label="Restaurant name (customer-facing)" hint="Printed on this branch's invoices and shown on the QR menu. Leave blank to use your global name.">
        <Input value={form.restaurantName} onChangeText={set('restaurantName')} placeholder={globalName ? `Global: ${globalName}` : 'Uses global restaurant name'} />
      </Field>
      <Field label="Full address">
        <Input value={form.fullAddress} onChangeText={set('fullAddress')} placeholder="Street, landmark, area" />
      </Field>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Field label="City" style={{ flex: 1 }}>
          <Input value={form.city} onChangeText={set('city')} />
        </Field>
        <Field label="State" style={{ flex: 1 }}>
          <Input value={form.state} onChangeText={set('state')} />
        </Field>
      </View>
      <Field label="Postal code">
        <Input value={form.postalCode} onChangeText={set('postalCode')} keyboardType="number-pad" />
      </Field>
      <Field label="Status">
        <Segmented
          value={form.status}
          onChange={set('status')}
          options={[
            { value: 'active', label: 'Active' },
            { value: 'inactive', label: 'Inactive' },
          ]}
        />
      </Field>
    </StaffSheet>
  );
}

export function ManagerSheet({ branch, ownerManagesOther, onClose, onSave }) {
  const [type, setType] = useState(branch.managerType === 'owner' ? 'owner' : 'assigned');
  const [manager, setManager] = useState({
    name: branch.manager?.name ?? '',
    email: branch.manager?.email ?? '',
    phone: branch.manager?.phone ?? '',
    pin: '',
  });

  const submit = () => {
    if (type === 'owner') return onSave({ managerType: type });
    return managerError(manager) || onSave({ managerType: type, manager: managerPayload(manager) });
  };

  return (
    <StaffSheet title={`Manager for ${branch.name}`} saveLabel="Save manager" submit={submit} onClose={onClose}>
      <Segmented
        value={type}
        onChange={setType}
        options={[
          { value: 'owner', label: 'Owner (You)', disabled: ownerManagesOther },
          { value: 'assigned', label: 'Assigned Manager' },
        ]}
      />
      {ownerManagesOther ? <Notice>You already manage another branch, so this one needs its own manager.</Notice> : null}
      {type === 'assigned' ? <ManagerFields value={manager} onChange={setManager} withPin /> : null}
    </StaffSheet>
  );
}

export function StaffMemberSheet({ member, branchName, metadata, onClose, onSave }) {
  const { colors } = useTheme();
  const isEdit = Boolean(member);
  const [form, setForm] = useState({
    name: member?.name ?? '',
    email: member?.email ?? '',
    phone: member?.phone ?? '',
    pin: '',
    role: member?.role ?? 'waiter',
    employmentType: member?.employmentType ?? 'full_time',
    status: member?.status ?? 'active',
    permissions: member?.permissions ?? metadata.roleDefaults?.waiter ?? [],
  });
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const defaultsFor = (role) => metadata.roleDefaults?.[role] ?? [];
  const toggle = (key) =>
    setForm((f) => ({ ...f, permissions: f.permissions.includes(key) ? f.permissions.filter((k) => k !== key) : [...f.permissions, key] }));
  const allPermissions = metadata.permissions ?? [];
  const groups = [...new Set(allPermissions.map((p) => p.group))];

  const submit = () => {
    if (!form.name.trim()) return 'Staff member name is required.';
    if (!isEdit && !form.phone.trim()) return 'Mobile number is required for staff login.';
    if (!validPin(form.pin)) return 'Login PIN must be exactly 6 digits.';
    const common = {
      name: form.name.trim(),
      role: form.role,
      employmentType: form.employmentType,
      permissions: form.permissions,
      ...(form.pin ? { pin: form.pin } : {}),
    };
    return onSave(isEdit ? { ...common, status: form.status } : { ...common, email: form.email.trim(), phone: form.phone.trim() });
  };

  return (
    <StaffSheet
      title={isEdit ? `Edit ${member.name}` : `Add Staff to ${branchName}`}
      subtitle="Pick a role, then fine-tune permissions."
      saveLabel={isEdit ? 'Save changes' : 'Add staff member'}
      submit={submit}
      onClose={onClose}
    >
      <Field label="Full name *">
        <Input value={form.name} onChangeText={set('name')} placeholder="e.g. Amit Verma" autoCapitalize="words" />
      </Field>
      {isEdit ? null : (
        <>
          <Field label="Mobile number *">
            <Input value={form.phone} onChangeText={set('phone')} placeholder="+91 98765 00000" keyboardType="phone-pad" />
          </Field>
          <Field label="Email (optional)">
            <Input value={form.email} onChangeText={set('email')} placeholder="staff@restaurant.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
          </Field>
        </>
      )}
      <Field label="Role" hint="Changing the role resets permissions to that role's defaults.">
        <SelectField
          title="Role"
          value={form.role}
          onChange={(role) => setForm((f) => ({ ...f, role, permissions: defaultsFor(role) }))}
          options={(metadata.roles ?? []).map((r) => ({ value: r, label: ROLE_LABELS[r] ?? r }))}
        />
      </Field>
      <Field label={isEdit ? 'Reset 6-digit PIN (optional)' : '6-digit login PIN'} hint={isEdit ? 'Leave blank to keep the current PIN.' : 'Leave blank to generate a random PIN.'}>
        <Input value={form.pin} onChangeText={(t) => set('pin')(onlyPin(t))} keyboardType="number-pad" maxLength={6} />
      </Field>
      <Field label="Employment type">
        <Segmented
          value={form.employmentType}
          onChange={set('employmentType')}
          options={[
            { value: 'full_time', label: 'Full-time' },
            { value: 'part_time', label: 'Part-time' },
            { value: 'contract', label: 'Contract' },
          ]}
        />
      </Field>
      {isEdit ? (
        <Field label="Account status">
          <Segmented
            value={form.status}
            onChange={set('status')}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
              { value: 'suspended', label: 'Suspended' },
            ]}
          />
        </Field>
      ) : null}

      <Panel
        title={`Permissions (${form.permissions.length} on)`}
        right={<Btn size="sm" variant="ghost" title="Reset" accessibilityLabel="Reset to role defaults" onPress={() => set('permissions')(defaultsFor(form.role))} />}
      >
        {groups.map((group) => (
          <View key={group}>
            <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '700' }}>{group}</Text>
            {allPermissions
              .filter((p) => p.group === group)
              .map((perm) => (
                <View key={perm.key} style={{ minHeight: 44, justifyContent: 'center' }}>
                  <Checkbox label={perm.label} checked={form.permissions.includes(perm.key)} onChange={() => toggle(perm.key)} />
                </View>
              ))}
          </View>
        ))}
      </Panel>
    </StaffSheet>
  );
}

/** The server stores only a hash, so this is the one time the PIN can be read. */
export function IssuedPinModal({ issued, onClose }) {
  const { colors } = useTheme();
  const who = issued?.name || 'this account';
  const share = () =>
    Share.share({
      message: `Login details for ${who}\n${issued.phone ? `Mobile: ${issued.phone}\n` : ''}PIN: ${issued.pin}`,
    }).catch(() => {});
  return (
    <AppModal
      visible={Boolean(issued)}
      dismissOnBackdrop={false}
      title={`Login PIN for ${who}`}
      description={`They sign in with ${issued?.phone || 'their mobile number'} and this PIN.`}
      actions={
        <>
          <Btn variant="secondary" icon="share-outline" title="Share" onPress={share} />
          <Btn title="I've noted the PIN" onPress={onClose} />
        </>
      }
    >
      <View style={{ padding: 16, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted, alignItems: 'center' }}>
        <Text
          selectable
          accessibilityLabel={`PIN ${(issued?.pin ?? '').split('').join(' ')}`}
          style={{ color: colors.text, fontSize: 30, fontWeight: '800', letterSpacing: 8 }}
        >
          {issued?.pin}
        </Text>
      </View>
      <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 17, marginTop: 12 }}>
        Shown only once. Share it privately. If it gets lost, use Reset PIN to issue a new one.
      </Text>
    </AppModal>
  );
}
