import React, { useEffect, useMemo, useState, createElement } from "react";
import "../../styles/main.css";
import { useNotifications } from "../../contexts/NotificationContext";
import AdminLayout from "../../components/AdminLayout";
import AdminTableContainer from "../../components/admin/AdminTableContainer";
import { confirmDialog } from "../../utils/adminSwal";
import { FiRefreshCw, FiEdit2, FiCheck, FiX, FiAlertCircle, FiClock, FiCheckCircle } from "react-icons/fi";
import type { IconType } from "react-icons";
import { API_BASE_URL } from "../../config/api";

// Wrapper to fix react-icons v5 TypeScript compatibility with older TypeScript
const Icon = ({ icon, className }: { icon: IconType; className?: string }): JSX.Element => {
  return createElement(icon as React.ComponentType<{ className?: string }>, { className });
};

type HKStatus = 'clean' | 'dirty' | 'in-progress';

interface HKRoom {
  _id: string;
  roomNumber: string;
  roomType: string;
  housekeepingStatus?: HKStatus;
  lastCleanedAt?: string;
  assignedHousekeeper?: string;
}

interface HKSummaryCounts {
  clean: number;
  dirty: number;
  'in-progress': number;
}

function Housekeeping() {
  const { notify } = useNotifications();
  const [rooms, setRooms] = useState<HKRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState<HKStatus | 'all'>('all');
  const [localAssigned, setLocalAssigned] = useState<Record<string, string>>({});
  const [isEditingAssigned, setIsEditingAssigned] = useState<Record<string, boolean>>({});
  const [summaryCounts, setSummaryCounts] = useState<HKSummaryCounts | null>(null);

  useEffect(() => {
    fetchHK();
  }, []);

  const fetchHK = async () => {
    setLoading(true);
    setMessage("");
    try {
      const res = await fetch(`${API_BASE_URL}/rooms/housekeeping`, {
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok) {
        const mapped = (data.data || []).map((r: any) => ({
          _id: r._id,
          roomNumber: r.roomNumber,
          roomType: r.roomType,
          housekeepingStatus: r.housekeepingStatus || 'clean',
          lastCleanedAt: r.lastCleanedAt,
          assignedHousekeeper: r.assignedHousekeeper,
        }));
        setRooms(mapped);
        if (data.summary && data.summary.counts) {
          setSummaryCounts({
            clean: data.summary.counts.clean || 0,
            dirty: data.summary.counts.dirty || 0,
            'in-progress': data.summary.counts['in-progress'] || 0,
          });
        } else {
          setSummaryCounts(null);
        }
        // Initialize local input values so typing doesn't trigger saves
        const initialAssigned: Record<string, string> = {};
        const initialEditing: Record<string, boolean> = {};
        mapped.forEach((r: HKRoom) => {
          initialAssigned[r._id] = r.assignedHousekeeper || '';
          initialEditing[r._id] = false;
        });
        setLocalAssigned(initialAssigned);
        setIsEditingAssigned(initialEditing);
      } else {
        setMessage(data.message || "Failed to load housekeeping data");
      }
    } catch (e) {
      console.error(e);
      setMessage("Error loading housekeeping data");
    } finally {
      setLoading(false);
    }
  };

  const updateStatus = async (roomId: string, housekeepingStatus: HKStatus, roomNumber?: string) => {
    const statusLabel =
      housekeepingStatus === 'dirty'
        ? 'Dirty'
        : housekeepingStatus === 'in-progress'
          ? 'In Progress'
          : 'Clean';

    const labelWithRoom = roomNumber
      ? `Room ${roomNumber} as ${statusLabel}`
      : `this room as ${statusLabel}`;

    const isConfirmed = await confirmDialog({
      title: 'Change housekeeping status?',
      text: `Are you sure you want to mark ${labelWithRoom}?`,
      confirmText: 'Yes, update',
      icon: 'question',
    });

    if (!isConfirmed) return;

    setMessage("");
    try {
      const res = await fetch(`${API_BASE_URL}/rooms/housekeeping/${roomId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ housekeepingStatus }),
      });
      const data = await res.json();
      if (res.ok) {
        setMessage('Housekeeping status updated');
        notify('Housekeeping status updated', 'success');
        await fetchHK();
      } else {
        const msg = data.message || 'Failed to update status';
        setMessage(msg);
        notify(msg, 'error');
      }
    } catch (e) {
      console.error(e);
      setMessage('Error updating status');
      notify('Error updating status', 'error');
    }
  };

  const assignHousekeeper = async (roomId: string, assignedHousekeeper: string) => {
    setMessage("");
    try {
      const res = await fetch(`${API_BASE_URL}/rooms/housekeeping/${roomId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ assignedHousekeeper }),
      });
      const data = await res.json();
      if (res.ok) {
        setMessage('Housekeeper assigned');
        notify('Housekeeper assigned', 'success');
        // Update local state only; avoid immediate full refetch while typing
        setRooms(prev => prev.map(r => r._id === roomId ? { ...r, assignedHousekeeper } : r));
      } else {
        const msg = data.message || 'Failed to assign housekeeper';
        setMessage(msg);
        notify(msg, 'error');
      }
    } catch (e) {
      console.error(e);
      setMessage('Error assigning housekeeper');
      notify('Error assigning housekeeper', 'error');
    }
  };

  const filteredRooms = useMemo(() => {
    if (filter === 'all') return rooms;
    return rooms.filter(r => (r.housekeepingStatus || 'clean') === filter);
  }, [rooms, filter]);

  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(filteredRooms.length / pageSize)),
    [filteredRooms.length]
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [filter, rooms.length]);

  const paginatedRooms = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRooms.slice(start, start + pageSize);
  }, [filteredRooms, currentPage]);

  const startIndex = (currentPage - 1) * pageSize;

  const getStatusIcon = (status: HKStatus): JSX.Element | null => {
    switch (status) {
      case 'dirty':
        return <Icon icon={FiAlertCircle} className="status-icon" />;
      case 'in-progress':
        return <Icon icon={FiClock} className="status-icon" />;
      case 'clean':
        return <Icon icon={FiCheckCircle} className="status-icon" />;
      default:
        return null;
    }
  };

  const getStatusTagClass = (status: HKStatus) => {
    switch (status) {
      case 'dirty':
        return 'housekeeping-status-tag dirty';
      case 'in-progress':
        return 'housekeeping-status-tag in-progress';
      case 'clean':
        return 'housekeeping-status-tag clean';
      default:
        return 'housekeeping-status-tag';
    }
  };

  const statusFilters: { value: HKStatus | 'all'; label: string }[] = [
    { value: 'all', label: 'All Rooms' },
    { value: 'dirty', label: 'Dirty' },
    { value: 'in-progress', label: 'In Progress' },
    { value: 'clean', label: 'Clean' },
  ];

  return (
    <AdminLayout pageTitle="Housekeeping">
      <div className="bookings-content housekeeping-page">
        <div className="housekeeping-header">
          <div>
            <p className="housekeeping-eyebrow">Operations</p>
            <h2 className="housekeeping-title">Housekeeping Dashboard</h2>
            <p className="housekeeping-subtitle">Track cleanliness, assign staff, and update room status.</p>
          </div>
          <button
            onClick={fetchHK}
            className="admin-button primary housekeeping-refresh"
          >
            <Icon icon={FiRefreshCw} className={`${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {message && (
          <div
            className={`housekeeping-message ${
              message.toLowerCase().includes('error') || message.toLowerCase().includes('fail')
                ? 'is-error'
                : 'is-success'
            }`}
          >
            {message}
          </div>
        )}

        {/* Status Summary Cards */}
        {summaryCounts && (
          <div className="housekeeping-summary-grid">
            {Object.entries(summaryCounts).map(([status, count]) => (
              <div
                key={status}
                className={`housekeeping-summary-card ${status === 'dirty'
                  ? 'is-dirty'
                  : status === 'in-progress'
                    ? 'is-progress'
                    : 'is-clean'
                }`}
              >
                <div className="housekeeping-summary-content">
                  <div>
                    <p className="housekeeping-summary-label">
                      {status === 'in-progress' ? 'In Progress' : status}
                    </p>
                    <p className="housekeeping-summary-value">{count}</p>
                  </div>
                  <div className="housekeeping-summary-icon">
                    {getStatusIcon(status as HKStatus)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Status Filter Tabs */}
        <div className="housekeeping-filters">
          {statusFilters.map(({ value, label }) => (
            <button
              key={value}
              onClick={() => setFilter(value as any)}
              className={`housekeeping-filter-btn ${filter === value ? 'is-active' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="housekeeping-skeleton-grid">
            {[1, 2, 3].map((i) => (
              <div key={i} className="housekeeping-skeleton-card"></div>
            ))}
          </div>
        ) : filteredRooms.length === 0 ? (
          <div className="housekeeping-empty">
            <p>No rooms match the selected filter.</p>
            <button
              onClick={() => setFilter('all')}
              className="housekeeping-empty-action"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <AdminTableContainer>
            <table className="bookings-table housekeeping-table">
              <thead>
                  <tr>
                    <th scope="col">
                      Room
                    </th>
                    <th scope="col">
                      Status
                    </th>
                    <th scope="col">
                      Last Cleaned
                    </th>
                    <th scope="col">
                      Assigned Housekeeper
                    </th>
                    <th scope="col">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRooms.map((room) => {
                    const status = room.housekeepingStatus || 'clean';
                    return (
                      <tr key={room._id}>
                        <td>
                          <div className="housekeeping-room-name">Room {room.roomNumber}</div>
                          <div className="housekeeping-room-type">{room.roomType}</div>
                        </td>
                        <td>
                          <span className={getStatusTagClass(status as HKStatus)}>
                            {getStatusIcon(status as HKStatus)}
                            <span>{status.replace('-', ' ')}</span>
                          </span>
                        </td>
                        <td className="housekeeping-muted">
                          {room.lastCleanedAt
                            ? new Date(room.lastCleanedAt).toLocaleDateString()
                            : '-'}
                        </td>
                        <td>
                          {isEditingAssigned[room._id] ? (
                            <div className="housekeeping-assign-editor">
                              <input
                                type="text"
                                value={localAssigned[room._id] ?? ''}
                                onChange={(e) =>
                                  setLocalAssigned((prev) => ({ ...prev, [room._id]: e.target.value }))
                                }
                                placeholder="Enter name"
                                className="housekeeping-assigned-input"
                              />
                              <button
                                onClick={async () => {
                                  await assignHousekeeper(room._id, localAssigned[room._id] ?? '');
                                  setIsEditingAssigned((prev) => ({ ...prev, [room._id]: false }));
                                }}
                                className="housekeeping-assign-icon save"
                                title="Save"
                              >
                                <Icon icon={FiCheck} />
                              </button>
                              <button
                                onClick={() => {
                                  setLocalAssigned((prev) => ({
                                    ...prev,
                                    [room._id]: room.assignedHousekeeper || '',
                                  }));
                                  setIsEditingAssigned((prev) => ({ ...prev, [room._id]: false }));
                                }}
                                className="housekeeping-assign-icon cancel"
                                title="Cancel"
                              >
                                <Icon icon={FiX} />
                              </button>
                            </div>
                          ) : (
                            <div className="housekeeping-assign-display">
                              <span>{room.assignedHousekeeper?.trim() || 'Unassigned'}</span>
                              <button
                                onClick={() =>
                                  setIsEditingAssigned((prev) => ({ ...prev, [room._id]: true }))
                                }
                                className="housekeeping-assign-icon edit"
                                title="Edit assignment"
                              >
                                <Icon icon={FiEdit2} />
                              </button>
                            </div>
                          )}
                        </td>
                        <td>
                          <div className="housekeeping-action-row">
                            <button
                              onClick={() => updateStatus(room._id, 'dirty', room.roomNumber)}
                              className={`housekeeping-status-button dirty ${
                                status === 'dirty' ? 'active' : ''
                              }`}
                            >
                              Dirty
                            </button>
                            <button
                              onClick={() => updateStatus(room._id, 'in-progress', room.roomNumber)}
                              className={`housekeeping-status-button in-progress ${
                                status === 'in-progress' ? 'active' : ''
                              }`}
                            >
                              In Progress
                            </button>
                            <button
                              onClick={() => updateStatus(room._id, 'clean', room.roomNumber)}
                              className={`housekeeping-status-button clean ${
                                status === 'clean' ? 'active' : ''
                              }`}
                            >
                              Clean
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            <div className="housekeeping-pagination">
              <div>
                Showing {startIndex + 1}
                -
                {Math.min(startIndex + pageSize, filteredRooms.length)} of {filteredRooms.length} rooms
              </div>
              <div className="housekeeping-pagination-controls">
                <button
                  className="housekeeping-page-btn"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                >
                  Previous
                </button>
                <span>
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  className="housekeeping-page-btn"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages || filteredRooms.length === 0}
                >
                  Next
                </button>
              </div>
            </div>
          </AdminTableContainer>
        )}
      </div>
    </AdminLayout>
  );
}

export default Housekeeping;
