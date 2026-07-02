import { useState } from 'react';

import { api, type RouterInput } from '../api';
import { AsyncBoundary } from '../components';
import { useAsync } from '../useAsync';

const emptyRouter: RouterInput = {
  routerName: '',
  providerName: '',
  vendor: 'cisco-ios-xe',
  managementAddress: '',
  username: '',
  authMethod: 'private_key_ref',
  description: '',
  capacityMbps: 1000,
  enabled: true,
  parallelPingStreams: 250,
  timeBetweenPingsMs: 0,
  pingTimeoutMs: 1000,
  backupIntervalMinutes: 60,
  retentionCount: 30,
};

export function SettingsPage() {
  const routers = useAsync(() => api.routers());
  const interfaces = useAsync(() => api.interfaces());
  const [form, setForm] = useState<RouterInput>(emptyRouter);
  const [formError, setFormError] = useState<string>();
  const [saving, setSaving] = useState(false);

  function update<K extends keyof RouterInput>(key: K, value: RouterInput[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(undefined);
    setSaving(true);
    try {
      await api.createRouter(form);
      setForm(emptyRouter);
      routers.reload();
      interfaces.reload();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function toggle(id: number, enabled: boolean) {
    await api.setRouterEnabled(id, enabled);
    routers.reload();
  }

  async function remove(id: number) {
    await api.deleteRouter(id);
    routers.reload();
    interfaces.reload();
  }

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Settings</h1>
          <p className="subtitle">Configure upstream routers and review discovered interfaces.</p>
        </div>
      </header>

      <h2 className="section-title">Configured routers</h2>
      <AsyncBoundary loading={routers.loading} error={routers.error}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Provider</th>
              <th>Vendor</th>
              <th>Address</th>
              <th>Streams</th>
              <th>State</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {routers.data?.map((router) => (
              <tr key={router.id}>
                <td>{router.routerName}</td>
                <td>{router.providerName}</td>
                <td>{router.vendor}</td>
                <td>{router.managementAddress}</td>
                <td>{router.parallelPingStreams}</td>
                <td>
                  <span className={`pill ${router.enabled ? 'optimal' : 'disabled'}`}>
                    {router.enabled ? 'enabled' : 'disabled'}
                  </span>
                </td>
                <td className="row-actions">
                  <button type="button" onClick={() => toggle(router.id, !router.enabled)}>
                    {router.enabled ? 'Disable' : 'Enable'}
                  </button>
                  <button type="button" className="danger" onClick={() => remove(router.id)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </AsyncBoundary>

      <h2 className="section-title">Add router</h2>
      <form className="form-grid" onSubmit={submit}>
        <label>
          Router name
          <input
            value={form.routerName}
            onChange={(e) => update('routerName', e.target.value)}
            required
          />
        </label>
        <label>
          Provider name
          <input
            value={form.providerName}
            onChange={(e) => update('providerName', e.target.value)}
            required
          />
        </label>
        <label>
          Vendor
          <select value={form.vendor} onChange={(e) => update('vendor', e.target.value)}>
            <option value="cisco-ios-xe">cisco-ios-xe</option>
            <option value="frr">frr</option>
          </select>
        </label>
        <label>
          Management address
          <input
            value={form.managementAddress}
            onChange={(e) => update('managementAddress', e.target.value)}
            required
          />
        </label>
        <label>
          Username
          <input value={form.username} onChange={(e) => update('username', e.target.value)} />
        </label>
        <label>
          Auth method
          <select value={form.authMethod} onChange={(e) => update('authMethod', e.target.value)}>
            <option value="private_key_ref">private_key_ref</option>
            <option value="password_ref">password_ref</option>
          </select>
        </label>
        <label>
          Parallel ping streams
          <input
            type="number"
            min={1}
            max={5000}
            value={form.parallelPingStreams}
            onChange={(e) => update('parallelPingStreams', Number(e.target.value))}
          />
        </label>
        <label>
          Ping timeout (ms)
          <input
            type="number"
            min={100}
            max={10000}
            value={form.pingTimeoutMs}
            onChange={(e) => update('pingTimeoutMs', Number(e.target.value))}
          />
        </label>
        {formError && <p className="state-note error form-span">{formError}</p>}
        <div className="form-span">
          <button type="submit" className="primary" disabled={saving}>
            {saving ? 'Saving…' : 'Add router'}
          </button>
        </div>
      </form>

      <h2 className="section-title">Discovered upstream interfaces</h2>
      <AsyncBoundary loading={interfaces.loading} error={interfaces.error}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Interface</th>
              <th>Source network</th>
              <th>Provider</th>
              <th>Type</th>
              <th>Bandwidth</th>
            </tr>
          </thead>
          <tbody>
            {interfaces.data?.map((iface) => (
              <tr key={iface.id}>
                <td>{iface.interfaceName}</td>
                <td>{iface.sourceNetwork}</td>
                <td>{iface.providerName}</td>
                <td>{iface.interfaceType}</td>
                <td>{iface.bandwidthMbps.toLocaleString()} Mbps</td>
              </tr>
            ))}
          </tbody>
        </table>
      </AsyncBoundary>
    </section>
  );
}
