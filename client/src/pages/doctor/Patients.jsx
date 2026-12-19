/**
 * pages/doctor/Patients.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the patient directory, with search, a review filter, sorting and paging.
 *
 * Every filter is part of the URL (?q=&flag=&sort=&page=), so a filtered view can
 * be reloaded, bookmarked or sent to a colleague and still show the same rows.
 */

import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { endpoints } from '../../api.js';
import { Alert, Badge, Button, Card, EmptyState, Input, Select, SeverityPill, Spinner } from '../../components/ui.jsx';
import { formatDate, formatRelative } from '../../format.js';

export default function DoctorPatients() {
  // The URL is the single source of truth for the filters.
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') || '';
  const flag = ['high_severity', 'rule_alert'].includes(searchParams.get('flag')) ? searchParams.get('flag') : 'all';
  const status = ['active', 'inactive'].includes(searchParams.get('status')) ? searchParams.get('status') : 'all';
  const sort = searchParams.get('sort') || 'recent';
  const page = Number(searchParams.get('page')) || 1;

  // The text box updates immediately; the request waits for the debounce below.
  const [searchText, setSearchText] = useState(query);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  /** Change one filter and go back to page 1. */
  function setFilter(key, value) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    setSearchParams(next);
  }

  // Debounce the search box: wait 300 ms after typing stops, then update the URL.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchText !== query) setFilter('q', searchText.trim());
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  // Fetch whenever a filter changes.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    const params = new URLSearchParams({ flag, status, sort, page: String(page), pageSize: '10' });
    if (query) params.set('q', query);

    endpoints
      .doctorPatients(`?${params.toString()}`)
      .then((response) => {
        if (!cancelled) {
          setData(response);
          setError('');
        }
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
  }, [query, flag, status, sort, page]);

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>Patients</h1>
          <p className="page-sub">Search by name, email or patient ID.</p>
        </div>
      </header>

      {/* Filter bar */}
      <Card>
        <div className="filter-bar">
          <Input
            placeholder="Search patients…"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            aria-label="Search patients"
          />
          <Select value={flag} onChange={(event) => setFilter('flag', event.target.value === 'all' ? '' : event.target.value)} aria-label="Filter by review flag">
            <option value="all">Any flag</option>
            <option value="high_severity">High severity</option>
            <option value="rule_alert">Red-flag phrase</option>
          </Select>
          <Select value={status} onChange={(event) => setFilter('status', event.target.value === 'all' ? '' : event.target.value)} aria-label="Filter by account status">
            <option value="all">Any status</option>
            <option value="active">Active</option>
            <option value="inactive">Switched off</option>
          </Select>
          <Select value={sort} onChange={(event) => setFilter('sort', event.target.value)} aria-label="Sort patients">
            <option value="recent">Most recent entry</option>
            <option value="severity">Highest average severity</option>
            <option value="name">Name</option>
            <option value="entries">Most entries</option>
            <option value="registered">Newest registration</option>
          </Select>
        </div>
      </Card>

      {error && <Alert tone="danger">{error}</Alert>}

      <Card>
        {loading && !data ? (
          <Spinner label="Loading patients…" />
        ) : !data || data.patients.length === 0 ? (
          <EmptyState title="No patients match">Try a different search, or clear the review filter.</EmptyState>
        ) : (
          <>
            <p className="muted result-count">
              {data.total} {data.total === 1 ? 'patient' : 'patients'} match this view.
            </p>
            <table className="table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>ID</th>
                  <th>Entries</th>
                  <th>Avg severity</th>
                  <th>Latest</th>
                  <th>Review</th>
                  <th>Last entry</th>
                  <th>Registered</th>
                </tr>
              </thead>
              <tbody>
                {data.patients.map((patient) => (
                  <tr key={patient.patientCode}>
                    <td>
                      <Link to={`/clinic/patients/${patient.patientCode}`}>{patient.fullName}</Link>
                      {patient.age !== null && <span className="muted"> · {patient.age}</span>}
                    </td>
                    <td className="mono muted">{patient.patientCode}</td>
                    <td>{patient.totalEntries}</td>
                    <td>{patient.averageSeverity ? <SeverityPill value={Math.round(patient.averageSeverity)} /> : '—'}</td>
                    <td className="muted">
                      {patient.latestDescription ? `${patient.latestDescription} (${patient.latestSeverity}/10)` : '—'}
                    </td>
                    <td>
                      {patient.redFlagEntries > 0 && <Badge tone="danger">{patient.redFlagEntries} rule</Badge>}
                      {patient.highSeverityEntries > 0 && <Badge tone="warning">{patient.highSeverityEntries} high</Badge>}
                      {patient.redFlagEntries === 0 && patient.highSeverityEntries === 0 && <span className="muted">—</span>}
                    </td>
                    <td>{formatRelative(patient.lastEntryAt)}</td>
                    <td className="muted">{formatDate(patient.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Paging */}
            {data.totalPages > 1 && (
              <div className="pager">
                <Button variant="ghost" disabled={page <= 1} onClick={() => setFilter('page', String(page - 1))}>
                  Previous
                </Button>
                <span className="muted">
                  Page {page} of {data.totalPages}
                </span>
                <Button variant="ghost" disabled={page >= data.totalPages} onClick={() => setFilter('page', String(page + 1))}>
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
