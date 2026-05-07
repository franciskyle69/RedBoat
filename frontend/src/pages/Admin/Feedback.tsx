import { useCallback, useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import "../../styles/main.css";
import AdminLayout from "../../components/AdminLayout";
import { useNotifications } from "../../contexts/NotificationContext";
import * as FeedbackApi from "../../api/feedback";
import StarRating from "../../components/StarRating";
import { API_BASE_URL } from "../../config/api";

function AdminFeedback() {
  const { notify } = useNotifications();
  const [items, setItems] = useState<FeedbackApi.FeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [ratingFilter, setRatingFilter] = useState<string>("all");
  const [userRole, setUserRole] = useState<string | undefined>(undefined);
  const [roleLoading, setRoleLoading] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const loadFeedback = useCallback(async () => {
    const data = await FeedbackApi.getAll();
    setItems(data);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/me`, { credentials: "include" });
        if (!cancelled && res.ok) {
          const json = await res.json();
          setUserRole(json?.data?.role);
        }
      } catch {
        // ignore
      } finally {
        if (!cancelled) setRoleLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await loadFeedback();
      } catch (e) {
        console.error(e);
        notify("Failed to load feedback.", "error");
      } finally {
        setLoading(false);
      }
    })();
  }, [loadFeedback, notify]);

  const formatDate = (iso: string) => new Date(iso).toLocaleString();

  const getUserName = (fb: FeedbackApi.FeedbackItem) => {
    const u = fb.user;
    if (!u) return "Unknown";
    if (u.firstName && u.lastName) return `${u.firstName} ${u.lastName}`;
    return u.username || u.email || "Unknown";
  };

  const getResponderLabel = (fb: FeedbackApi.FeedbackItem) => {
    const r = fb.respondedBy;
    if (!r) return "—";
    if (r.firstName && r.lastName) return `${r.firstName} ${r.lastName}`;
    return r.username || r.email || "Admin";
  };

  const filtered = items.filter((fb) => {
    if (ratingFilter !== "all" && fb.rating !== Number(ratingFilter)) return false;
    return true;
  });

  const averageRating =
    filtered.length === 0
      ? 0
      : filtered.reduce((sum, fb) => sum + fb.rating, 0) / filtered.length;

  const handleSubmitResponse = async (feedbackId: string) => {
    const text = (drafts[feedbackId] ?? "").trim();
    if (!text) {
      notify("Please enter a response before saving.", "warning");
      return;
    }
    setSubmittingId(feedbackId);
    try {
      const updated = await FeedbackApi.respond(feedbackId, text);
      setItems((prev) => prev.map((fb) => (fb._id === feedbackId ? updated : fb)));
      setDrafts((d) => {
        const next = { ...d };
        delete next[feedbackId];
        return next;
      });
      notify("Response saved.", "success");
    } catch (e) {
      console.error(e);
      notify((e as Error).message || "Failed to save response.", "error");
    } finally {
      setSubmittingId(null);
    }
  };

  if (roleLoading) return <div className="admin-loading">Loading...</div>;
  const isAdminLike = userRole === "admin" || userRole === "superadmin";
  if (!isAdminLike) return <Navigate to="/dashboard" replace />;

  return (
    <AdminLayout pageTitle="Feedback Management">
      <section className="cards">
        <div className="card">
          <h2>Guest feedback</h2>
          <p>Review submissions and reply to guests. Responses are stored with the feedback record.</p>
          <p>
            Total (filtered): <strong>{filtered.length}</strong>
          </p>
          {filtered.length > 0 && (
            <div
              style={{
                marginTop: "8px",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <StarRating rating={averageRating} readonly size="medium" />
              <span>
                <strong>{averageRating.toFixed(1)}</strong>/5 ({filtered.length} review
                {filtered.length !== 1 ? "s" : ""})
              </span>
            </div>
          )}
          <div className="filter-row">
            <label>
              Filter by rating:&nbsp;
              <select
                className="input"
                value={ratingFilter}
                onChange={(e) => setRatingFilter(e.target.value)}
              >
                <option value="all">All ratings</option>
                <option value="5">5 - Excellent</option>
                <option value="4">4 - Good</option>
                <option value="3">3 - Average</option>
                <option value="2">2 - Poor</option>
                <option value="1">1 - Very Poor</option>
              </select>
            </label>
          </div>
        </div>
      </section>

      <section className="table-section">
        {loading ? (
          <p>Loading feedback...</p>
        ) : filtered.length === 0 ? (
          <p>No feedback matches this filter.</p>
        ) : (
          <div className="table-container">
            <table className="bookings-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Email</th>
                  <th>Rating</th>
                  <th>Comment</th>
                  <th>Submitted</th>
                  <th>Admin response</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((fb) => {
                  const name = getUserName(fb);
                  return (
                    <tr key={fb._id}>
                      <td>
                        <Link
                          to={`/admin/bookings?user=${encodeURIComponent(name)}`}
                          className="link"
                        >
                          {name}
                        </Link>
                      </td>
                      <td>{fb.user?.email || "—"}</td>
                      <td>
                        <StarRating rating={fb.rating} readonly size="small" />
                      </td>
                      <td style={{ maxWidth: "280px", whiteSpace: "pre-wrap" }}>{fb.comment}</td>
                      <td>{formatDate(fb.createdAt)}</td>
                      <td style={{ minWidth: "220px" }}>
                        {fb.adminResponse ? (
                          <div>
                            <div style={{ marginBottom: "6px", whiteSpace: "pre-wrap" }}>
                              {fb.adminResponse}
                            </div>
                            <div className="list-item-meta" style={{ fontSize: "12px" }}>
                              {fb.respondedAt ? formatDate(fb.respondedAt) : ""}
                              {fb.respondedAt ? " · " : ""}
                              {getResponderLabel(fb)}
                            </div>
                          </div>
                        ) : (
                          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                            <textarea
                              className="input"
                              rows={3}
                              placeholder="Write a reply to the guest..."
                              value={drafts[fb._id] ?? ""}
                              onChange={(e) =>
                                setDrafts((d) => ({ ...d, [fb._id]: e.target.value }))
                              }
                              disabled={submittingId === fb._id}
                              style={{ width: "100%", resize: "vertical" }}
                            />
                            <button
                              type="button"
                              className="btn primary"
                              style={{ alignSelf: "flex-start" }}
                              disabled={submittingId === fb._id}
                              onClick={() => handleSubmitResponse(fb._id)}
                            >
                              {submittingId === fb._id ? "Saving..." : "Send response"}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AdminLayout>
  );
}

export default AdminFeedback;
