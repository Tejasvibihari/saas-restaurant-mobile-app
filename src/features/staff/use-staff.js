import { useCallback, useEffect, useRef, useState } from 'react';
import { staffApi } from '../../services/api';

const FALLBACK_METADATA = {
  roles: ['kitchen', 'waiter', 'cashier', 'host', 'other'],
  permissions: [],
  roleDefaults: {},
};

export function useStaff() {
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState('');
  const [staff, setStaff] = useState([]);
  const [metadata, setMetadata] = useState(FALLBACK_METADATA);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [staffLoading, setStaffLoading] = useState(false);
  const [error, setError] = useState('');
  // A PIN the server generated: { name, phone, pin }. Only a hash is stored, so it is shown once.
  const [issuedPin, setIssuedPin] = useState(null);
  const staffRequest = useRef(0);

  const noteIssuedPin = (data, person) => {
    if (!data?.generatedPin) return;
    // Wait for the form or confirm dialog to finish closing: iOS can't open two dialogs at once.
    setTimeout(() => setIssuedPin({ name: person?.name ?? '', phone: person?.phone ?? '', pin: data.generatedPin }), 450);
  };

  const loadStaff = useCallback(async (id) => {
    const request = ++staffRequest.current;
    setStaff([]);
    setError('');
    if (!id) return;
    setStaffLoading(true);
    try {
      const data = await staffApi.list(id);
      if (request === staffRequest.current) setStaff(Array.isArray(data?.staff) ? data.staff : []);
    } catch (err) {
      if (request === staffRequest.current) setError(err?.message || "Couldn't load staff.");
    } finally {
      if (request === staffRequest.current) setStaffLoading(false);
    }
  }, []);

  const loadAll = useCallback(
    async (preferredId = '') => {
      setError('');
      try {
        const data = await staffApi.branches();
        const list = Array.isArray(data?.branches) ? data.branches : [];
        setBranches(list);
        if (data?.metadata) setMetadata(data.metadata);
        const id = list.some((b) => b._id === preferredId) ? preferredId : (list[0]?._id ?? '');
        setBranchId(id);
        setStatus('ready');
        await loadStaff(id);
      } catch (err) {
        setError(err?.message || "Couldn't load branches and staff.");
        setStatus((prev) => (prev === 'ready' ? 'ready' : 'error'));
      }
    },
    [loadStaff],
  );

  useEffect(() => {
    const t = setTimeout(() => loadAll(), 0);
    return () => clearTimeout(t);
  }, [loadAll]);

  const selectBranch = (id) => {
    setBranchId(id);
    loadStaff(id);
  };
  const replaceBranch = (branch) => {
    if (branch) setBranches((prev) => prev.map((b) => (b._id === branch._id ? branch : b)));
  };
  const changeStaffCount = (by) =>
    setBranches((prev) => prev.map((b) => (b._id === branchId ? { ...b, staffCount: Math.max(0, (b.staffCount ?? 0) + by) } : b)));

  return {
    branches,
    branchId,
    branch: branches.find((b) => b._id === branchId) ?? null,
    staff,
    metadata,
    status,
    staffLoading,
    error,
    issuedPin,
    clearIssuedPin: () => setIssuedPin(null),
    reload: () => loadAll(branchId),
    selectBranch,
    createBranch: async (payload) => {
      const data = await staffApi.createBranch(payload);
      noteIssuedPin(data, payload.manager);
      await loadAll(data?.branch?._id);
    },
    updateBranch: async (payload) => replaceBranch((await staffApi.updateBranch(branchId, payload))?.branch),
    updateManager: async (payload) => {
      const data = await staffApi.updateManager(branchId, payload);
      noteIssuedPin(data, payload.manager);
      replaceBranch(data?.branch);
    },
    resetManagerPin: async (branch) => {
      const data = await staffApi.resetManagerPin(branch._id);
      noteIssuedPin(data, data?.manager ?? branch.manager);
    },
    deleteBranch: async () => {
      await staffApi.deleteBranch(branchId);
      await loadAll();
    },
    createStaff: async (payload) => {
      const data = await staffApi.create(branchId, payload);
      noteIssuedPin(data, data?.staff ?? payload);
      if (data?.staff) {
        setStaff((prev) => [data.staff, ...prev]);
        changeStaffCount(1);
      }
    },
    updateStaff: async (id, payload) => {
      const data = await staffApi.update(id, payload);
      if (data?.staff) setStaff((prev) => prev.map((s) => (s.id === id ? data.staff : s)));
    },
    deleteStaff: async (id) => {
      await staffApi.remove(id);
      setStaff((prev) => prev.filter((s) => s.id !== id));
      changeStaffCount(-1);
    },
    bulkDeleteStaff: async (ids) => {
      await staffApi.bulkDelete(ids);
      setStaff((prev) => prev.filter((s) => !ids.includes(s.id)));
      changeStaffCount(-ids.length);
    },
    resetStaffPin: async (member) => noteIssuedPin(await staffApi.resetPin(member.id), member),
  };
}
