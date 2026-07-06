import { Fragment, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';

import { api, type Interface, type InterfaceInput, type Router, type RouterInput } from '../api';
import { AsyncBoundary } from '../components';
import { useAsync } from '../useAsync';

const emptyRouter: RouterInput = {
  routerName: '',
  providerName: '',
  vendor: 'cisco-ios-xe',
  routerModel: '',
  managementAddress: '',
  username: '',
  authMethod: 'private_key_ref',
  privateKey: '',
  description: '',
  capacityMbps: 1000,
  enabled: true,
  parallelPingStreams: 250,
  timeBetweenPingsMs: 0,
  pingTimeoutMs: 1000,
  pollIntervalSeconds: 300,
  backupIntervalMinutes: 60,
  retentionCount: 30,
};

function keyStatusClass(router: Router): string {
  if (router.authMethod !== 'private_key_ref') {
    return 'disabled';
  }
  if (!router.hasPrivateKey) {
    return 'disabled';
  }
  if (router.keyTestStatus === 'passed') {
    return 'optimal';
  }
  return 'running';
}

function keyStatusLabel(router: Router): string {
  if (router.authMethod !== 'private_key_ref') {
    return 'not in use';
  }
  return router.hasPrivateKey ? 'uploaded' : 'missing';
}

function keyTestSummary(router: Router): string {
  if (router.authMethod !== 'private_key_ref') {
    return 'Router is using a non-key auth method.';
  }
  if (!router.hasPrivateKey) {
    return 'No private key uploaded yet.';
  }
  if (router.keyTestStatus === 'passed') {
    return router.keyLastTestedAt
      ? `Last test passed ${new Date(router.keyLastTestedAt).toLocaleString()}.`
      : 'Key is uploaded and ready to test.';
  }
  if (router.keyTestStatus === 'untested') {
    return 'Key uploaded. Validation has not been run yet.';
  }
  return 'Key status is unavailable.';
}

function toRouterInput(router: Router): RouterInput {
  return {
    routerName: router.routerName,
    providerName: router.providerName,
    vendor: router.vendor,
    routerModel: router.routerModel,
    managementAddress: router.managementAddress,
    username: router.username,
    authMethod: router.authMethod,
    privateKey: '',
    description: router.description,
    capacityMbps: router.capacityMbps,
    enabled: router.enabled,
    parallelPingStreams: router.parallelPingStreams,
    timeBetweenPingsMs: router.timeBetweenPingsMs,
    pingTimeoutMs: router.pingTimeoutMs,
    pollIntervalSeconds: router.pollIntervalSeconds,
    backupIntervalMinutes: router.backupIntervalMinutes,
    retentionCount: router.retentionCount,
    pollingStages: router.pollingStages,
  };
}

function emptyInterfaceDraft(): InterfaceInput {
  return {
    interfaceName: '',
    sourceAddress: '',
    interfaceType: 'transit',
    bandwidthMbps: 1000,
    description: '',
    enabled: true,
  };
}

export function SettingsPage() {
  const routers = useAsync(() => api.routers());
  const interfaces = useAsync(() => api.interfaces());

  const [settingsSection, setSettingsSection] = useState<'routers' | 'usersRoles' | 'systemSettings'>('routers');
  const [addingRouter, setAddingRouter] = useState(false);
  const [editingRouterId, setEditingRouterId] = useState<number | undefined>();
  const [editForm, setEditForm] = useState<RouterInput | undefined>();
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string>();
  const [editMessage, setEditMessage] = useState<string>();

  const [keyBusyById, setKeyBusyById] = useState<Record<number, boolean>>({});
  const [autoConfigBusyById, setAutoConfigBusyById] = useState<Record<number, boolean>>({});
  const [undoAutoConfigBusyById, setUndoAutoConfigBusyById] = useState<Record<number, boolean>>({});
  const [interfaceBusyById, setInterfaceBusyById] = useState<Record<number, boolean>>({});
  const [interfaceEditById, setInterfaceEditById] = useState<Record<number, Interface | undefined>>({});
  const [undoAvailableByRouterId, setUndoAvailableByRouterId] = useState<Record<number, boolean>>({});
  const [newInterfaceByRouterId, setNewInterfaceByRouterId] = useState<Record<number, InterfaceInput>>({});
  const [showNewInterfaceByRouterId, setShowNewInterfaceByRouterId] = useState<Record<number, boolean>>({});
  const [selectedInterfaceId, setSelectedInterfaceId] = useState<number | undefined>();
  const [showPrivateKeyEditor, setShowPrivateKeyEditor] = useState(false);

  const [routerMessageById, setRouterMessageById] = useState<Record<number, string | undefined>>({});
  const [routerErrorById, setRouterErrorById] = useState<Record<number, string | undefined>>({});
  const keyUploadInput = useRef<HTMLInputElement | null>(null);
  const interfacePanelRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const interfaceRowRefs = useRef<Record<number, HTMLTableRowElement | null>>({});

  const interfacesByRouter = useMemo(() => {
    const grouped = new Map<number, typeof interfaces.data>();
    for (const iface of interfaces.data ?? []) {
      const list = grouped.get(iface.routerId) ?? [];
      list.push(iface);
      grouped.set(iface.routerId, list);
    }
    return grouped;
  }, [interfaces.data]);

  function canAutoConfig(router: Router): boolean {
    return router.authMethod === 'private_key_ref' && router.keyTestStatus === 'passed';
  }

  function openSection(section: 'routers' | 'usersRoles' | 'systemSettings') {
    setSettingsSection(section);
    closeEdit();
  }

  function setRouterFeedback(routerId: number, message?: string, error?: string) {
    setRouterMessageById((prev) => ({ ...prev, [routerId]: message }));
    setRouterErrorById((prev) => ({ ...prev, [routerId]: error }));
  }

  function updateEdit<K extends keyof RouterInput>(key: K, value: RouterInput[K]) {
    setEditForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  function openAddRouter() {
    setAddingRouter(true);
    setEditingRouterId(undefined);
    setSelectedInterfaceId(undefined);
    setShowPrivateKeyEditor(false);
    setEditForm({ ...emptyRouter, providerName: '' });
    setEditError(undefined);
    setEditMessage(undefined);
  }

  function openEdit(router: Router) {
    setAddingRouter(false);
    setEditingRouterId(router.id);
    setSelectedInterfaceId(undefined);
    setShowPrivateKeyEditor(false);
    setEditForm(toRouterInput(router));
    setEditError(undefined);
    setEditMessage(undefined);
  }

  function closeEdit() {
    setAddingRouter(false);
    setEditingRouterId(undefined);
    setSelectedInterfaceId(undefined);
    setShowPrivateKeyEditor(false);
    setEditForm(undefined);
    setEditError(undefined);
    setEditMessage(undefined);
  }

  async function saveEdit(routerId?: number) {
    if (!editForm) {
      return;
    }

    const payload: RouterInput = {
		...editForm,
		providerName: editForm.routerName.trim(),
		authMethod: 'private_key_ref',
	};

    setEditSaving(true);
    setEditError(undefined);
    try {
      if (addingRouter) {
        await api.createRouter(payload);
        await routers.reload();
        await interfaces.reload();
        closeEdit();
        return;
      }

      if (!routerId) {
        setEditError('No router selected to update.');
        return;
      }

      await api.updateRouter(routerId, payload);
      await routers.reload();
      setEditMessage('Router settings updated.');
    } catch (err) {
      setEditError((err as Error).message);
    } finally {
      setEditSaving(false);
    }
  }

  async function toggleRouterEnabled(id: number, enabled: boolean) {
    try {
      await api.setRouterEnabled(id, enabled);
      await routers.reload();
      await interfaces.reload();
      if (editingRouterId === id) {
        setEditForm((prev) => (prev ? { ...prev, enabled } : prev));
      }
      setRouterFeedback(id, `Router ${enabled ? 'enabled' : 'disabled'}.`, undefined);
    } catch (err) {
      setRouterFeedback(id, undefined, (err as Error).message);
    }
  }

  async function removeRouter(id: number) {
    try {
      await api.deleteRouter(id);
      await routers.reload();
      await interfaces.reload();
      if (editingRouterId === id) {
        closeEdit();
      }
    } catch (err) {
      setRouterFeedback(id, undefined, (err as Error).message);
    }
  }

  async function applyPastedKey(id: number) {
    const privateKey = editForm?.privateKey?.trim() ?? '';
    if (!privateKey) {
      setRouterFeedback(id, undefined, 'Paste a private key before applying.');
      return;
    }

    setKeyBusyById((prev) => ({ ...prev, [id]: true }));
    setRouterFeedback(id, undefined, undefined);
    try {
      await api.setRouterPrivateKey(id, privateKey);
      await routers.reload();
      setEditForm((prev) => (prev ? { ...prev, privateKey: '' } : prev));
      setRouterFeedback(id, 'Private key applied from pasted text.', undefined);
    } catch (err) {
      setRouterFeedback(id, undefined, (err as Error).message);
    } finally {
      setKeyBusyById((prev) => ({ ...prev, [id]: false }));
    }
  }

  async function loadKeyFromFile(file: File | undefined) {
  if (!file) {
    return;
  }

  const privateKey = (await file.text()).trim();
  if (!privateKey) {
    throw new Error('Private key file is empty');
  }

  setEditForm((prev) => (prev ? { ...prev, privateKey } : prev));
  setEditMessage(`Loaded SSH key from ${file.name}.`);
  setEditError(undefined);
  if (keyUploadInput.current) {
    keyUploadInput.current.value = '';
  }
  }

  async function testRouterKey(id: number) {
    setKeyBusyById((prev) => ({ ...prev, [id]: true }));
    setRouterFeedback(id, undefined, undefined);
    try {
      await api.testRouterPrivateKey(id);
      await routers.reload();
      setRouterFeedback(id, 'Private key test completed.', undefined);
    } catch (err) {
      setRouterFeedback(id, undefined, (err as Error).message);
    } finally {
      setKeyBusyById((prev) => ({ ...prev, [id]: false }));
    }
  }

  async function autoConfigInterfaces(router: Router) {
    const shouldProceed = window.confirm(
      'Autoconfig Interfaces may overwrite interface settings. You can undo immediately after autoconfig. Continue?',
    );
    if (!shouldProceed) {
      return;
    }

    setAutoConfigBusyById((prev) => ({ ...prev, [router.id]: true }));
    setRouterFeedback(router.id, undefined, undefined);
    try {
      await api.autoConfigRouterInterfaces(router.id);
      await interfaces.reload();
      setUndoAvailableByRouterId((prev) => ({ ...prev, [router.id]: true }));
      setRouterFeedback(router.id, 'Interfaces auto-configured. Use Undo Autoconfig to restore previous interface settings.', undefined);
    } catch (err) {
      setRouterFeedback(router.id, undefined, (err as Error).message);
    } finally {
      setAutoConfigBusyById((prev) => ({ ...prev, [router.id]: false }));
    }
  }

  async function undoAutoConfig(routerId: number) {
    setUndoAutoConfigBusyById((prev) => ({ ...prev, [routerId]: true }));
    setRouterFeedback(routerId, undefined, undefined);
    try {
      await api.undoAutoConfigRouterInterfaces(routerId);
      await interfaces.reload();
      setUndoAvailableByRouterId((prev) => ({ ...prev, [routerId]: false }));
      setRouterFeedback(routerId, 'Autoconfig changes were undone.', undefined);
    } catch (err) {
      setRouterFeedback(routerId, undefined, (err as Error).message);
    } finally {
      setUndoAutoConfigBusyById((prev) => ({ ...prev, [routerId]: false }));
    }
  }

  async function toggleInterfacePoll(routerId: number, ifaceId: number) {
    const iface = interfaces.data?.find((row) => row.id === ifaceId);
    if (!iface) {
      return;
    }

    setInterfaceBusyById((prev) => ({ ...prev, [ifaceId]: true }));
    setRouterFeedback(routerId, undefined, undefined);
    try {
      await api.updateInterface(iface.id, {
        interfaceName: iface.interfaceName,
        sourceAddress: iface.sourceAddress,
        sourceNetwork: iface.sourceNetwork,
        interfaceType: iface.interfaceType,
        bandwidthMbps: iface.bandwidthMbps,
        description: iface.description,
        enabled: !iface.enabled,
      });
      await interfaces.reload();
      setRouterFeedback(routerId, `Poll switched ${iface.enabled ? 'off' : 'on'} for ${iface.interfaceName}.`, undefined);
    } catch (err) {
      setRouterFeedback(routerId, undefined, (err as Error).message);
    } finally {
      setInterfaceBusyById((prev) => ({ ...prev, [ifaceId]: false }));
    }
  }

  function beginInterfaceEdit(iface: Interface) {
    setInterfaceEditById({ [iface.id]: { ...iface } });
    setSelectedInterfaceId(iface.id);
  }

  function cancelInterfaceEdit(ifaceId: number) {
    setInterfaceEditById((prev) => ({ ...prev, [ifaceId]: undefined }));
    if (selectedInterfaceId === ifaceId) {
      setSelectedInterfaceId(undefined);
    }
  }

  function updateInterfaceDraft<K extends keyof Interface>(
    ifaceId: number,
    key: K,
    value: Interface[K],
  ) {
    setInterfaceEditById((prev) => {
      const draft = prev[ifaceId];
      if (!draft) {
        return prev;
      }
      return { ...prev, [ifaceId]: { ...draft, [key]: value } };
    });
  }

  async function saveInterfaceEdit(routerId: number, ifaceId: number) {
    const draft = interfaceEditById[ifaceId];
    if (!draft) {
      return;
    }

    setInterfaceBusyById((prev) => ({ ...prev, [ifaceId]: true }));
    setRouterFeedback(routerId, undefined, undefined);
    try {
      await api.updateInterface(ifaceId, {
        interfaceName: draft.interfaceName,
        sourceAddress: draft.sourceAddress,
        interfaceType: draft.interfaceType,
        bandwidthMbps: draft.bandwidthMbps,
        description: draft.description,
        enabled: draft.enabled,
      });
      await interfaces.reload();
      setInterfaceEditById((prev) => ({ ...prev, [ifaceId]: undefined }));
      if (selectedInterfaceId === ifaceId) {
        setSelectedInterfaceId(undefined);
      }
      setRouterFeedback(routerId, `Saved interface ${draft.interfaceName}.`, undefined);
    } catch (err) {
      setRouterFeedback(routerId, undefined, (err as Error).message);
    } finally {
      setInterfaceBusyById((prev) => ({ ...prev, [ifaceId]: false }));
    }
  }

  function updateNewInterface<K extends keyof InterfaceInput>(routerId: number, key: K, value: InterfaceInput[K]) {
  setNewInterfaceByRouterId((prev) => ({
    ...prev,
    [routerId]: { ...(prev[routerId] ?? emptyInterfaceDraft()), [key]: value },
  }));
  }

  function openNewInterface(routerId: number) {
  setShowNewInterfaceByRouterId((prev) => ({ ...prev, [routerId]: true }));
  setNewInterfaceByRouterId((prev) => ({ ...prev, [routerId]: prev[routerId] ?? emptyInterfaceDraft() }));
  }

  function cancelNewInterface(routerId: number) {
  setShowNewInterfaceByRouterId((prev) => ({ ...prev, [routerId]: false }));
  setNewInterfaceByRouterId((prev) => ({ ...prev, [routerId]: emptyInterfaceDraft() }));
  }

  async function createInterface(routerId: number) {
  const draft = newInterfaceByRouterId[routerId] ?? emptyInterfaceDraft();
  setInterfaceBusyById((prev) => ({ ...prev, [routerId * -1]: true }));
  setRouterFeedback(routerId, undefined, undefined);
  try {
    await api.createRouterInterface(routerId, draft);
    await interfaces.reload();
    cancelNewInterface(routerId);
    setRouterFeedback(routerId, `Added interface ${draft.interfaceName}.`, undefined);
  } catch (err) {
    setRouterFeedback(routerId, undefined, (err as Error).message);
  } finally {
    setInterfaceBusyById((prev) => ({ ...prev, [routerId * -1]: false }));
  }
  }

  async function deleteInterface(routerId: number, ifaceId: number, ifaceName: string) {
  setInterfaceBusyById((prev) => ({ ...prev, [ifaceId]: true }));
  setRouterFeedback(routerId, undefined, undefined);
  try {
    await api.deleteInterface(ifaceId);
    await interfaces.reload();
    setInterfaceEditById((prev) => ({ ...prev, [ifaceId]: undefined }));
    if (selectedInterfaceId === ifaceId) {
      setSelectedInterfaceId(undefined);
    }
    setRouterFeedback(routerId, `Deleted interface ${ifaceName}.`, undefined);
  } catch (err) {
    setRouterFeedback(routerId, undefined, (err as Error).message);
  } finally {
    setInterfaceBusyById((prev) => ({ ...prev, [ifaceId]: false }));
  }
  }

  const selectedRouter = useMemo(
    () => routers.data?.find((router) => router.id === editingRouterId),
    [routers.data, editingRouterId],
  );
  const selectedInterface = useMemo(
    () =>
      interfaces.data?.find(
        (iface) => iface.id === selectedInterfaceId && iface.routerId === editingRouterId,
      ),
    [interfaces.data, selectedInterfaceId, editingRouterId],
  );

  function jumpToRouters() {
    setSettingsSection('routers');
    closeEdit();
  }

  function jumpToRouter() {
    if (!selectedRouter) {
      return;
    }
    openEdit(selectedRouter);
  }

  function jumpToInterfaces() {
    if (!editingRouterId) {
      return;
    }
    interfacePanelRefs.current[editingRouterId]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function jumpToInterface() {
    if (!selectedInterface || !selectedRouter) {
      return;
    }
    beginInterfaceEdit(selectedInterface);
    interfaceRowRefs.current[selectedInterface.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function togglePrivateKeyEditor() {
    setShowPrivateKeyEditor((prev) => !prev);
  }

  function renderEditor(router?: Router) {
    if (!editForm) {
      return null;
    }

    const routerId = router?.id;
    const routerInterfaces = routerId ? interfacesByRouter.get(routerId) ?? [] : [];

    return (
      <div className="router-edit-panel">
        <div className="drawer-header">
          <div>
            <strong>{addingRouter ? 'Add router' : router?.routerName ?? 'Edit router'}</strong>
            <span className="muted">{addingRouter ? 'Create a new upstream router.' : 'Edit router settings and interfaces.'}</span>
          </div>
          <button type="button" className="drawer-close" onClick={closeEdit} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {routerId && routerMessageById[routerId] && (
          <p className="state-note inline-note">{routerMessageById[routerId]}</p>
        )}
        {routerId && routerErrorById[routerId] && (
          <p className="state-note error inline-note">{routerErrorById[routerId]}</p>
        )}
        {editMessage && <p className="state-note inline-note">{editMessage}</p>}
        {editError && <p className="state-note error inline-note">{editError}</p>}

        {!addingRouter && router && (
          <>
            <div className="router-control-row">
              <div className="stack">
                <span className={`pill ${keyStatusClass(router)}`}>{keyStatusLabel(router)}</span>
                <span className="muted">{keyTestSummary(router)}</span>
              </div>
              <div className="switch-field">
                <span className="switch-label">Router polling</span>
                <label className="switch">
                  <input
                    type="checkbox"
                    checked={router.enabled}
                    onChange={(event) => toggleRouterEnabled(router.id, event.target.checked)}
                  />
                  <span className="switch-slider" />
                </label>
                <span className="muted">{router.enabled ? 'On' : 'Off'}</span>
              </div>
            </div>

            <div className="row-actions">
              <button
                type="button"
                onClick={() => applyPastedKey(router.id)}
                disabled={keyBusyById[router.id] || editForm.authMethod !== 'private_key_ref'}
              >
                Apply pasted key
              </button>
              <button
                type="button"
                onClick={() => testRouterKey(router.id)}
                disabled={!router.hasPrivateKey || keyBusyById[router.id]}
              >
                Test SSH connection
              </button>
              <button
                type="button"
                onClick={() => autoConfigInterfaces(router)}
                disabled={!canAutoConfig(router) || autoConfigBusyById[router.id]}
              >
                {autoConfigBusyById[router.id] ? 'Auto-configuring…' : 'Autoconfig Interfaces'}
              </button>
              {undoAvailableByRouterId[router.id] && (
                <button
                  type="button"
                  onClick={() => undoAutoConfig(router.id)}
                  disabled={undoAutoConfigBusyById[router.id]}
                >
                  {undoAutoConfigBusyById[router.id] ? 'Undoing…' : 'Undo Autoconfig'}
                </button>
              )}
            </div>
            <div className="danger-zone">
              <span className="danger-zone-label">Danger zone</span>
              <div className="row-actions">
                <button
                  type="button"
                  className="danger"
                  onClick={() => api.deleteRouterPrivateKey(router.id).then(() => routers.reload())}
                  disabled={!router.hasPrivateKey || keyBusyById[router.id]}
                >
                  Delete SSH key
                </button>
                <button type="button" className="danger" onClick={() => removeRouter(router.id)}>
                  Delete router
                </button>
              </div>
            </div>
          </>
        )}

        <div className="form-grid edit-form-grid">
          <label>
            Router name
            <input
              value={editForm.routerName}
              onChange={(e) => updateEdit('routerName', e.target.value)}
              required
            />
          </label>
          <label>
            Vendor
            <select value={editForm.vendor} onChange={(e) => updateEdit('vendor', e.target.value)}>
              <option value="cisco-ios-xe">cisco-ios-xe</option>
              <option value="frr">frr</option>
            </select>
          </label>
          <label>
            Router model
            <input
              value={editForm.routerModel}
              onChange={(e) => updateEdit('routerModel', e.target.value)}
              placeholder="ASR-1001-X"
            />
          </label>
          <label>
            Management address
            <input
              value={editForm.managementAddress}
              onChange={(e) => updateEdit('managementAddress', e.target.value)}
              required
            />
          </label>
          <label>
            Username
            <input
              value={editForm.username}
              onChange={(e) => updateEdit('username', e.target.value)}
            />
          </label>
          <label>
            Wait between Scans (seconds)
            <input
              type="number"
              min={1}
              max={86400}
              value={editForm.pollIntervalSeconds}
              onChange={(e) => updateEdit('pollIntervalSeconds', Number(e.target.value) || 0)}
            />
          </label>
          <label className="form-span">
            Description
            <textarea
              rows={4}
              value={editForm.description}
              onChange={(e) => updateEdit('description', e.target.value)}
            />
          </label>
          <div className="form-span private-key-toggle-row">
            <span className="section-subtitle">Private key</span>
            <button type="button" onClick={togglePrivateKeyEditor}>
              {showPrivateKeyEditor ? 'Hide key' : 'Show key'}
            </button>
          </div>
          {showPrivateKeyEditor && (
            <label className="form-span">
              Paste or upload SSH key
              <textarea
                rows={7}
                value={editForm.privateKey ?? ''}
                onChange={(e) => updateEdit('privateKey', e.target.value)}
                placeholder="Paste the router private key here"
              />
              <input
                ref={keyUploadInput}
                type="file"
                accept=".pem,.key,text/plain"
                onChange={async (event) => {
                  try {
                    await loadKeyFromFile(event.target.files?.[0]);
                  } catch (err) {
                    setEditError((err as Error).message);
                  }
                }}
              />
              <span className="muted">
                {addingRouter
                  ? 'Paste or upload the SSH key. It will be saved with the new router.'
                  : 'Paste or upload the SSH key, then click Apply pasted key.'}
              </span>
            </label>
          )}
          <div className="form-span row-actions">
            <button
              type="button"
              className="primary"
              onClick={() => saveEdit(routerId)}
              disabled={editSaving}
            >
              {editSaving ? 'Saving…' : addingRouter ? 'Create router' : 'Save router changes'}
            </button>
            <button type="button" onClick={closeEdit}>Cancel</button>
          </div>
        </div>

        {!addingRouter && router && (
          <div
            className="router-interface-panel"
            ref={(element) => {
              interfacePanelRefs.current[router.id] = element;
            }}
          >
            <div className="router-interface-header">
              <strong>Interfaces</strong>
              <div className="row-actions">
                <button type="button" onClick={() => openNewInterface(router.id)}>
                  Add interface
                </button>
                {!canAutoConfig(router) && (
                  <span className="muted">Run Test SSH connection first to enable Autoconfig Interfaces.</span>
                )}
              </div>
            </div>
            {showNewInterfaceByRouterId[router.id] && (
              <div className="interface-edit-grid add-interface-grid">
                <label>
                  Name
                  <input
                    value={(newInterfaceByRouterId[router.id] ?? emptyInterfaceDraft()).interfaceName}
                    onChange={(event) => updateNewInterface(router.id, 'interfaceName', event.target.value)}
                  />
                </label>
                <label>
                  IP address
                  <input
                    value={(newInterfaceByRouterId[router.id] ?? emptyInterfaceDraft()).sourceAddress}
                    onChange={(event) => updateNewInterface(router.id, 'sourceAddress', event.target.value)}
                  />
                </label>
                <label>
                  Type
                  <select
                    value={(newInterfaceByRouterId[router.id] ?? emptyInterfaceDraft()).interfaceType}
                    onChange={(event) => updateNewInterface(router.id, 'interfaceType', event.target.value)}
                  >
                    <option value="peer">Peering</option>
                    <option value="transit">Transit</option>
                  </select>
                </label>
                <label>
                  Bandwidth (Mbps)
                  <input
                    type="number"
                    min={0}
                    value={(newInterfaceByRouterId[router.id] ?? emptyInterfaceDraft()).bandwidthMbps}
                    onChange={(event) => updateNewInterface(router.id, 'bandwidthMbps', Number(event.target.value))}
                  />
                </label>
                <label className="form-span">
                  Description
                  <input
                    value={(newInterfaceByRouterId[router.id] ?? emptyInterfaceDraft()).description}
                    onChange={(event) => updateNewInterface(router.id, 'description', event.target.value)}
                  />
                </label>
                <div className="row-actions form-span">
                  <button
                    type="button"
                    className="primary"
                    onClick={() => createInterface(router.id)}
                    disabled={interfaceBusyById[router.id * -1]}
                  >
                    Add interface
                  </button>
                  <button type="button" onClick={() => cancelNewInterface(router.id)}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
            {routerInterfaces.length === 0 ? (
              <p className="state-note inline-note">No interfaces discovered yet for this router.</p>
            ) : (
              <table className="data-table nested-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>IP address</th>
                    <th>Type</th>
                    <th>Description</th>
                    <th>Bandwidth</th>
                    <th>Enabled</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {routerInterfaces.map((iface) => {
                    const draft = interfaceEditById[iface.id];
                    const editing = !!draft;
                    return (
                      <Fragment key={iface.id}>
                        <tr
                          className="row-clickable"
                          onClick={() => beginInterfaceEdit(iface)}
                          ref={(element) => {
                            interfaceRowRefs.current[iface.id] = element;
                          }}
                        >
                          <td>{editing ? draft.interfaceName : iface.interfaceName}</td>
                          <td>{editing ? draft.sourceAddress : iface.sourceAddress}</td>
                          <td>{editing ? draft.interfaceType : iface.interfaceType === 'peer' ? 'Peering' : 'Transit'}</td>
                          <td>{editing ? draft.description : iface.description}</td>
                          <td>
                            {(editing ? draft.bandwidthMbps : iface.bandwidthMbps).toLocaleString()} Mbps
                          </td>
                          <td>
                            <div className="switch-field inline-switch-field">
                              <label className="switch">
                                <input
                                  type="checkbox"
                                  checked={iface.enabled}
                                  onChange={() => toggleInterfacePoll(router.id, iface.id)}
                                  onClick={(event) => event.stopPropagation()}
                                  disabled={interfaceBusyById[iface.id] || !router.enabled}
                                />
                                <span className="switch-slider" />
                              </label>
                              <span className="muted">{iface.enabled ? 'On' : 'Off'}</span>
                            </div>
                          </td>
                          <td className="row-actions">
                            {!editing && (
                              <>
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    beginInterfaceEdit(iface);
                                  }}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  className="danger"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    deleteInterface(router.id, iface.id, iface.interfaceName);
                                  }}
                                  disabled={interfaceBusyById[iface.id]}
                                >
                                  Delete
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                        {editing && (
                          <tr className="router-child-row">
                            <td colSpan={7}>
                              <div className="interface-edit-grid">
                                <label>
                                  Name
                                  <input
                                    value={draft.interfaceName}
                                    onChange={(event) =>
                                      updateInterfaceDraft(iface.id, 'interfaceName', event.target.value)
                                    }
                                  />
                                </label>
                                <label>
                                  IP address
                                  <input
                                    value={draft.sourceAddress}
                                    onChange={(event) =>
                                      updateInterfaceDraft(iface.id, 'sourceAddress', event.target.value)
                                    }
                                  />
                                </label>
                                <label>
                                  Type
                                  <select
                                    value={draft.interfaceType}
                                    onChange={(event) =>
                                      updateInterfaceDraft(iface.id, 'interfaceType', event.target.value)
                                    }
                                  >
                                    <option value="peer">Peering</option>
                                    <option value="transit">Transit</option>
                                  </select>
                                </label>
                                <label>
                                  Bandwidth (Mbps)
                                  <input
                                    type="number"
                                    min={0}
                                    value={draft.bandwidthMbps}
                                    onChange={(event) =>
                                      updateInterfaceDraft(
                                        iface.id,
                                        'bandwidthMbps',
                                        Number(event.target.value),
                                      )
                                    }
                                  />
                                </label>
                                <label className="form-span">
                                  Description
                                  <input
                                    value={draft.description}
                                    onChange={(event) =>
                                      updateInterfaceDraft(iface.id, 'description', event.target.value)
                                    }
                                  />
                                </label>
                                <div className="row-actions form-span">
                                  <button
                                    type="button"
                                    className="primary"
                                    onClick={() => saveInterfaceEdit(router.id, iface.id)}
                                    disabled={interfaceBusyById[iface.id]}
                                  >
                                    Save interface
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => cancelInterfaceEdit(iface.id)}
                                    disabled={interfaceBusyById[iface.id]}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Settings</h1>
          <p className="subtitle">Configure upstream routers and review discovered interfaces.</p>
        </div>
      </header>

      <nav className="settings-top-menu" aria-label="Settings sections">
        <button
          type="button"
          className={settingsSection === 'routers' ? 'settings-tab active' : 'settings-tab'}
          onClick={() => openSection('routers')}
        >
          Routers
        </button>
        <button
          type="button"
          className={settingsSection === 'usersRoles' ? 'settings-tab active' : 'settings-tab'}
          onClick={() => openSection('usersRoles')}
        >
          Users / Roles
        </button>
        <button
          type="button"
          className={settingsSection === 'systemSettings' ? 'settings-tab active' : 'settings-tab'}
          onClick={() => openSection('systemSettings')}
        >
          System Settings
        </button>
      </nav>

      {settingsSection === 'routers' ? (
        <>
      <nav className="breadcrumb settings-breadcrumb" aria-label="Settings breadcrumb">
        <button type="button" className="crumb" onClick={jumpToRouters}>
          Routers
        </button>
        {(addingRouter || selectedRouter) && <span className="crumb-sep">/</span>}
        {addingRouter && (
          <button type="button" className="crumb" disabled>
            Add Router
          </button>
        )}
        {!addingRouter && selectedRouter && (
          <button type="button" className="crumb" onClick={jumpToRouter}>
            {selectedRouter.routerName}
          </button>
        )}
        {!addingRouter && selectedRouter && <span className="crumb-sep">/</span>}
        {!addingRouter && selectedRouter && (
          <button type="button" className="crumb" onClick={jumpToInterfaces}>
            Interfaces
          </button>
        )}
        {!addingRouter && selectedInterface && <span className="crumb-sep">/</span>}
        {!addingRouter && selectedInterface && (
          <button type="button" className="crumb" onClick={jumpToInterface}>
            {selectedInterface.interfaceName}
          </button>
        )}
      </nav>

      <div className="section-header">
        <h2 className="section-title">Configured routers</h2>
        <button type="button" className="primary" onClick={openAddRouter}>
          Add router
        </button>
      </div>
      {interfaces.loading && <p className="state-note">Loading discovered interfaces…</p>}
      {interfaces.error && <p className="state-note error">Could not load interfaces: {interfaces.error}</p>}
      <AsyncBoundary loading={routers.loading} error={routers.error}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Vendor</th>
              <th>Model</th>
              <th>Address</th>
              <th>State</th>
            </tr>
          </thead>
          <tbody>
                  {routers.data?.map((router) => {
              const isEditing = editingRouterId === router.id;
              return (
                <tr
                  key={router.id}
                  className={isEditing ? 'row-clickable row-active' : 'row-clickable'}
                  onClick={() => (isEditing ? closeEdit() : openEdit(router))}
                >
                  <td>{router.routerName}</td>
                  <td>{router.vendor}</td>
                  <td>{router.routerModel || 'n/a'}</td>
                  <td>{router.managementAddress}</td>
                  <td>
                    <span className={`pill ${router.enabled ? 'optimal' : 'disabled'}`}>
                      {router.enabled ? 'enabled' : 'disabled'}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </AsyncBoundary>
        </>
      ) : settingsSection === 'usersRoles' ? (
        <div className="settings-placeholder">
          <h2 className="section-title">Users / Roles</h2>
          <p className="state-note">Placeholder content for users and role management.</p>
        </div>
      ) : (
        <div className="settings-placeholder">
          <h2 className="section-title">System Settings</h2>
          <p className="state-note">Placeholder content for system-wide settings.</p>
        </div>
      )}

      {/* Slide-out drawer */}
      {editForm && (
        <>
          <div className="drawer-backdrop" onClick={closeEdit} />
          <aside className="router-drawer">
            {addingRouter ? renderEditor() : renderEditor(routers.data?.find((r) => r.id === editingRouterId))}
          </aside>
        </>
      )}
    </section>
  );
}
