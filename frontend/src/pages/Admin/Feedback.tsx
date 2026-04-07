import { useEffect, useState } from 'react';
import AdminLayout from '../../components/AdminLayout';
import { useNotifications } from '../../contexts/NotificationContext';
import * as FeedbackApi from '../../api/feedback';
import StarRating from '../../components/StarRating';

function displayName(item: FeedbackApi.FeedbackItem) {
  const u = item.user;
  if (!u) return 'Unknown';
  if (u.firstName && u.lastName) return `${u.firstName} ${u.lastName}`;
  return u.username || u.email || 'Unknown';
}

export default function AdminFeedback() {
  const { notify } = useNotifications();
  const [items, setItems] = useState<FeedbackApi.FeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await FeedbackApi.getAll();
      setItems(data);
      setReplyDrafts((prev) => {
        const next = { ...prev };
        data.forEach((fb) => {
          if (!(fb._id in next)) next[fb._id] = fb.adminResponse || '';
        });
        return next;
      });
    } catch (e) {
      console.error(e);
      notify('Failed to load feedback.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleRespond = async (feedbackId: string) => {
    const text = (replyDrafts[feedbackId] || '').trim();
    if (!text) {
      notify('Please write a response first.', 'warning');
      return;
    }

    setSavingId(feedbackId);
    try {
      const updated = await FeedbackApi.respond(feedbackId, text);
      setItems((prev) => prev.map((it) => (it._id === feedbackId ? { ...it, ...updated } : it)));
      notify('Response saved.', 'success');
    } catch (e) {
      console.error(e);
      notify((e as Error).message || 'Failed to save response.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <AdminLayout pageTitle="Feedback Management">
      <section className="table-section">
        <h3>Feedback Management</h3>
        <p style={{ marginBottom: '1rem', color: 'var(--text-muted, #64748b)', fontSize: 14 }}>
          Review guest feedback and send admin responses.
        </p>

        {loading ? (
          <p>Loading feedback...</p>
        ) : items.length === 0 ? (
          <p>No feedback has been submitted yet.</p>
        ) : (
          <div className="table-container">
            <table className="bookings-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Email</th>
                  <th>Rating</th>
                  <th>Comment</th>
                  <th>Admin Response</th>
                  <th>Submitted</th>
                </tr>
              </thead>
              <tbody>
                {items.map((fb) => (
                  <tr key={fb._id}>
                    <td>{displayName(fb)}</td>
                    <td>{fb.user?.email || '-'}</td>
                    <td>
                      <StarRating rating={fb.rating} readonly size="small" />
                    </td>
                    <td>{fb.comment}</td>
                    <td style={{ minWidth: 280 }}>
                      <textarea
                        className="input"
                        rows={3}
                        value={replyDrafts[fb._id] || ''}
                        onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [fb._id]: e.target.value }))}
                        placeholder="Write response to this feedback"
                        style={{ width: '100%', resize: 'vertical' }}
                      />
                      <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <small style={{ color: 'var(--text-muted, #64748b)' }}>
                          {fb.respondedAt ? `Last updated: ${new Date(fb.respondedAt).toLocaleString()}` : 'No response yet'}
                        </small>
                        <button
                          type="button"
                          className="btn primary"
                          disabled={savingId === fb._id}
                          onClick={() => handleRespond(fb._id)}
                        >
                          {savingId === fb._id ? 'Saving...' : 'Respond'}
                        </button>
                      </div>
                    </td>
                    <td>{new Date(fb.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AdminLayout>
  );
}
