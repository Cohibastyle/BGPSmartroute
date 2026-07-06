const BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:8080';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    try {
      const body = await response.json();
      if (body?.error) {
        message = body.error;
      }
    } catch {
      // response had no JSON body
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export interface Meta {
  service: string;
  environment: string;
  startedAt: string;
  supportedRouters: string[];
  phase: number;
}

export interface UpstreamStat {
  provider: string;
  optimizedPct: number;
  avgRttMs: number;
  status: string;
  routesMonitored: number;
}

export interface DashboardSummary {
  optimizedPct: number;
  suboptimalPct: number;
  totalRoutes: number;
  lastUpdated: string;
  upstreams: UpstreamStat[];
}

export interface Router {
  id: number;
  routerName: string;
  providerName: string;
  vendor: string;
  routerModel: string;
  managementAddress: string;
  username: string;
  authMethod: string;
  hasPrivateKey: boolean;
  keyTestStatus: string;
  keyLastTestedAt?: string;
  description: string;
  capacityMbps: number;
  enabled: boolean;
  parallelPingStreams: number;
  timeBetweenPingsMs: number;
  pingTimeoutMs: number;
  pollIntervalSeconds: number;
  backupIntervalMinutes: number;
  retentionCount: number;
  pollingStages: {
    name: string;
    state: string;
    startedAt?: string;
    completedAt?: string;
    updatedAt: string;
  }[];
  createdAt: string;
  updatedAt: string;
}

export interface RouterInput {
  routerName: string;
  providerName: string;
  vendor: string;
  routerModel: string;
  managementAddress: string;
  username: string;
  authMethod: string;
  privateKey?: string;
  description: string;
  capacityMbps: number;
  enabled: boolean;
  parallelPingStreams: number;
  timeBetweenPingsMs: number;
  pingTimeoutMs: number;
  pollIntervalSeconds: number;
  backupIntervalMinutes: number;
  retentionCount: number;
  pollingStages?: {
    name: string;
    state: string;
    startedAt?: string;
    completedAt?: string;
    updatedAt?: string;
  }[];
}

export interface Interface {
  id: number;
  routerId: number;
  interfaceName: string;
  sourceAddress: string;
  sourceNetwork: string;
  providerName: string;
  interfaceType: string;
  bandwidthMbps: number;
  description: string;
  enabled: boolean;
}

export interface InterfaceInput {
  interfaceName: string;
  sourceAddress: string;
  sourceNetwork?: string;
  interfaceType: string;
  bandwidthMbps: number;
  description: string;
  enabled: boolean;
}

export interface Job {
  id: number;
  routerName: string;
  provider: string;
  state: string;
  totalBlocks: number;
  completedBlocks: number;
  workerCount: number;
  scheduledAt: string;
  etaSeconds: number;
}

export interface DiagnosticRun {
  id: number;
  routerName: string;
  sourceInterface: string;
  diagnosticType: string;
  target: string;
  output: string;
  status: string;
  executedAt: string;
}

export interface ConfigSnapshot {
  id: number;
  routerName: string;
  sizeBytes: number;
  sha256: string;
  changed: boolean;
  capturedAt: string;
}

export interface DatabaseBackup {
  id: number;
  status: string;
  sizeBytes: number;
  format: string;
  createdAt: string;
}

export interface SunburstNode {
  name: string;
  prefix: string;
  optimizationPct: number;
  avgLatencyMs: number;
  routeCount: number;
  children?: SunburstNode[];
}

interface ListResponse<T> {
  items: T[];
}

export const api = {
  meta: () => request<Meta>('/api/v1/meta'),
  summary: () => request<DashboardSummary>('/api/v1/dashboard/summary'),
  sunburst: () => request<SunburstNode>('/api/v1/sunburst'),
  routers: () => request<ListResponse<Router>>('/api/v1/routers').then((r) => r.items),
  createRouter: (input: RouterInput) =>
    request<Router>('/api/v1/routers', { method: 'POST', body: JSON.stringify(input) }),
  updateRouter: (id: number, input: RouterInput) =>
    request<Router>(`/api/v1/routers/${id}`, { method: 'PUT', body: JSON.stringify(input) }),
  deleteRouter: (id: number) => request<void>(`/api/v1/routers/${id}`, { method: 'DELETE' }),
  setRouterEnabled: (id: number, enabled: boolean) =>
    request<Router>(`/api/v1/routers/${id}/enable`, {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    }),
  setRouterPrivateKey: (id: number, privateKey: string) =>
    request<Router>(`/api/v1/routers/${id}/private-key`, {
      method: 'POST',
      body: JSON.stringify({ privateKey }),
    }),
  deleteRouterPrivateKey: (id: number) =>
    request<Router>(`/api/v1/routers/${id}/private-key`, { method: 'DELETE' }),
  testRouterPrivateKey: (id: number) =>
    request<Router>(`/api/v1/routers/${id}/private-key/test`, { method: 'POST' }),
  interfaces: () =>
    request<ListResponse<Interface>>('/api/v1/interfaces').then((r) => r.items),
  createRouterInterface: (routerId: number, input: InterfaceInput) =>
    request<Interface>(`/api/v1/routers/${routerId}/interfaces`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateInterface: (id: number, input: InterfaceInput) =>
    request<Interface>(`/api/v1/interfaces/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  deleteInterface: (id: number) => request<void>(`/api/v1/interfaces/${id}`, { method: 'DELETE' }),
  autoConfigRouterInterfaces: (routerId: number) =>
    request<ListResponse<Interface>>(`/api/v1/routers/${routerId}/interfaces/autoconfig`, {
      method: 'POST',
    }).then((r) => r.items),
  undoAutoConfigRouterInterfaces: (routerId: number) =>
    request<ListResponse<Interface>>(`/api/v1/routers/${routerId}/interfaces/autoconfig/undo`, {
      method: 'POST',
    }).then((r) => r.items),
  jobs: () => request<ListResponse<Job>>('/api/v1/jobs').then((r) => r.items),
  diagnostics: () =>
    request<ListResponse<DiagnosticRun>>('/api/v1/diagnostics').then((r) => r.items),
  runDiagnostic: (input: {
    routerName: string;
    sourceInterface: string;
    diagnosticType: string;
    target: string;
  }) =>
    request<DiagnosticRun>('/api/v1/diagnostics', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  configSnapshots: () =>
    request<ListResponse<ConfigSnapshot>>('/api/v1/config-snapshots').then((r) => r.items),
  backups: () =>
    request<ListResponse<DatabaseBackup>>('/api/v1/backups').then((r) => r.items),
  createBackup: () => request<DatabaseBackup>('/api/v1/backups', { method: 'POST' }),
};
