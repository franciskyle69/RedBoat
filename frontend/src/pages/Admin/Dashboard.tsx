import { Link, Navigate } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  CalendarCheck,
  BedDouble,
  Sparkles,
  DollarSign,
  ClipboardList,
  Users,
} from "lucide-react";
import "../../styles/main.css";
import AdminLayout from "../../components/AdminLayout";
import { API_BASE_URL } from "../../config/api";

function AdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState<string | undefined>(undefined);
  const [userName, setUserName] = useState<string>("");
  const [dashboard, setDashboard] = useState<any | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/me`, {
          credentials: "include",
        });
        if (!cancelled && res.ok) {
          const data = await res.json();
          const user = data?.data;
          setUserRole(user?.role);
          setUserName(user?.name || user?.username || user?.email || "");
        }
      } catch {
        // ignore errors
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const isAdminLike = userRole === "admin" || userRole === "superadmin" || (!!userRole && userRole !== "user");
    if (!isAdminLike) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/reports/dashboard`, {
          credentials: "include",
        });
        if (!cancelled && res.ok) {
          const data = await res.json();
          setDashboard(data?.data || null);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userRole]);

  if (loading) return <div className="admin-loading">Loading...</div>;
  const isAdminLike = userRole === "admin" || userRole === "superadmin" || (!!userRole && userRole !== "user");
  if (!isAdminLike) return <Navigate to="/dashboard" replace />;
  const occupied = dashboard?.overview?.occupiedToday ?? 0;
  const totalRooms = dashboard?.overview?.totalRooms ?? 0;
  const checkInsToday = dashboard?.today?.checkIns ?? 0;
  const roomsNeedCleaning = dashboard?.overview?.roomsNeedingCleaning ?? 0;
  const revenueToday = dashboard?.overview?.revenueToday ?? 0;

  const safeName = userName || "Admin";

  return (
    <AdminLayout pageTitle="Dashboard">
      <nav className="dashboard-nav">
        <div className="dashboard-nav-inner">
          <Link className="dashboard-nav-brand" to="/admin">
            RedBoat Admin
          </Link>
          <div className="dashboard-nav-links">
            <Link className="dashboard-nav-link" to="/admin/bookings">
              Bookings
            </Link>
            <Link className="dashboard-nav-link" to="/admin/reports">
              Reports
            </Link>
            <Link className="dashboard-nav-link" to="/admin/settings">
              Settings
            </Link>
          </div>
        </div>
      </nav>

      <div className="dashboard-shell">
        <div className="dashboard-hero">
          <div>
            <p className="dashboard-eyebrow">Executive Overview</p>
            <h1 className="dashboard-title">Welcome back, {safeName}.</h1>
            <p className="dashboard-subtitle">
              Here&apos;s a quick overview of today&apos;s hotel performance.
            </p>
          </div>
          <div className="dashboard-highlight">
            <span className="highlight-label">Rooms Occupied</span>
            <span className="highlight-value">
              {occupied}/{totalRooms}
            </span>
            <span className="highlight-note">Live occupancy snapshot</span>
          </div>
        </div>

        <section className="dashboard-grid">
          <div className="card h-100 dashboard-card">
            <div className="card-body">
              <h2 className="card-title h5 mb-2">Today&apos;s Overview</h2>
              <p className="card-text text-muted mb-3">
                Quick access to daily hotel operations and management tools.
              </p>
              <div className="dashboard-actions">
                <Link to="/admin/bookings" className="btn btn-primary">
                  <ClipboardList size={18} />
                  <span>Check-ins</span>
                </Link>
                <Link to="/admin/housekeeping" className="btn btn-secondary">
                  <Sparkles size={18} />
                  <span>Housekeeping</span>
                </Link>
                <Link to="/admin/users" className="btn btn-outline">
                  <Users size={18} />
                  <span>Guests</span>
                </Link>
              </div>
            </div>
          </div>

          <div className="card h-100 dashboard-card">
            <div className="card-body">
              <h2 className="card-title h5 mb-3">Hotel Status</h2>
              <ul className="status-list">
                <li>
                  <BedDouble size={20} />
                  <span>
                    <strong>
                      {occupied}/{totalRooms}
                    </strong>{" "}
                    Rooms Occupied
                  </span>
                </li>
                <li>
                  <CalendarCheck size={20} />
                  <span>
                    <strong>{checkInsToday}</strong> Check-ins Today
                  </span>
                </li>
                <li>
                  <Sparkles size={20} />
                  <span>
                    <strong>{roomsNeedCleaning}</strong> Rooms Need Cleaning
                  </span>
                </li>
                <li>
                  <DollarSign size={20} />
                  <span>
                    <strong>₱{revenueToday.toLocaleString()}</strong> Revenue
                    Today
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}

export default AdminDashboard;


