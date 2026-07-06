import { useEffect, useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';

import { api, type Job, type Router } from '../api';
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

function formatDateTime(value?: string): string {
  if (!value) {
    return '—';
  }
  return new Date(value).toLocaleString();
}

function formatRelativeTime(value?: string): string {
  if (!value) {
    return '—';
  }
  const ms = Date.now() - new Date(value).getTime();
  const sec = Math.max(Math.floor(ms / 1000), 0);
  if (sec < 60) {
    return `${sec}s ago`;
  }
  const min = Math.floor(sec / 60);
  if (min < 60) {
    return `${min}m ago`;
  }
  const hrs = Math.floor(min / 60);
  if (hrs < 24) {
    return `${hrs}h ago`;
  }
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function latestPollCompletionAt(router: Router): number {
  const completedTimestamps = (router.pollingStages ?? [])
    .map((stage) => stage.completedAt)
    .filter((value): value is string => Boolean(value))
    .map((value) => new Date(value).getTime())
    .filter((value) => Number.isFinite(value));

  if (completedTimestamps.length > 0) {
    return Math.max(...completedTimestamps);
  }

  return new Date(router.updatedAt).getTime();
}

function nextPollCountdownSeconds(router: Router, nowMs: number): number {
  if (!router.enabled) {
    return 0;
  }

  const completionMs = latestPollCompletionAt(router);
  const waitMs = Math.max(router.pollIntervalSeconds, 1) * 1000;
  return Math.max(Math.ceil((completionMs + waitMs - nowMs) / 1000), 0);
}

function formatCountdown(seconds: number, enabled: boolean): string {
  if (!enabled) {
    return 'Disabled';
  }
  if (seconds <= 0) {
    return 'Now';
  }

  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) {
    return `${secs}s`;
  }
  return `${mins}m ${secs}s`;
}

function routerHealth(stages: { state: string }[]): 'good' | 'warn' | 'error' {
  if (stages.some((stage) => stage.state === 'failed')) {
    return 'error';
  }
  if (stages.every((stage) => stage.state === 'completed') && stages.length > 0) {
    return 'good';
  }
  return 'warn';
}

const healthLabel: Record<'good' | 'warn' | 'error', string> = {
  good: 'Healthy',
  warn: 'Warning',
  error: 'Error',
};

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function currentStageName(stages: { name: string; state: string }[]): string {
  const active = stages.find((stage) => stage.state !== 'completed');
  if (active) {
    return active.name;
  }
  return stages[stages.length - 1]?.name ?? '—';
}

export function StatusPage() {
  const jobs = useAsync(() => api.jobs());
  const routers = useAsync(() => api.routers());
  const [selectedRouterId, setSelectedRouterId] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      jobs.reload();
      routers.reload();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [jobs, routers]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const jobsByRouter = useMemo(() => {
    const map = new Map<string, Job>();
    for (const job of jobs.data ?? []) {
      const existing = map.get(job.routerName);
      if (!existing) {
        map.set(job.routerName, job);
        continue;
      }
      if (new Date(job.scheduledAt).getTime() > new Date(existing.scheduledAt).getTime()) {
        map.set(job.routerName, job);
      }
    }
    return map;
  }, [jobs.data]);

  const selectedRouter =
    routers.data?.find((router) => router.id === selectedRouterId) ?? null;

  if (selectedRouter) {
    const stages = selectedRouter.pollingStages ?? [];
    const health = routerHealth(stages);
    const job = jobsByRouter.get(selectedRouter.routerName);
    const failedStages = stages.filter((stage) => stage.state === 'failed').length;
    const nextPollInSeconds = nextPollCountdownSeconds(selectedRouter, nowMs);
    const pct =
      !job || job.totalBlocks === 0
        ? 0
        : Math.round((job.completedBlocks / job.totalBlocks) * 100);

    return (
      <section>
        <header className="page-header">
          <div>
            <h1>Router Status Detail</h1>
            <p className="subtitle">Expanded status and timestamps for one router.</p>
          </div>
          <div className="status-actions">
            <button type="button" onClick={() => setSelectedRouterId(null)}>
              Back to router list
            </button>
            <button
              type="button"
              onClick={() => {
                jobs.reload();
                routers.reload();
              }}
            >
              Refresh
            </button>
          </div>
        </header>

        <div className="router-detail-hero">
          <div className="job-head">
            <div>
              <strong>{selectedRouter.routerName}</strong>
              <span className="muted"> · {selectedRouter.providerName}</span>
            </div>
            <div className="router-summary-badges">
              <span className={`pill status-${health}`}>{healthLabel[health]}</span>
              <span className={`pill ${selectedRouter.enabled ? 'optimal' : 'disabled'}`}>
                {selectedRouter.enabled ? 'Enabled' : 'Disabled'}
              </span>
            </div>
          </div>
          <div className="job-metrics">
            <span>Current stage: {currentStageName(stages)}</span>
            <span>Failed stages: {failedStages}</span>
            <span>
              Wait between Scans: {formatCountdown(nextPollInSeconds, selectedRouter.enabled)}
            </span>
            <span>Last updated: {formatRelativeTime(selectedRouter.updatedAt)}</span>
          </div>
          {job ? (
            <>
              <div className="bar-track">
                <div className="bar-fill blue" style={{ width: `${pct}%` }} />
              </div>
              <div className="job-metrics">
                <span>
                  Job: {job.completedBlocks.toLocaleString()} / {job.totalBlocks.toLocaleString()} blocks
                </span>
                <span>{pct}%</span>
                <span>{job.workerCount} workers</span>
                <span>ETA {formatEta(job.etaSeconds)}</span>
              </div>
            </>
          ) : (
            <p className="state-note">No measurement job found for this router.</p>
          )}
        </div>

        <details className="detail-section">
          <summary>Router metadata and timestamps</summary>
          <div className="detail-grid">
            <div>
              <span className="muted">Router updated</span>
              <div>{formatDateTime(selectedRouter.updatedAt)}</div>
            </div>
            <div>
              <span className="muted">Router created</span>
              <div>{formatDateTime(selectedRouter.createdAt)}</div>
            </div>
            <div>
              <span className="muted">Last key test</span>
              <div>{formatDateTime(selectedRouter.keyLastTestedAt)}</div>
            </div>
            <div>
              <span className="muted">Last job scheduled</span>
              <div>{formatDateTime(job?.scheduledAt)}</div>
            </div>
            <div>
              <span className="muted">Router updated (relative)</span>
              <div>{formatRelativeTime(selectedRouter.updatedAt)}</div>
            </div>
            <div>
              <span className="muted">Job scheduled (relative)</span>
              <div>{formatRelativeTime(job?.scheduledAt)}</div>
            </div>
          </div>
        </details>

        <details className="detail-section">
          <summary>Polling stages</summary>
          <div className="polling-stages">
            {stages.map((stage) => (
              <div className={`polling-stage ${stage.state}`} key={`${selectedRouter.id}-${stage.name}`}>
                <div>
                  <div className="polling-stage-name">{stage.name}</div>
                  <div className="stage-timestamps">
                    <span>Started: {formatDateTime(stage.startedAt)}</span>
                    <span>Completed: {formatDateTime(stage.completedAt)}</span>
                    <span>Updated: {formatDateTime(stage.updatedAt)}</span>
                    <span>Updated: {formatRelativeTime(stage.updatedAt)}</span>
                  </div>
                </div>
                <span className={`pill ${stage.state}`}>{stage.state}</span>
              </div>
            ))}
          </div>
        </details>
      </section>
    );
  }

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Status</h1>
          <p className="subtitle">
            Router status boxes with health summary. Click a router for detailed timestamps.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            jobs.reload();
            routers.reload();
          }}
        >
          Refresh
        </button>
      </header>

      <h2 className="section-title">Routers</h2>
      <AsyncBoundary loading={routers.loading} error={routers.error}>
        <div className="router-summary-grid">
          {routers.data?.map((router) => {
            const stages = router.pollingStages ?? [];
            const health = routerHealth(stages);
            const failedStages = stages.filter((stage) => stage.state === 'failed').length;
            const nextPollInSeconds = nextPollCountdownSeconds(router, nowMs);
            const job = jobsByRouter.get(router.routerName);
            const pct =
              !job || job.totalBlocks === 0
                ? 0
                : Math.round((job.completedBlocks / job.totalBlocks) * 100);

            return (
              <button
                type="button"
                className={`router-summary-card health-${health}`}
                key={router.id}
                onClick={() => setSelectedRouterId(router.id)}
              >
                <div className="job-head">
                  <div className="router-summary-title">
                    <strong>{router.routerName}</strong>
                    <span className="muted"> · {router.providerName}</span>
                  </div>
                  <span className={`pill status-${health}`}>{healthLabel[health]}</span>
                </div>
                <div className="router-summary-badges">
                  <span className={`pill ${router.enabled ? 'optimal' : 'disabled'}`}>
                    {router.enabled ? 'Enabled' : 'Disabled'}
                  </span>
                  <span className="router-current-stage">Current: {currentStageName(stages)}</span>
                </div>
                <div className="router-summary-kpis">
                  <div title={formatDateTime(router.updatedAt)}>
                    <span className="muted">Last update</span>
                    <strong>{formatRelativeTime(router.updatedAt)}</strong>
                  </div>
                  <div>
                    <span className="muted">Failed stages</span>
                    <strong>{failedStages}</strong>
                  </div>
                  <div>
                    <span className="muted">Wait between Scans</span>
                    <strong>{formatCountdown(nextPollInSeconds, router.enabled)}</strong>
                  </div>
                </div>
                <div className="bar-track">
                  <div className="bar-fill blue" style={{ width: `${pct}%` }} />
                </div>
                <div className="job-metrics">
                  <span>Job progress: {job ? `${pct}%` : 'No job'}</span>
                  <span>{job ? `ETA ${formatEta(job.etaSeconds)}` : '—'}</span>
                  <span>{job ? `${job.workerCount} workers` : '—'}</span>
                </div>
                <span className="router-open-hint">
                  Open details <ChevronRight size={13} strokeWidth={2.5} />
                </span>
              </button>
            );
          })}
        </div>
      </AsyncBoundary>

      <h2 className="section-title">Measurement jobs</h2>
      <AsyncBoundary loading={jobs.loading} error={jobs.error}>
        <div className="job-list">
          {jobs.data?.map((job) => {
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
                <span className={`pill ${job.state}`}>{capitalize(job.state)}</span>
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
