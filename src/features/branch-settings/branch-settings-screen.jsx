import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useFloatingBar, useUnsavedGuard } from '../../components/layout/app-shell';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { Spinner } from '../../components/ui/Spinner';
import { Btn, Chip, ChipRow, Notice } from '../../components/ui/controls';
import { Segmented, useConfirm } from '../../components/ui/form-fields';
import { SaveBar } from '../../components/ui/save-bar';
import { tablesApi } from '../../services/api';
import { useAuth } from '../auth/AuthProvider';
import { branchDraft, isSame } from './branch-settings-model';
import { OrdersPanel } from './orders-panel';
import { SplashPanel } from './splash-panel';
import { ThemePanel } from './theme-panel';

const SECTIONS = [
  { key: 'theme', label: 'Color Theme', save: tablesApi.updateTheme },
  { key: 'splash', label: 'Splash Screen', save: tablesApi.updateSplash },
  { key: 'orders', label: 'Order & Payment', save: tablesApi.updateOrderSettings },
];

export function BranchSettingsScreen() {
  const [confirm, confirmNode] = useConfirm();
  const [branches, setBranches] = useState([]);
  const [branch, setBranch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unsaved, setUnsaved] = useState('');
  const [section, setSection] = useState('theme');
  const requestId = useRef(0);

  const load = useCallback(async (branchId) => {
    const id = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const res = await tablesApi.getOverview(branchId);
      if (id !== requestId.current) return;
      setBranches(Array.isArray(res?.branches) ? res.branches : []);
      setBranch(res?.branch ?? null);
    } catch (err) {
      if (id === requestId.current) setError(err?.message || "Couldn't load branches.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const onSaved = useCallback((next) => {
    setBranch(next);
    setBranches((prev) => prev.map((b) => (b._id === next._id ? next : b)));
  }, []);

  const switchBranch = (id) => {
    if (id === branch?._id) return;
    if (!unsaved) {
      load(id);
      return;
    }
    confirm({
      title: `Unsaved ${unsaved} changes`,
      message: `You haven't saved your changes for "${branch?.name}". Switching branches will discard them.`,
      confirmLabel: 'Discard & Switch',
      cancelLabel: 'Stay',
      destructive: true,
      onConfirm: () => load(id),
    });
  };

  return (
    <View style={{ gap: 12 }}>
      <PageHeader eyebrow="MANAGE" title="Branch Settings" description="Each branch's QR menu theme, splash screen, and ordering & payment rules." />
      {branches.length > 1 ? (
        <ChipRow>
          {branches.map((b) => (
            <Chip key={b._id} label={`${b.name}${b.isMainBranch ? ' (Main)' : ''}`} active={b._id === branch?._id} onPress={() => switchBranch(b._id)} />
          ))}
        </ChipRow>
      ) : null}
      {error ? <Notice tone="error" action={<Btn size="sm" variant="secondary" title="Try again" onPress={() => load(branch?._id)} />}>{error}</Notice> : null}
      {loading && !branch ? (
        <SectionCard>
          <Spinner size="large" label="Loading branch settings…" />
        </SectionCard>
      ) : null}
      {branch ? (
        <>
          <Segmented value={section} onChange={setSection} options={SECTIONS.map((s) => ({ value: s.key, label: s.label }))} />
          {/* A new key starts a fresh draft for each branch. */}
          <BranchEditor
            key={branch._id}
            branch={branch}
            section={section}
            mainSplash={branches.find((b) => b.isMainBranch)?.splashScreen}
            onSaved={onSaved}
            onUnsavedChange={setUnsaved}
          />
        </>
      ) : null}
      {confirmNode}
    </View>
  );
}

function BranchEditor({ branch, section, mainSplash, onSaved, onUnsavedChange }) {
  const { user } = useAuth();
  const restaurantName = branch.restaurantName?.trim() || user?.restaurant?.name || user?.restaurantName || '';
  const saved = useMemo(() => branchDraft(branch), [branch]);
  const [draft, setDraft] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const changed = useMemo(() => SECTIONS.filter((s) => !isSame(draft[s.key], saved[s.key])), [draft, saved]);
  const summary = changed.map((s) => s.label).join(', ');
  useUnsavedGuard(summary);
  useEffect(() => {
    onUnsavedChange(summary);
    return () => onUnsavedChange('');
  }, [onUnsavedChange, summary]);

  const update = (key) => (patch) => {
    setError('');
    setNotice('');
    setDraft((d) => ({ ...d, [key]: { ...d[key], ...patch } }));
  };

  const save = useCallback(async () => {
    setSaving(true);
    setError('');
    try {
      for (const s of changed) {
        const res = await s.save(branch._id, draft[s.key]);
        if (res?.branch) {
          const fresh = branchDraft(res.branch)[s.key];
          onSaved(res.branch);
          setDraft((d) => ({ ...d, [s.key]: fresh }));
        }
      }
      setNotice(`Saved for ${branch.name}.`);
    } catch (err) {
      setError(err?.message || "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }, [branch._id, branch.name, changed, draft, onSaved]);

  const discard = useCallback(() => {
    setDraft(saved);
    setError('');
  }, [saved]);

  const renderBar = useMemo(() => {
    if (!summary) return null;
    return function renderSaveBar() {
      return <SaveBar message="Unsaved changes" detail={summary} error={error} saving={saving} onDiscard={discard} onSave={save} />;
    };
  }, [discard, error, save, saving, summary]);
  useFloatingBar(renderBar);

  return (
    <View style={{ gap: 12 }} pointerEvents={saving ? 'none' : 'auto'}>
      {notice ? <Notice tone="success" onClose={() => setNotice('')}>{notice}</Notice> : null}
      {section === 'theme' ? <ThemePanel branch={branch} restaurantName={restaurantName} theme={draft.theme} onChange={update('theme')} /> : null}
      {section === 'splash' ? (
        <SplashPanel branch={branch} restaurantName={restaurantName} mainSplash={mainSplash} theme={draft.theme} splash={draft.splash} onChange={update('splash')} />
      ) : null}
      {section === 'orders' ? <OrdersPanel branch={branch} settings={draft.orders} onChange={update('orders')} /> : null}
    </View>
  );
}
