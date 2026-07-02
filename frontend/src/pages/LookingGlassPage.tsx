import { useState } from 'react';

import { api } from '../api';
import { AsyncBoundary } from '../components';
import { useAsync } from '../useAsync';

export function LookingGlassPage() {
  const routers = useAsync(() => api.routers());
  const history = useAsync(() => api.diagnostics());
  const [routerName, setRouterName] = useState('');
  const [sourceInterface, setSourceInterface] = useState('');
  const [diagnosticType, setDiagnosticType] = useState('ping');
  const [target, setTarget] = useState('');
  const [output, setOutput] = useState<string>();
  const [running, setRunning] = useState(false);
  const [formError, setFormError] = useState<string>();

  async function run(event: React.FormEvent) {
    event.preventDefault();
    setFormError(undefined);
    setRunning(true);
    try {
      const result = await api.runDiagnostic({
        routerName: routerName || routers.data?.[0]?.routerName || '',
        sourceInterface,
        diagnosticType,
        target,
      });
      setOutput(result.output);
      history.reload();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setRunning(false);
    }
  }

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Looking Glass</h1>
          <p className="subtitle">Run ping, traceroute, and BGP lookups from an upstream.</p>
        </div>
      </header>

      <form className="form-grid" onSubmit={run}>
        <label>
          Router
          <select value={routerName} onChange={(e) => setRouterName(e.target.value)}>
            {routers.data?.map((router) => (
              <option key={router.id} value={router.routerName}>
                {router.routerName}
              </option>
            ))}
          </select>
        </label>
        <label>
          Source interface
          <input
            value={sourceInterface}
            onChange={(e) => setSourceInterface(e.target.value)}
            placeholder="GigabitEthernet0/0"
          />
        </label>
        <label>
          Type
          <select value={diagnosticType} onChange={(e) => setDiagnosticType(e.target.value)}>
            <option value="ping">ping</option>
            <option value="traceroute">traceroute</option>
            <option value="bgp_lookup">bgp_lookup</option>
          </select>
        </label>
        <label>
          Target
          <input
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="8.8.8.8"
            required
          />
        </label>
        {formError && <p className="state-note error form-span">{formError}</p>}
        <div className="form-span">
          <button type="submit" className="primary" disabled={running}>
            {running ? 'Running…' : 'Run diagnostic'}
          </button>
        </div>
      </form>

      {output && <pre className="terminal">{output}</pre>}

      <h2 className="section-title">Recent diagnostics</h2>
      <AsyncBoundary loading={history.loading} error={history.error}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Type</th>
              <th>Router</th>
              <th>Target</th>
              <th>Status</th>
              <th>When</th>
            </tr>
          </thead>
          <tbody>
            {history.data?.map((run) => (
              <tr key={run.id}>
                <td>{run.diagnosticType}</td>
                <td>{run.routerName}</td>
                <td>{run.target}</td>
                <td>
                  <span className="pill optimal">{run.status}</span>
                </td>
                <td>{new Date(run.executedAt).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </AsyncBoundary>
    </section>
  );
}
