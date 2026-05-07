import { useEffect, useState } from 'react';
import AdminLayout from '../../components/AdminLayout';
import { fetchActivityLogs, ActivityLogItem } from '../../api/activity';
import '../../styles/main.css';

function formatDateTime(iso?: string) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

function formatWhat(log: ActivityLogItem) {
  return `${log.action} on ${log.resource}`;
}

function formatWho(log: ActivityLogItem) {
  const who = log.actorEmail || '—';
  const role = log.actorRole ? ` (${log.actorRole})` : '';
  return `${who}${role}`;
}

export default function ActivityLogs() {
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const limit = 20;

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchActivityLogs({
        page,
        limit,
        q: search.trim() || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      setLogs(res.data);
      setTotal(res.pagination.total);
      setPages(res.pagination.pages);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load activity logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [page]);

  const handleSearch = () => {
    setPage(1);
    load();
  };

  return (
    <AdminLayout pageTitle="Activity Logs">
      <div className="activity-logs-page">
        <div className="admin-page-hero activity-logs-hero">
          <div>
            <p className="admin-page-eyebrow">Security</p>
            <h2 className="admin-page-title">Activity Logs</h2>
            <p className="admin-page-subtitle">Review system actions, logins, and critical changes.</p>
          </div>
        </div>

        <div className="activity-logs-toolbar">
          <input
            type="text"
            className="input"
            placeholder="Search email, action, or resource..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
          />
          <input
            type="date"
            className="input"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            title="From date"
          />
          <input
            type="date"
            className="input"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            title="To date"
          />
          <button type="button" className="admin-button primary" onClick={handleSearch}>
            Search
          </button>
        </div>

      <div className="table-container">
        <table className="bookings-table admin-table--lux">
          <thead>
            <tr>
              <th>Time</th>
              <th>Who</th>
              <th>What</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={4} style={{ padding: 16 }}>
                  Loading...
                </td>
              </tr>
            )}
            {!loading && error && (
              <tr>
                <td colSpan={4} style={{ padding: 16, color: 'var(--danger, #b91c1c)' }}>
                  {error}
                </td>
              </tr>
            )}
            {!loading && !error && logs.length === 0 && (
              <tr>
                <td colSpan={4} style={{ padding: 16 }}>
                  No activity found.
                </td>
              </tr>
            )}
            {!loading && !error && logs.map((log) => (
              <tr key={log._id}>
                <td style={{ whiteSpace: 'nowrap' }}>{formatDateTime(log.createdAt)}</td>
                <td>{formatWho(log)}</td>
                <td>{formatWhat(log)}</td>
                <td>
                  <span
                    className="status-badge"
                    style={{
                      background: log.status === 'failure' ? '#fee2e2' : '#dcfce7',
                      color: log.status === 'failure' ? '#b91c1c' : '#166534',
                      fontSize: '0.75rem',
                    }}
                  >
                    {log.status || 'success'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

        <div className="activity-logs-pagination">
          <span>
            Page {page} of {pages || 1} · {total} total
          </span>
          <div className="activity-logs-pagination-controls">
            <button
              type="button"
              className="admin-button secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="admin-button secondary"
              disabled={page >= pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
