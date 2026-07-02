import { api } from '../api';
import { AsyncBoundary, optimizationColor } from '../components';
import { useAsync } from '../useAsync';

export function DashboardPage() {
  const { data, error, loading } = useAsync(() => api.summary());

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Dashboard</h1>
          <p className="subtitle">Current routing optimization across upstreams.</p>
        </div>
        {data && (
          <span className="timestamp">
            Updated {new Date(data.lastUpdated).toLocaleTimeString()}
          </span>
        )}
      </header>

      <AsyncBoundary loading={loading} error={error}>
        {data && (
          <>
            <div className="stat-grid">
              <div className="stat-card">
                <p className="stat-label">Optimized routes</p>
                <p className="stat-value" style={{ color: optimizationColor(data.optimizedPct) }}>
                  {data.optimizedPct}%
                </p>
              </div>
              <div className="stat-card">
                <p className="stat-label">Suboptimal routes</p>
                <p className="stat-value" style={{ color: '#d64545' }}>
                  {data.suboptimalPct}%
                </p>
              </div>
              <div className="stat-card">
                <p className="stat-label">Routes monitored</p>
                <p className="stat-value">{data.totalRoutes.toLocaleString()}</p>
              </div>
              <div className="stat-card">
                <p className="stat-label">Upstreams</p>
                <p className="stat-value">{data.upstreams.length}</p>
              </div>
            </div>

            <h2 className="section-title">Optimization by upstream</h2>
            <div className="upstream-list">
              {data.upstreams.map((upstream) => (
                <div className="upstream-row" key={upstream.provider}>
                  <div className="upstream-name">
                    <strong>{upstream.provider}</strong>
                    <span className={`pill ${upstream.status}`}>{upstream.status}</span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${upstream.optimizedPct}%`,
                        background: optimizationColor(upstream.optimizedPct),
                      }}
                    />
                  </div>
                  <div className="upstream-metrics">
                    <span>{upstream.optimizedPct}% optimized</span>
                    <span>{upstream.avgRttMs} ms avg RTT</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </AsyncBoundary>
    </section>
  );
}
