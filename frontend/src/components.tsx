interface Props {
  loading: boolean;
  error: string | undefined;
  children: React.ReactNode;
}

export function AsyncBoundary({ loading, error, children }: Props) {
  if (loading) {
    return <p className="state-note">Loading…</p>;
  }

  if (error) {
    return (
      <p className="state-note error">
        Could not reach the API: {error}. Confirm the backend is running on port 8080.
      </p>
    );
  }

  return <>{children}</>;
}

export function optimizationColor(pct: number): string {
  if (pct >= 90) {
    return '#1f9d55';
  }
  if (pct >= 75) {
    return '#8bbf1f';
  }
  if (pct >= 50) {
    return '#e08e0b';
  }
  return '#d64545';
}
