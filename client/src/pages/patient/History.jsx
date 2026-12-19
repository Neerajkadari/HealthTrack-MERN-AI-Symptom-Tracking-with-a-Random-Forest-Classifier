/**
 * pages/patient/History.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the full list of a patient's entries, newest first, with paging.
 *
 * The page asks the API for one page at a time (?limit&offset) instead of loading
 * everything: the same code keeps working when someone has 2,000 entries.
 */

import { useEffect, useState } from 'react';
import { endpoints } from '../../api.js';
import { Alert, Badge, Button, Card, EmptyState, SeverityPill, Spinner } from '../../components/ui.jsx';
import { formatDate, formatTime } from '../../format.js';

const PAGE_SIZE = 10;

export default function History() {
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Reload whenever the page number changes.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    endpoints
      .entries(`?limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}`)
      .then((response) => {
        if (!cancelled) setData(response);
      })
      .catch((apiError) => {
        if (!cancelled) setError(apiError.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [page]);

  if (loading && !data) return <Spinner label="Loading history…" />;
  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!data) return null;

  const totalPages = Math.max(Math.ceil(data.total / PAGE_SIZE), 1);

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>History</h1>
          <p className="page-sub">
            {data.total} {data.total === 1 ? 'entry' : 'entries'}, newest first.
          </p>
        </div>
      </header>

      <Card>
        {data.entries.length === 0 ? (
          <EmptyState title="No entries yet">Record a symptom and it will appear here.</EmptyState>
        ) : (
          <>
            <table className="table">
              <thead>
                <tr>
                  <th>Symptom</th>
                  <th>Severity</th>
                  <th>Duration</th>
                  <th>Notes</th>
                  <th>Date</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {data.entries.map((entry) => (
                  <tr key={entry.id}>
                    <td>
                      {entry.description}
                      {entry.safetyFlags.map((flag) => (
                        <Badge key={flag.code} tone="danger">{flag.label}</Badge>
                      ))}
                    </td>
                    <td><SeverityPill value={entry.severity} /></td>
                    <td className="muted">{entry.duration || '—'}</td>
                    <td className="muted">{entry.notes || '—'}</td>
                    <td>{formatDate(entry.createdAt)}</td>
                    <td>{formatTime(entry.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Paging controls, hidden when everything fits on one page */}
            {totalPages > 1 && (
              <div className="pager">
                <Button variant="ghost" onClick={() => setPage((current) => Math.max(current - 1, 0))} disabled={page === 0}>
                  Previous
                </Button>
                <span className="muted">
                  Page {page + 1} of {totalPages}
                </span>
                <Button
                  variant="ghost"
                  onClick={() => setPage((current) => Math.min(current + 1, totalPages - 1))}
                  disabled={page >= totalPages - 1}
                >
                  Next
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
