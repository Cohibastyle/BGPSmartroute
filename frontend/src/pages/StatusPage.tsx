import { api } from '../api';
import { AsyncBoundary } from '../components';
import { useAsync } from '../useAsync';

function formatEta(seconds: number): string {
  if (seconds <= 0) {
    return '—';
  }
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}m ${rest}s`;
}

export function StatusPage() {
  const { data, error, loading, reload } = useAsync(() => api.jobs());

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Status</h1>
          <p className="subtitle">Live progress for measurement jobs.</p>
        </div>
        <button type="button" onClick={reload}>
          Refresh
        </button>
      </header>

      <AsyncBoundary loading={loading} error={error}>
        <div className="job-list">
          {data?.map((job) => {
            const pct =
              job.totalBlocks === 0
                ? 0
                : Math.round((job.completedBlocks / job.totalBlocks) * 100);
            return (
              <div className="job-card" key={job.id}>
                <div className="job-head">
                  <div>
                    <strong>{job.routerName}</strong>
                    <span className="muted"> · {job.provider}</span>
                  </div>
                  <span className={`pill ${job.state}`}>{job.state}</span>
                </div>
                <div className="bar-track">
                  <div className="bar-fill blue" style={{ width: `${pct}%` }} />
                </div>
                <div className="job-metrics">
                  <span>
                    {job.completedBlocks.toLocaleString()} / {job.totalBlocks.toLocaleString()} blocks
                  </span>
                  <span>{pct}%</span>
                  <span>{job.workerCount} workers</span>
                  <span>ETA {formatEta(job.etaSeconds)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </AsyncBoundary>
    </section>
  );
}
