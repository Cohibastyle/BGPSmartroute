import { useState } from 'react';

import { api } from './api';
import { useAsync } from './useAsync';
import { DashboardPage } from './pages/DashboardPage';
import { SettingsPage } from './pages/SettingsPage';
import { StatusPage } from './pages/StatusPage';
import { SunburstPage } from './pages/SunburstPage';
import { LookingGlassPage } from './pages/LookingGlassPage';
import { BackupsPage } from './pages/BackupsPage';

const tabs = [
  { id: 'dashboard', label: 'Dashboard', render: () => <DashboardPage /> },
  { id: 'sunburst', label: 'Sunburst', render: () => <SunburstPage /> },
  { id: 'settings', label: 'Settings', render: () => <SettingsPage /> },
  { id: 'status', label: 'Status', render: () => <StatusPage /> },
  { id: 'looking-glass', label: 'Looking Glass', render: () => <LookingGlassPage /> },
  { id: 'backups', label: 'Backups', render: () => <BackupsPage /> },
] as const;

type TabId = (typeof tabs)[number]['id'];

export default function App() {
  const [active, setActive] = useState<TabId>('dashboard');
  const meta = useAsync(() => api.meta());
  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">BGP</span>
          <span className="brand-name">SmartRoute</span>
        </div>
        <nav>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={tab.id === active ? 'nav-item active' : 'nav-item'}
              onClick={() => setActive(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          {meta.data ? (
            <>
              <span className={`status-dot ${meta.error ? 'down' : 'up'}`} />
              API {meta.data.environment} · phase {meta.data.phase}
            </>
          ) : meta.error ? (
            <>
              <span className="status-dot down" /> API offline
            </>
          ) : (
            'Connecting…'
          )}
        </div>
      </aside>
      <main className="content">{current.render()}</main>
    </div>
  );
}