import { TrendingUp, AlertTriangle, Route, Wifi } from 'lucide-react';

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
                <div className="stat-card-header">
                  <TrendingUp size={17} className="stat-icon" style={{ color: optimizationColor(data.optimizedPct) }} />
                  <p className="stat-label">Optimized routes</p>
                </div>
                <p className="stat-value" style={{ color: optimizationColor(data.optimizedPct) }}>
                  {data.optimizedPct}%
                </p>
              </div>
              <div className="stat-card">
                <div className="stat-card-header">
                  <AlertTriangle size={17} className="stat-icon" style={{ color: '#d64545' }} />
                  <p className="stat-label">Suboptimal routes</p>
                </div>
                <p className="stat-value" style={{ color: '#d64545' }}>
                  {data.suboptimalPct}%
                </p>
              </div>
              <div className="stat-card">
                <div className="stat-card-header">
                  <Route size={17} className="stat-icon" style={{ color: '#1d5f96' }} />
                  <p className="stat-label">Routes monitored</p>
                </div>
                <p className="stat-value">{data.totalRoutes.toLocaleString()}</p>
              </div>
              <div className="stat-card">
                <div className="stat-card-header">
                  <Wifi size={17} className="stat-icon" style={{ color: '#1d5f96' }} />
                  <p className="stat-label">Upstreams</p>
                </div>
                <p className="stat-value">{data.upstreams.length}</p>
              </div>
            </div>

            <h2 className="section-title">Optimization by upstream</h2>
            <div className="upstream-list">
              {data.upstreams.map((upstream) => (
                <div className="upstream-row" key={upstream.provider}>
                  <div className="upstream-name">
                    <strong>{upstream.provider}</strong>
                    <span className={`pill ${upstream.status}`}>
                      {upstream.status.charAt(0).toUpperCase() + upstream.status.slice(1)}
                    </span>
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
                    <span>{upstream.routesMonitored.toLocaleString()} routes</span>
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
