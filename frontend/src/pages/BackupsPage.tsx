import { api } from '../api';
import { AsyncBoundary } from '../components';
import { useAsync } from '../useAsync';

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${bytes} B`;
}

export function BackupsPage() {
  const snapshots = useAsync(() => api.configSnapshots());
  const backups = useAsync(() => api.backups());

  async function createBackup() {
    await api.createBackup();
    backups.reload();
  }

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Backups</h1>
          <p className="subtitle">Router configuration snapshots and database backups.</p>
        </div>
      </header>

      <h2 className="section-title">Configuration snapshots</h2>
      <AsyncBoundary loading={snapshots.loading} error={snapshots.error}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Router</th>
              <th>Size</th>
              <th>Checksum</th>
              <th>Changed</th>
              <th>Captured</th>
            </tr>
          </thead>
          <tbody>
            {snapshots.data?.map((snap) => (
              <tr key={snap.id}>
                <td>{snap.routerName}</td>
                <td>{formatBytes(snap.sizeBytes)}</td>
                <td className="mono">{snap.sha256}</td>
                <td>
                  <span className={`pill ${snap.changed ? 'suboptimal' : 'optimal'}`}>
                    {snap.changed ? 'changed' : 'unchanged'}
                  </span>
                </td>
                <td>{new Date(snap.capturedAt).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </AsyncBoundary>

      <div className="section-header">
        <h2 className="section-title">Database backups</h2>
        <button type="button" className="primary" onClick={createBackup}>
          Create backup
        </button>
      </div>
      <AsyncBoundary loading={backups.loading} error={backups.error}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Status</th>
              <th>Size</th>
              <th>Format</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {backups.data?.map((backup) => (
              <tr key={backup.id}>
                <td>
                  <span className="pill optimal">{backup.status}</span>
                </td>
                <td>{formatBytes(backup.sizeBytes)}</td>
                <td>{backup.format}</td>
                <td>{new Date(backup.createdAt).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </AsyncBoundary>
    </section>
  );
}
