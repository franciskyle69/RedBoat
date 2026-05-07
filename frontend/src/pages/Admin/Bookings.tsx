import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import "../../styles/main.css";
import { useNotifications } from "../../contexts/NotificationContext";
import AdminLayout from "../../components/AdminLayout";
import * as BookingsApi from "../../api/bookings";
import type { AdminBooking } from "../../api/bookings";
import { getBookingReference } from "../../api/bookings";
import { getBookingStatusColor } from "../../utils/bookingStatus";
import BookingDetailsModal from "../../components/admin/BookingDetailsModal";
import CheckInModal from "../../components/admin/CheckInModal";
import CheckOutModal from "../../components/admin/CheckOutModal";
import WalkInBookingModal from "../../components/admin/WalkInBookingModal";
import AdminTableContainer from "../../components/admin/AdminTableContainer";
import Swal from "sweetalert2";
import { confirmDialog, successAlert, errorAlert } from "../../utils/adminSwal";
import { alerts, showSuccess, showError } from "../../utils/alerts";
import { API_BASE_URL } from "../../config/api";

function Bookings() {
  const { notify } = useNotifications();
  const location = useLocation();
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");
  const [selectedBooking, setSelectedBooking] = useState<AdminBooking | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [adminNotes, setAdminNotes] = useState("");
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [showCheckOutModal, setShowCheckOutModal] = useState(false);
  const [checkInNotes, setCheckInNotes] = useState("");
  const [checkInAdditionalCharges, setCheckInAdditionalCharges] = useState("");
  const [checkOutNotes, setCheckOutNotes] = useState("");
  const [checkOutAdditionalCharges, setCheckOutAdditionalCharges] = useState("");
  const [roomCondition, setRoomCondition] = useState<"excellent" | "good" | "fair" | "poor" | "damaged">("good");
  const [userFilter, setUserFilter] = useState<string | null>(null);
  const [showWalkInModal, setShowWalkInModal] = useState(false);
  const [paymentAction, setPaymentAction] = useState<{ bookingId: string; status: "pending" | "paid" | "refunded" } | null>(null);
  const [checkInSubmitting, setCheckInSubmitting] = useState(false);
  const [checkOutSubmitting, setCheckOutSubmitting] = useState(false);

  const formatLocalDateInput = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const formatDateInput = (dateString: string) => {
    const d = new Date(dateString);
    if (Number.isNaN(d.getTime())) return "";
    return formatLocalDateInput(d);
  };

  useEffect(() => {
    fetchBookings();
    // Auto-refresh bookings every 30 seconds instead of 15 to reduce network traffic
    const id = setInterval(() => fetchBookings(true), 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const user = params.get("user");
    setUserFilter(user && user.trim() ? user : null);
  }, [location.search]);

  const fetchBookings = async (silent = false) => {
    try {
      const next: AdminBooking[] = await BookingsApi.getAll();
        if (silent && bookings.length > 0) {
          const prevPending = new Set(bookings.filter(b => b.status === 'pending').map(b => b._id));
          const newPending = next.filter(b => b.status === 'pending' && !prevPending.has(b._id));
          newPending.forEach(b => notify(`New booking request for Room ${b.room?.roomNumber || 'Unknown'}`, 'info', 6000, '/admin/bookings'));
        }
        setBookings(next);
    } catch (error) {
      console.error("Error fetching bookings:", error);
    } finally {
      setLoading(false);
    }
  };

  const updateBookingStatus = async (bookingId: string, status: string) => {
    try {
      await BookingsApi.updateStatus(bookingId, status, adminNotes || undefined);
        await fetchBookings();
        setShowModal(false);
        setAdminNotes("");
        setSelectedBooking(null);
        
        // Show appropriate SweetAlert based on status
        if (status === "confirmed") {
          await showSuccess("Booking Confirmed!", "The booking has been confirmed successfully.");
        } else if (status === "cancelled") {
          await showSuccess("Booking Declined", "The booking has been declined.");
        } else {
          await showSuccess("Status Updated", `Booking status changed to ${status}.`);
        }
    } catch (error) {
      console.error("Error updating booking status:", error);
      showError("Update Failed", "Error updating booking status");
    }
  };

  const checkInBooking = async (bookingId: string) => {
    if (checkInSubmitting) return;
    setCheckInSubmitting(true);
    try {
      const body: any = {};
      if (checkInNotes) body.checkinNotes = checkInNotes;
      if (checkInAdditionalCharges && parseFloat(checkInAdditionalCharges) > 0) {
        body.additionalCharges = parseFloat(checkInAdditionalCharges);
      }
      const data = await BookingsApi.requestCheckIn(bookingId, body);
        await fetchBookings();
        setShowCheckInModal(false);
        setCheckInNotes("");
        setCheckInAdditionalCharges("");
        setSelectedBooking(null);
        
        // Show detailed success message
        const summary = data.data?.booking?.checkInSummary;
        const roomNumber = data.data?.booking?.roomInfo?.roomNumber || "";
        let details = "";
        if (summary) {
          const detailParts = [];
          if (summary.isEarly) detailParts.push("Early check-in");
          if (summary.isLate && summary.lateCheckInFee > 0) {
            detailParts.push(`Late fee: ₱${summary.lateCheckInFee.toFixed(2)}`);
          }
          if (detailParts.length > 0) {
            details = detailParts.join(", ");
          }
        }
        await alerts.checkInSuccess(roomNumber);
        
        // Log detailed info to console
        if (data.data?.booking) {
          console.log("Check-in details:", data.data.booking);
        }
    } catch (error) {
      console.error("Error checking in guest:", error);
      const message = error instanceof Error ? error.message : "Error checking in guest";
      showError("Check-in Failed", message);
    } finally {
      setCheckInSubmitting(false);
    }
  };

  const checkOutBooking = async (bookingId: string) => {
    if (checkOutSubmitting) return;
    setCheckOutSubmitting(true);
    try {
      const body: any = {};
      if (checkOutNotes) body.checkoutNotes = checkOutNotes;
      if (checkOutAdditionalCharges && parseFloat(checkOutAdditionalCharges) > 0) {
        body.additionalCharges = parseFloat(checkOutAdditionalCharges);
      }
      if (roomCondition) body.roomCondition = roomCondition;
      const data = await BookingsApi.requestCheckOut(bookingId, body);
        await fetchBookings();
        setShowCheckOutModal(false);
        setCheckOutNotes("");
        setCheckOutAdditionalCharges("");
        setRoomCondition("good");
        setSelectedBooking(null);
        
        // Show detailed success message
        const summary = data.data?.booking?.checkOutSummary;
        const financial = data.data?.booking?.financialSummary;
        let message = "Guest checked out successfully";
        const details = [];
        
        if (summary) {
          if (summary.isEarlyCheckOut) details.push("Early check-out");
          if (summary.isLateCheckOut && summary.lateCheckOutFee > 0) {
            details.push(`Late fee: ₱${summary.lateCheckOutFee.toFixed(2)}`);
          }
          if (summary.lengthOfStay?.extendedStay > 0) {
            details.push(`Extended stay: ${summary.lengthOfStay.extendedStay} night(s)`);
          }
        }
        
        if (financial && financial.balanceDue > 0) {
          details.push(`Balance due: ₱${financial.balanceDue.toFixed(2)}`);
        }
        
        const roomNumber = data.data?.booking?.roomInfo?.roomNumber || "";
        await alerts.checkOutSuccess(roomNumber);
        
        // Log detailed info to console
        if (data.data?.booking) {
          console.log("Check-out details:", data.data.booking);
          if (financial?.balanceDue > 0) {
            console.warn(`⚠️ Balance due: ₱${financial.balanceDue.toFixed(2)}`);
          }
        }
    } catch (error) {
      console.error("Error checking out guest:", error);
      showError("Check-out Failed", "Error checking out guest");
    } finally {
      setCheckOutSubmitting(false);
    }
  };

  const createSampleRooms = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/rooms/sample`, {
        method: "POST",
        credentials: "include",
      });

      if (response.ok) {
        successAlert({
          title: "Sample rooms created",
          text: "Sample rooms created successfully!",
        });
      } else {
        const error = await response.json();
        errorAlert({
          title: "Failed to create rooms",
          text: error.message || "Failed to create sample rooms",
        });
      }
    } catch (error) {
      console.error("Error creating sample rooms:", error);
      errorAlert({
        title: "Error",
        text: "Error creating sample rooms",
      });
    }
  };

  const editBooking = async (booking: AdminBooking) => {
    try {
      const roomsRes = await fetch(`${API_BASE_URL}/rooms/admin`, { credentials: "include" });
      const roomsJson = await roomsRes.json().catch(() => ({}));
      const rooms = (roomsJson as any).data || [];

      if (!roomsRes.ok || !Array.isArray(rooms) || rooms.length === 0) {
        throw new Error((roomsJson as any).message || "Failed to load rooms for editing");
      }

      const roomOptions = rooms
        .map((r: any) => `<option value="${r._id}">Room ${r.roomNumber} - ${r.roomType} (P${r.price}/night)</option>`)
        .join("");
      const todayInput = formatLocalDateInput(new Date());

      const result = await Swal.fire({
        title: "Edit Reservation",
        width: 700,
        html: `
          <div style="display:grid;gap:12px;text-align:left;">
            <label>Room</label>
            <select id="edit-room" class="swal2-select" style="width:100%;">${roomOptions}</select>
            <label>Guest Name</label>
            <input id="edit-guest" class="swal2-input" pattern="[A-Za-z\s]+" value="${(booking.guestName || booking.user.username || "").replace(/\"/g, "&quot;")}" />
            <label>Contact Number</label>
            <input id="edit-contact" class="swal2-input" inputmode="numeric" pattern="[0-9]*" value="${(booking.contactNumber || "").replace(/\"/g, "&quot;")}" />
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
              <div>
                <label>Check-in Date</label>
                <input id="edit-checkin" type="date" min="${todayInput}" class="swal2-input" value="${formatDateInput(booking.checkInDate)}" />
              </div>
              <div>
                <label>Check-out Date</label>
                <input id="edit-checkout" type="date" min="${todayInput}" class="swal2-input" value="${formatDateInput(booking.checkOutDate)}" />
              </div>
            </div>
            <label>Number of Guests</label>
            <input id="edit-guests" type="number" min="1" class="swal2-input" value="${booking.numberOfGuests}" />
            <label>Special Requests (optional)</label>
            <textarea id="edit-requests" class="swal2-textarea">${(booking.specialRequests || "").replace(/\"/g, "&quot;")}</textarea>
          </div>
        `,
        showCancelButton: true,
        confirmButtonText: "Save Changes",
        didOpen: () => {
          const roomSelect = document.getElementById("edit-room") as HTMLSelectElement | null;
          if (roomSelect) roomSelect.value = booking.room?._id || "";
          const guestInput = document.getElementById("edit-guest") as HTMLInputElement | null;
          if (guestInput) {
            guestInput.value = guestInput.value.replace(/[^A-Za-z\s]+/g, "");
            guestInput.addEventListener("input", (event) => {
              const target = event.target as HTMLInputElement;
              target.value = target.value.replace(/[^A-Za-z\s]+/g, "");
            });
          }
          const contactInput = document.getElementById("edit-contact") as HTMLInputElement | null;
          if (contactInput) {
            contactInput.value = contactInput.value.replace(/\D+/g, "");
            contactInput.addEventListener("input", (event) => {
              const target = event.target as HTMLInputElement;
              target.value = target.value.replace(/\D+/g, "");
            });
          }
        },
        preConfirm: () => {
          const roomId = (document.getElementById("edit-room") as HTMLSelectElement | null)?.value || "";
          const guestNameRaw = (document.getElementById("edit-guest") as HTMLInputElement | null)?.value || "";
          const guestName = guestNameRaw.replace(/[^A-Za-z\s]+/g, "").trim();
          const contactNumberRaw = (document.getElementById("edit-contact") as HTMLInputElement | null)?.value || "";
          const contactNumber = contactNumberRaw.replace(/\D+/g, "").trim();
          const checkInDate = (document.getElementById("edit-checkin") as HTMLInputElement | null)?.value || "";
          const checkOutDate = (document.getElementById("edit-checkout") as HTMLInputElement | null)?.value || "";
          const numberOfGuestsRaw = (document.getElementById("edit-guests") as HTMLInputElement | null)?.value || "1";
          const specialRequests = (document.getElementById("edit-requests") as HTMLTextAreaElement | null)?.value?.trim() || undefined;
          const numberOfGuests = parseInt(numberOfGuestsRaw, 10);

          if (!roomId || !guestName || !contactNumber || !checkInDate || !checkOutDate || !Number.isFinite(numberOfGuests) || numberOfGuests < 1) {
            Swal.showValidationMessage("Please complete all required fields");
            return;
          }

          if (checkInDate < todayInput || checkOutDate < todayInput) {
            Swal.showValidationMessage("Past dates are not allowed");
            return;
          }

          if (checkOutDate <= checkInDate) {
            Swal.showValidationMessage("Check-out date must be after check-in date");
            return;
          }

          return {
            roomId,
            guestName,
            contactNumber,
            checkInDate,
            checkOutDate,
            numberOfGuests,
            specialRequests,
          } as BookingsApi.UpdateBookingPayload;
        },
      });

      if (!result.isConfirmed || !result.value) return;

      await BookingsApi.updateBooking(booking._id, result.value);
      await fetchBookings();
      await showSuccess("Reservation Updated", "Booking details were updated successfully.");
    } catch (error) {
      console.error("Error editing booking:", error);
      showError("Update Failed", error instanceof Error ? error.message : "Failed to update reservation");
    }
  };

  const filteredBookings = bookings.filter(booking => {
    if (filter !== "all" && booking.status !== filter) return false;
    if (userFilter) {
      const name = (booking.guestName || booking.user.username || "").toLowerCase();
      if (!name.includes(userFilter.toLowerCase())) return false;
    }
    return true;
  });

  const updatePaymentStatus = async (bookingId: string, paymentStatus: "pending" | "paid" | "refunded") => {
    if (paymentAction) return;
    try {
      let options: { paymentMethod?: BookingsApi.PaymentMethod; transactionId?: string } | undefined;
      if (paymentStatus === "paid") {
        const bookingForUpdate = bookings.find((b) => b._id === bookingId);
        const defaultMethod = bookingForUpdate?.paymentMethod || "cash";
        const result = await Swal.fire({
          title: "Record payment",
          html: `
            <div style="display:flex;flex-direction:column;gap:12px;text-align:left;">
              <label style="font-size:0.9rem;">Payment method</label>
              <select id="payment-method" class="swal2-select" style="width:100%;">
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank transfer</option>
                <option value="stripe">Stripe</option>
                <option value="other">Other</option>
              </select>
              <label style="font-size:0.9rem;">Transaction reference (optional)</label>
              <input id="payment-transaction" class="swal2-input" placeholder="e.g. receipt #, bank ref" />
            </div>
          `,
          focusConfirm: false,
          showCancelButton: true,
          didOpen: () => {
            const select = document.getElementById("payment-method") as HTMLSelectElement | null;
            if (select) select.value = defaultMethod;
          },
          preConfirm: () => {
            const methodEl = document.getElementById("payment-method") as HTMLSelectElement | null;
            const txEl = document.getElementById("payment-transaction") as HTMLInputElement | null;
            const paymentMethod = (methodEl?.value || "other") as BookingsApi.PaymentMethod;
            const transactionId = txEl?.value?.trim();
            return {
              paymentMethod,
              transactionId: transactionId || undefined,
            };
          },
        });

        if (result.isDismissed) return;
        options = result.value;
      }

      setPaymentAction({ bookingId, status: paymentStatus });
      await BookingsApi.updatePayment(bookingId, paymentStatus as BookingsApi.PaymentStatus, options);
        await fetchBookings();
        if (selectedBooking && selectedBooking._id === bookingId) {
          setSelectedBooking({
            ...selectedBooking,
            paymentStatus,
            paymentMethod: options?.paymentMethod ?? selectedBooking.paymentMethod,
            transactionId: options?.transactionId ?? selectedBooking.transactionId,
            paymentDate: paymentStatus === "paid" ? new Date().toISOString() : selectedBooking.paymentDate,
          });
        }
        
        // Show appropriate SweetAlert based on payment status
        const statusLabel = paymentStatus.charAt(0).toUpperCase() + paymentStatus.slice(1);
        await showSuccess("Payment Updated", `Payment status changed to ${statusLabel}.`);
    } catch (error) {
      console.error("Error updating payment status:", error);
      showError("Update Failed", "Error updating payment status");
    } finally {
      setPaymentAction(null);
    }
  };

  const approveCancel = async (bookingId: string) => {
    const isConfirmed = await confirmDialog({
      title: "Approve cancellation?",
      text: "This will cancel the booking and notify the user.",
      confirmText: "Yes, approve",
      cancelText: "No, keep booking",
      icon: "warning",
    });

    if (!isConfirmed) {
      return;
    }

    try {
      await BookingsApi.approveCancel(bookingId);
        notify('Cancellation approved', 'success');
        fetchBookings();
    } catch (e) {
      notify('Error approving cancellation', 'error');
    }
  };

  const declineCancel = async (bookingId: string) => {
    const result = await Swal.fire({
      icon: "warning",
      title: "Decline cancellation?",
      text: "The booking will remain active. You can optionally add a note for the user.",
      input: "textarea",
      inputLabel: "Note to user (optional)",
      inputPlaceholder: "Explain why the cancellation was declined...",
      showCancelButton: true,
      confirmButtonText: "Yes, decline",
      cancelButtonText: "Back",
      focusCancel: true,
    });

    if (!result.isConfirmed) {
      return;
    }

    const noteValue = typeof result.value === "string" ? result.value.trim() : "";
    const note = noteValue.length > 0 ? noteValue : undefined;

    try {
      await BookingsApi.declineCancel(bookingId, note);
        notify('Cancellation declined', 'success');
        fetchBookings();
    } catch (e) {
      notify('Error declining cancellation', 'error');
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString();
  };

  const formatPendingDuration = (minutes: number) => {
    if (minutes < 60) return `${minutes}m`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  };

  const handleCreateWalkInBooking = async (data: {
    roomId: string;
    guestName: string;
    contactNumber: string;
    checkInDate: string;
    checkOutDate: string;
    numberOfGuests: number;
    specialRequests?: string;
  }) => {
    try {
      await BookingsApi.createBooking(data);
      notify("Walk-in booking created successfully", "success");
      setShowWalkInModal(false);
      await fetchBookings();
    } catch (error) {
      console.error("Error creating walk-in booking:", error);
      const message = error instanceof Error ? error.message : "Failed to create booking";
      notify(message, "error");
      throw error; // Re-throw so the modal knows it failed
    }
  };

  if (loading) {
    return (
      <AdminLayout pageTitle="Bookings">
        <div className="loading">Loading bookings...</div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout pageTitle="Bookings">
      <div className="bookings-content bookings-page">
        <div className="bookings-header bookings-header--elevated">
          <div className="bookings-title-wrap">
            <p className="bookings-eyebrow">Operations</p>
            <h3>
              All Bookings <span className="bookings-count">({filteredBookings.length})</span>
            </h3>
          </div>
        </div>
        <div className="bookings-toolbar">
          <div className="filter-buttons">
            <button 
              className={filter === "all" ? "filter-btn active" : "filter-btn"}
              onClick={() => setFilter("all")}
            >
              All
            </button>
            <button 
              className={filter === "pending" ? "filter-btn active" : "filter-btn"}
              onClick={() => setFilter("pending")}
            >
              Pending
            </button>
            <button 
              className={filter === "confirmed" ? "filter-btn active" : "filter-btn"}
              onClick={() => setFilter("confirmed")}
            >
              Confirmed
            </button>
            <button 
              className={filter === "checked-in" ? "filter-btn active" : "filter-btn"}
              onClick={() => setFilter("checked-in")}
            >
              Checked-in
            </button>
            <button 
              className={filter === "checked-out" ? "filter-btn active" : "filter-btn"}
              onClick={() => setFilter("checked-out")}
            >
              Checked-out
            </button>
            <button 
              className={filter === "cancelled" ? "filter-btn active" : "filter-btn"}
              onClick={() => setFilter("cancelled")}
            >
              Cancelled
            </button>
          </div>
          <button
            className="admin-button primary bookings-primary-action"
            onClick={() => setShowWalkInModal(true)}
          >
            + Walk-in Booking
          </button>
        </div>

        <AdminTableContainer>
          <table className="bookings-table bookings-table--lux">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Guest</th>
                <th>Room</th>
                <th>Check-in</th>
                <th>Check-out</th>
                <th>Guests</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredBookings.map((booking) => (
                <tr key={booking._id}>
                  <td>
                    <span className="booking-reference">
                      {getBookingReference(booking)}
                    </span>
                  </td>
                  <td>
                    <div className="guest-info">
                      <div className="guest-name">
                        {booking.guestName || booking.user.username}
                      </div>
                      {booking.contactNumber && (
                        <div className="guest-contact">
                          {booking.contactNumber}
                        </div>
                      )}
                    </div>
                  </td>
                  <td>
                    <div className="room-info">
                      <div className="room-number">{booking.room?.roomNumber || "Deleted Room"}</div>
                      <div className="room-type">{booking.room?.roomType || "N/A"}</div>
                    </div>
                  </td>
                  <td>{formatDate(booking.checkInDate)}</td>
                  <td>{formatDate(booking.checkOutDate)}</td>
                  <td>{booking.numberOfGuests}</td>
                  <td>₱{booking.totalAmount}</td>
                  <td>
                    <div className="status-cell">
                      <span 
                        className="status-badge"
                        style={{ backgroundColor: getBookingStatusColor(booking.status) }}
                      >
                        {booking.status.replace("-", " ").toUpperCase()}
                      </span>
                      {booking.status === "pending" && (booking.pendingDurationMinutes != null || booking.pendingExpiresInMinutes != null) && (
                        <div className="pending-duration" style={{ fontSize: '0.75rem', color: 'var(--text-muted, #64748b)', marginTop: 4 }}>
                          Pending {booking.pendingDurationMinutes != null ? `for ${formatPendingDuration(booking.pendingDurationMinutes)}` : ''}
                          {booking.pendingExpiresInMinutes != null && (
                            <span style={{ display: 'block' }}>
                              {booking.pendingExpiresInMinutes === 0 ? 'Expired' : `Expires in ${formatPendingDuration(booking.pendingExpiresInMinutes)}`}
                            </span>
                          )}
                        </div>
                      )}
                      {booking.cancellationRequested && (
                        <span className="status-badge" style={{ background: '#fef3c7', color: '#92400e', marginLeft: 6 }}>
                          Cancel Requested
                        </span>
                      )}
                    </div>
                  </td>
                  <td>
                    <div className="action-buttons">
                      {(booking.status === "pending" || booking.cancellationRequested) && (
                        <>
                          {booking.status === "pending" && (
                            <>
                              <button 
                                className="btn-accept"
                                onClick={() => {
                                  setSelectedBooking(booking);
                                  setShowModal(true);
                                }}
                              >
                                Accept
                              </button>
                              <button 
                                className="btn-decline"
                                onClick={() => updateBookingStatus(booking._id, "cancelled")}
                              >
                                Decline
                              </button>
                            </>
                          )}
                          {booking.cancellationRequested && (
                            <>
                              <button className="btn-warning" onClick={() => approveCancel(booking._id)}>Approve Cancel</button>
                              <button className="btn-decline" onClick={() => declineCancel(booking._id)}>Decline Cancel</button>
                            </>
                          )}
                        </>
                      )}
                      {booking.status === "confirmed" && (
                        <button
                          className="btn-view"
                          onClick={() => editBooking(booking)}
                        >
                          Edit
                        </button>
                      )}
                      {booking.status === "pending" && (
                        <button
                          className="btn-view"
                          onClick={() => editBooking(booking)}
                        >
                          Edit
                        </button>
                      )}
                      {booking.status === "confirmed" && (
                        <button 
                          className="btn-checkin"
                          onClick={() => {
                            setSelectedBooking(booking);
                            setShowCheckInModal(true);
                          }}
                        >
                          Check-in
                        </button>
                      )}
                      {booking.status === "checked-in" && (
                        <button 
                          className="btn-checkout"
                          onClick={() => {
                            setSelectedBooking(booking);
                            setShowCheckOutModal(true);
                          }}
                        >
                          Check-out
                        </button>
                      )}
                      <button 
                        className="btn-view"
                        onClick={() => {
                          setSelectedBooking(booking);
                          setShowModal(true);
                        }}
                      >
                        View
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </AdminTableContainer>

        {filteredBookings.length === 0 && (
          <div className="no-bookings">
            <p>No bookings found for the selected filter.</p>
          </div>
        )}
      </div>

      {/* Modal for booking details and status updates */}
      {showModal && selectedBooking && (
        <BookingDetailsModal
          booking={selectedBooking}
          formatDate={formatDate}
          adminNotes={adminNotes}
          setAdminNotes={setAdminNotes}
          updatePaymentStatus={updatePaymentStatus}
          isPaymentUpdating={!!paymentAction && paymentAction.bookingId === selectedBooking._id}
          paymentUpdatingStatus={paymentAction?.bookingId === selectedBooking._id ? paymentAction.status : null}
          updateBookingStatus={updateBookingStatus}
          onClose={() => {
            setShowModal(false);
            setSelectedBooking(null);
            setAdminNotes("");
          }}
        />
      )}

      {/* Check-in Modal */}
      {showCheckInModal && selectedBooking && (
        <CheckInModal
          booking={selectedBooking}
          formatDate={formatDate}
          paymentStatus={selectedBooking.paymentStatus}
          updatePaymentStatus={updatePaymentStatus}
          isPaymentUpdating={!!paymentAction && paymentAction.bookingId === selectedBooking._id}
          paymentUpdatingStatus={paymentAction?.bookingId === selectedBooking._id ? paymentAction.status : null}
          checkInNotes={checkInNotes}
          setCheckInNotes={setCheckInNotes}
          checkInAdditionalCharges={checkInAdditionalCharges}
          setCheckInAdditionalCharges={setCheckInAdditionalCharges}
          isSubmitting={checkInSubmitting}
          onConfirm={() => checkInBooking(selectedBooking._id)}
          onClose={() => {
            setShowCheckInModal(false);
            setSelectedBooking(null);
            setCheckInNotes("");
            setCheckInAdditionalCharges("");
          }}
        />
      )}

      {/* Check-out Modal */}
      {showCheckOutModal && selectedBooking && (
        <CheckOutModal
          booking={selectedBooking}
          formatDate={formatDate}
          roomCondition={roomCondition}
          setRoomCondition={setRoomCondition}
          checkOutNotes={checkOutNotes}
          setCheckOutNotes={setCheckOutNotes}
          checkOutAdditionalCharges={checkOutAdditionalCharges}
          setCheckOutAdditionalCharges={setCheckOutAdditionalCharges}
          isSubmitting={checkOutSubmitting}
          onConfirm={() => checkOutBooking(selectedBooking._id)}
          onClose={() => {
            setShowCheckOutModal(false);
            setSelectedBooking(null);
            setCheckOutNotes("");
            setCheckOutAdditionalCharges("");
            setRoomCondition("good");
          }}
        />
      )}

      {/* Walk-in Booking Modal */}
      {showWalkInModal && (
        <WalkInBookingModal
          onSubmit={handleCreateWalkInBooking}
          onClose={() => setShowWalkInModal(false)}
        />
      )}
    </AdminLayout>
  );
}

export default Bookings;
