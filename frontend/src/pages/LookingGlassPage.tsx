import { useState } from 'react';
import { Terminal } from 'lucide-react';

import { api } from '../api';
import { AsyncBoundary } from '../components';
import { useAsync } from '../useAsync';

const diagnosticTypeLabels: Record<string, string> = {
  ping: 'Ping',
  traceroute: 'Traceroute',
  bgp_lookup: 'BGP Lookup',
};

function relativeTime(value: string): string {
  const ms = Date.now() - new Date(value).getTime();
  const sec = Math.max(Math.floor(ms / 1000), 0);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function LookingGlassPage() {
  const routers = useAsync(() => api.routers());
  const interfaces = useAsync(() => api.interfaces());
  const history = useAsync(() => api.diagnostics());
  const [routerName, setRouterName] = useState('');
  const [sourceInterface, setSourceInterface] = useState('');
  const [diagnosticType, setDiagnosticType] = useState('ping');
  const [target, setTarget] = useState('');
  const [output, setOutput] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [formError, setFormError] = useState<string>();

  const effectiveRouter = routerName || routers.data?.[0]?.routerName || '';
  const selectedRouterId = routers.data?.find((r) => r.routerName === effectiveRouter)?.id;
  const routerInterfaces = interfaces.data?.filter((i) => i.routerId === selectedRouterId) ?? [];

  async function run(event: React.FormEvent) {
    event.preventDefault();
    setFormError(undefined);
    setOutput(null);
    setRunning(true);
    try {
      const result = await api.runDiagnostic({
        routerName: effectiveRouter,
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
          <select
            value={routerName}
            onChange={(e) => {
              setRouterName(e.target.value);
              setSourceInterface('');
            }}
          >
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
            placeholder={routerInterfaces[0]?.interfaceName ?? 'GigabitEthernet0/0'}
            list="lg-interface-options"
          />
          {routerInterfaces.length > 0 && (
            <datalist id="lg-interface-options">
              {routerInterfaces.map((i) => (
                <option key={i.id} value={i.interfaceName} />
              ))}
            </datalist>
          )}
        </label>
        <label>
          Type
          <select value={diagnosticType} onChange={(e) => setDiagnosticType(e.target.value)}>
            {Object.entries(diagnosticTypeLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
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

      <div className="lg-result-section">
        <div className="lg-result-header">
          <h2 className="section-title" style={{ margin: 0 }}>Result</h2>
          {running && <span className="lg-running-badge">Running…</span>}
        </div>
        {running ? (
          <div className="lg-result-empty">
            <Terminal size={20} className="lg-result-icon" />
            <span>Waiting for response…</span>
          </div>
        ) : output !== null ? (
          <pre className="terminal">{output || '(no output)'}</pre>
        ) : (
          <div className="lg-result-empty">
            <Terminal size={20} className="lg-result-icon" />
            <span>Run a diagnostic above to see output here.</span>
          </div>
        )}
      </div>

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
                <td>{diagnosticTypeLabels[run.diagnosticType] ?? run.diagnosticType}</td>
                <td>{run.routerName}</td>
                <td>{run.target}</td>
                <td>
                  <span className="pill optimal">{run.status}</span>
                </td>
                <td title={new Date(run.executedAt).toLocaleString()}>
                  {relativeTime(run.executedAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </AsyncBoundary>
    </section>
  );
}
