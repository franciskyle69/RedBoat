import { Link, Navigate } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  BedDouble,
  CheckCircle,
  Hotel,
  Bell,
  Star,
  Calendar,
} from "lucide-react";
import "../../styles/main.css";
import UserLayout from "../../components/UserLayout";
import { API_BASE_URL } from "../../config/api";

function UserDashboard() {
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState<string | undefined>(undefined);
  const [userName, setUserName] = useState<string>("");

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

  if (loading) return <div className="admin-loading">Loading...</div>;
  const isAdminLike = userRole === "admin" || userRole === "superadmin" || (!!userRole && userRole !== "user");
  if (isAdminLike) return <Navigate to="/admin" replace />;

  const safeName = userName || "Guest";

  return (
    <UserLayout pageTitle="Dashboard">
      <nav className="dashboard-nav">
        <div className="dashboard-nav-inner">
          <Link className="dashboard-nav-brand" to="/dashboard">
            RedBoat
          </Link>
          <div className="dashboard-nav-links">
            <Link className="dashboard-nav-link" to="/user/bookings">
              My Bookings
            </Link>
            <Link className="dashboard-nav-link" to="/user/rooms">
              Rooms
            </Link>
            <Link className="dashboard-nav-link" to="/user/profile">
              Profile
            </Link>
          </div>
        </div>
      </nav>

      <div className="dashboard-shell">
        <div className="dashboard-hero">
          <div>
            <p className="dashboard-eyebrow">Guest Services</p>
            <h1 className="dashboard-title">Welcome, {safeName}.</h1>
            <p className="dashboard-subtitle">
              Access hotel services and manage your bookings with ease.
            </p>
          </div>
          <div className="dashboard-highlight">
            <span className="highlight-label">Status</span>
            <span className="highlight-value">Active</span>
            <span className="highlight-note">You are in good standing</span>
          </div>
        </div>

        <section className="dashboard-grid">
          <div className="card h-100 dashboard-card">
            <div className="card-body">
              <h2 className="card-title h5 mb-2">Quick Actions</h2>
              <p className="card-text text-muted mb-3">
                Jump straight to your most common tasks.
              </p>
              <div className="dashboard-actions">
                <Link to="/user/bookings" className="btn btn-primary">
                  <CalendarDays size={18} />
                  <span>My Bookings</span>
                </Link>
                <Link to="/user/rooms" className="btn btn-secondary">
                  <BedDouble size={18} />
                  <span>Browse Rooms</span>
                </Link>
                <Link to="/user/calendar" className="btn btn-outline">
                  <Calendar size={18} />
                  <span>Calendar</span>
                </Link>
              </div>
            </div>
          </div>

          <div className="card h-100 dashboard-card">
            <div className="card-body">
              <h2 className="card-title h5 mb-3">Guest Status</h2>
              <ul className="status-list">
                <li>
                  <CheckCircle size={20} />
                  <span>
                    <strong>Active</strong> Account Status
                  </span>
                </li>
                <li>
                  <Hotel size={20} />
                  <span>
                    <strong>0</strong> Active Bookings
                  </span>
                </li>
                <li>
                  <Bell size={20} />
                  <span>
                    <strong>On</strong> Booking Notifications
                  </span>
                </li>
                <li>
                  <Star size={20} />
                  <span>
                    <strong>0</strong> Reviews Given
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </UserLayout>
  );
}

export default UserDashboard;


