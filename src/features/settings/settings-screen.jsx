import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFloatingBar, useUnsavedGuard } from '../../components/layout/app-shell';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { Spinner } from '../../components/ui/Spinner';
import { Badge, Btn, Field, Input, Notice } from '../../components/ui/controls';
import { useConfirm } from '../../components/ui/form-fields';
import { SaveBar } from '../../components/ui/save-bar';
import { authApi, settingsApi } from '../../services/api';
import { getPushStatus, retryPushRegistration, subscribePushStatus } from '../../services/notifications/order-notifications';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';
import { useAuth } from '../auth/AuthProvider';
import { changedPaths, toDraft, toPatch, validate } from './settings-model';
import { SETTINGS_SECTIONS } from './settings-sections';

export function SettingsScreen() {
  const { user } = useAuth();
  const isOwner = user?.userType === 'admin' || (!user?.userType && user?.role === 'admin');
  return (
    <View style={{ gap: 12 }}>
      <PageHeader
        eyebrow="SYSTEM"
        title="Settings"
        description={isOwner ? 'Preferences for your restaurant, shared with the web admin and all branches.' : 'Preferences for this device and your login.'}
      />
      {isOwner ? <OwnerSettings /> : <PinCard />}
      <DeviceCard />
      <AccountCard />
    </View>
  );
}

function OwnerSettings() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setData(await settingsApi.get());
    } catch (err) {
      setError(err?.message || "Couldn't load settings.");
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  if (data) return <SettingsEditor data={data} onData={setData} />;
  if (error) return <Notice tone="error" action={<Btn size="sm" variant="secondary" title="Try again" onPress={load} />}>{error}</Notice>;
  return (
    <SectionCard>
      <Spinner size="large" label="Loading settings…" />
    </SectionCard>
  );
}

const countIn = (section, paths) => paths.filter((p) => section.prefixes.some((prefix) => p.startsWith(prefix))).length;

function SettingsEditor({ data, onData }) {
  const { colors, applyAppearance, setTheme } = useTheme();
  const { user, applyUser } = useAuth();
  const [confirm, confirmNode] = useConfirm();
  const saved = useMemo(() => toDraft(data), [data]);
  const [draft, setDraft] = useState(saved);
  const [openKey, setOpenKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const paths = useMemo(() => changedPaths(saved, draft), [saved, draft]);
  const errors = useMemo(() => validate(draft, paths), [draft, paths]);
  const errorCount = Object.keys(errors).length;
  const changeCount = paths.length;
  const sectionNames = SETTINGS_SECTIONS.filter((s) => countIn(s, paths) > 0).map((s) => s.title).join(', ');
  useUnsavedGuard(changeCount ? 'settings' : '');

  const set = (path, value) => {
    setError('');
    setNotice('');
    setDraft((d) => ({ ...d, [path]: value }));
  };
  const form = { values: draft, errors, changed: new Set(paths), set };

  /** Takes the server's response as the new saved state and applies it to the app. */
  const accept = useCallback(
    (res, themeChanged) => {
      onData(res);
      setDraft(toDraft(res));
      if (res?.settings?.appearance) {
        applyAppearance(res.settings.appearance);
        if (themeChanged) setTheme(res.settings.appearance.theme);
      }
      // A new user object also makes the app shell re-read name, logo and notification settings.
      if (user) applyUser({ ...user, restaurant: res?.restaurant ?? user.restaurant });
    },
    [applyAppearance, applyUser, onData, setTheme, user],
  );

  const save = useCallback(async () => {
    setSaving(true);
    setError('');
    try {
      accept(await settingsApi.update(toPatch(draft, paths)), paths.includes('appearance.theme'));
      setNotice('Settings saved and applied.');
    } catch (err) {
      setError(err?.message || "Couldn't save settings.");
    } finally {
      setSaving(false);
    }
  }, [accept, draft, paths]);

  const discard = useCallback(() => {
    setDraft(saved);
    setError('');
  }, [saved]);

  const askReset = () =>
    confirm({
      title: 'Reset all settings to defaults?',
      message: 'This replaces your tax, billing, notification, and appearance settings for every branch, including logos and WhatsApp credentials. Your restaurant name is kept.',
      confirmLabel: 'Reset defaults',
      destructive: true,
      onConfirm: async () => {
        accept(await settingsApi.reset(), true);
        setNotice('Settings were reset to defaults.');
      },
    });

  const renderBar = useMemo(() => {
    if (!changeCount) return null;
    const invalid = errorCount ? `Fix ${errorCount} ${errorCount === 1 ? 'field' : 'fields'} to save.` : '';
    return function renderSaveBar() {
      return (
        <SaveBar
          message={`${changeCount} unsaved ${changeCount === 1 ? 'change' : 'changes'}`}
          detail={sectionNames}
          error={error || invalid}
          saving={saving}
          disabled={errorCount > 0}
          onDiscard={discard}
          onSave={save}
        />
      );
    };
  }, [changeCount, discard, error, errorCount, save, saving, sectionNames]);
  useFloatingBar(renderBar);

  return (
    <View style={{ gap: 12 }} pointerEvents={saving ? 'none' : 'auto'}>
      {notice ? <Notice tone="success" onClose={() => setNotice('')}>{notice}</Notice> : null}
      {SETTINGS_SECTIONS.map((section) => {
        const open = openKey === section.key;
        const changes = countIn(section, paths);
        const invalid = countIn(section, Object.keys(errors));
        const { Component } = section;
        return (
          <View key={section.key} style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              onPress={() => setOpenKey(open ? '' : section.key)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 14, paddingVertical: 10 }}
            >
              <Ionicons name={section.icon} size={21} color={open ? colors.accent : colors.textMuted} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{section.title}</Text>
                <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 12, marginTop: 1 }}>{section.hint}</Text>
              </View>
              {invalid ? <Badge tone="danger" label={`${invalid} to fix`} /> : changes ? <Badge tone="accent" label={`${changes} changed`} /> : null}
              <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={17} color={colors.textMuted} />
            </Pressable>
            {open ? (
              <View style={{ gap: 22, padding: 14, borderTopWidth: 1, borderTopColor: colors.border }}>
                <Component form={form} platformChannels={data.platformChannels} whatsappTemplate={data.whatsappTemplate} />
              </View>
            ) : null}
          </View>
        );
      })}
      <Btn variant="secondary" icon="refresh-outline" title="Reset defaults" onPress={askReset} />
      {confirmNode}
    </View>
  );
}

const PUSH_LABELS = { ok: 'Registered', error: 'Not working', working: 'Registering…' };

function DeviceCard() {
  const { colors } = useTheme();
  const [push, setPush] = useState(getPushStatus);
  useEffect(() => subscribePushStatus(setPush), []);
  return (
    <SectionCard title="Order alerts on this phone">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: push.state === 'error' ? colors.danger : colors.text, fontSize: 13, fontWeight: '700' }}>{PUSH_LABELS[push.state] ?? 'Not registered'}</Text>
          {push.detail ? <Text selectable style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>{push.detail}</Text> : null}
        </View>
        <Btn size="sm" variant="secondary" title="Retry" loading={push.state === 'working'} onPress={() => retryPushRegistration()} />
      </View>
      <Text style={{ color: colors.textMuted, fontSize: 11, lineHeight: 16, marginTop: 10 }}>Alerts arrive while the app is closed only if this phone is registered.</Text>
    </SectionCard>
  );
}

const cleanPin = (text) => text.replace(/\D/g, '').slice(0, 6);

function PinCard() {
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null); // { tone, text }

  const save = async () => {
    if (currentPin.length !== 6 || newPin.length !== 6) {
      setMessage({ tone: 'error', text: 'Enter your current and new 6-digit PIN.' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const res = await authApi.changePin({ currentPin, newPin });
      setMessage({ tone: 'success', text: res?.message || 'PIN updated successfully.' });
      setCurrentPin('');
      setNewPin('');
    } catch (err) {
      setMessage({ tone: 'error', text: err?.message || "Couldn't update PIN." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard title="Change my login PIN">
      <View style={{ gap: 12 }}>
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
        <Field label="Current PIN">
          <Input value={currentPin} onChangeText={(t) => setCurrentPin(cleanPin(t))} keyboardType="number-pad" secureTextEntry maxLength={6} />
        </Field>
        <Field label="New 6-digit PIN" hint="Your owner or branch manager can also reset it.">
          <Input value={newPin} onChangeText={(t) => setNewPin(cleanPin(t))} keyboardType="number-pad" secureTextEntry maxLength={6} />
        </Field>
        <Btn title="Update PIN" loading={saving} onPress={save} />
      </View>
    </SectionCard>
  );
}

function AccountCard() {
  const { colors } = useTheme();
  const { user, logout } = useAuth();
  const [busy, setBusy] = useState(false);
  return (
    <SectionCard title="Account">
      <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 12 }}>Signed in as {user?.name || user?.email || user?.phone}</Text>
      <Btn
        variant="dangerSoft"
        icon="log-out-outline"
        title="Sign out"
        loading={busy}
        onPress={() => {
          setBusy(true);
          logout(); // the (app) layout redirects to login once the session is cleared
        }}
      />
    </SectionCard>
  );
}
