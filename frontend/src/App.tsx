import { useState } from 'react';
import {
  LayoutDashboard,
  PieChart,
  SlidersHorizontal,
  Activity,
  ScanSearch,
  Database,
  type LucideIcon,
} from 'lucide-react';

import { api } from './api';
import { useAsync } from './useAsync';
import { DashboardPage } from './pages/DashboardPage';
import { SettingsPage } from './pages/SettingsPage';
import { StatusPage } from './pages/StatusPage';
import { SunburstPage } from './pages/SunburstPage';
import { LookingGlassPage } from './pages/LookingGlassPage';
import { BackupsPage } from './pages/BackupsPage';

type TabId = 'dashboard' | 'status' | 'sunburst' | 'looking-glass' | 'settings' | 'backups';

interface NavGroup {
  label: string;
  items: Array<{ id: TabId; label: string; icon: LucideIcon }>;
}

const navGroups: NavGroup[] = [
  {
    label: 'Monitoring',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'status', label: 'Status', icon: Activity },
    ],
  },
  {
    label: 'Analysis',
    items: [
      { id: 'sunburst', label: 'Route Sunburst', icon: PieChart },
      { id: 'looking-glass', label: 'Looking Glass', icon: ScanSearch },
    ],
  },
  {
    label: 'Configuration',
    items: [
      { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
      { id: 'backups', label: 'Backups', icon: Database },
    ],
  },
];

const tabRenderers: Record<TabId, () => JSX.Element> = {
  dashboard: () => <DashboardPage />,
  status: () => <StatusPage />,
  sunburst: () => <SunburstPage />,
  'looking-glass': () => <LookingGlassPage />,
  settings: () => <SettingsPage />,
  backups: () => <BackupsPage />,
};

export default function App() {
  const [active, setActive] = useState<TabId>('dashboard');
  const meta = useAsync(() => api.meta());

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">BGP</span>
          <span className="brand-name">SmartRoute</span>
        </div>
        <nav>
          {navGroups.map((group, gi) => (
            <div key={group.label} className={gi > 0 ? 'nav-group' : 'nav-group nav-group-first'}>
              <span className="nav-group-label">{group.label}</span>
              {group.items.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  className={id === active ? 'nav-item active' : 'nav-item'}
                  onClick={() => setActive(id)}
                >
                  <Icon size={16} className="nav-icon" />
                  {label}
                </button>
              ))}
            </div>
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
      <main className="content">{tabRenderers[active]()}</main>
    </div>
  );
}