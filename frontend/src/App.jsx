import React, { useEffect, useState } from "react";

const apiBase = "http://127.0.0.1:8000";

async function apiRequest(path, options = {}) {
  options = { ...options };
  options.headers = options.headers ? { ...options.headers } : {};
  const authToken = localStorage.getItem("authToken");
  if (authToken) {
    options.headers.Authorization = `Bearer ${authToken}`;
  }

  const response = await fetch(`${apiBase}${path}`, options);
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || response.statusText);
  }
  return response.json();
}

function App() {
  const [signedIn, setSignedIn] = useState(false);
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [status, setStatus] = useState("");

  const [bookings, setBookings] = useState([]);
  const [filters, setFilters] = useState({ date: "", paymentStatus: "All", vehicleType: "All" });
  const [showDailyServices, setShowDailyServices] = useState(false);
  const [dashboard, setDashboard] = useState({ total_bookings: 0, total_paid: 0, total_pending: 0 });
  const [formData, setFormData] = useState({
    date: "",
    customer_name: "",
    vehicle_type: "car",
    address: "",
    phone: "",
    amount: "",
    payment_status: "Pending",
  });
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem("authToken");
    if (token) {
      setSignedIn(true);
      loadBookings();
      loadDashboard();
    }
  }, []);

  async function handleSignIn() {
    if (!loginUsername.trim() || !loginPassword) return;
    try {
      const result = await apiRequest("/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: loginUsername, password: loginPassword }),
      });
      localStorage.setItem("authToken", result.access_token);
      setSignedIn(true);
      setLoginUsername("");
      setLoginPassword("");
      setStatus("Signed in successfully");
      loadBookings();
      loadDashboard();
    } catch (error) {
      setStatus(`Sign in failed: ${error.message}`);
    }
  }

  function handleSignOut() {
    localStorage.removeItem("authToken");
    setSignedIn(false);
    setBookings([]);
    setDashboard({ total_bookings: 0, total_paid: 0, total_pending: 0 });
    setStatus("Signed out");
    setFormData({
      date: "",
      customer_name: "",
      vehicle_type: "car",
      address: "",
      phone: "",
      amount: "",
      payment_status: "Pending",
    });
    setEditingId(null);
  }

  async function loadBookings() {
    try {
      const result = await apiRequest("/bookings");
      setBookings(result.bookings || []);
    } catch (error) {
      setStatus(`Failed to load bookings: ${error.message}`);
    }
  }

  async function loadDashboard() {
    try {
      const result = await apiRequest("/dashboard");
      setDashboard(result);
    } catch (error) {
      console.error("Failed to load dashboard:", error);
    }
  }

  const filteredBookings = bookings.filter((booking) => {
    if (filters.date && booking.date !== filters.date) return false;
    if (filters.paymentStatus !== "All" && booking.payment_status !== filters.paymentStatus) return false;
    if (filters.vehicleType !== "All" && booking.vehicle_type !== filters.vehicleType) return false;
    return true;
  });

  const customers = Object.values(
    bookings.reduce((map, booking) => {
      const key = booking.customer_name.trim().toLowerCase();
      if (!map[key]) {
        map[key] = {
          customer_name: booking.customer_name,
          phone: booking.phone,
          address: booking.address,
          total_bookings: 0,
          last_booking: booking.date,
        };
      }
      map[key].total_bookings += 1;
      if (booking.date > map[key].last_booking) {
        map[key].last_booking = booking.date;
      }
      return map;
    }, {})
  ).sort((a, b) => a.customer_name.localeCompare(b.customer_name));

  const servicesByDate = bookings.reduce((groups, booking) => {
    const dateKey = booking.date || "Unknown";
    groups[dateKey] = groups[dateKey] || [];
    groups[dateKey].push(booking);
    return groups;
  }, {});

  const sortedServiceDates = Object.keys(servicesByDate).sort((a, b) => b.localeCompare(a));

  async function handleSubmit(event) {
    event.preventDefault();
    if (!formData.date || !formData.customer_name || !formData.address || !formData.phone || !formData.amount) {
      setStatus("Please fill all fields.");
      return;
    }

    try {
      if (editingId) {
        await apiRequest(`/bookings/${editingId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(formData),
        });
        setStatus("Booking updated.");
      } else {
        await apiRequest("/bookings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(formData),
        });
        setStatus("Booking created.");
      }
      setFormData({
        date: "",
        customer_name: "",
        vehicle_type: "car",
        address: "",
        phone: "",
        amount: "",
        payment_status: "Pending",
      });
      setEditingId(null);
      loadBookings();
      loadDashboard();
    } catch (error) {
      setStatus(`Error: ${error.message}`);
    }
  }

  async function handleDelete(id) {
    try {
      await apiRequest(`/bookings/${id}`, { method: "DELETE" });
      setStatus("Booking deleted.");
      loadBookings();
      loadDashboard();
    } catch (error) {
      setStatus(`Error: ${error.message}`);
    }
  }

  async function handleMarkPaid(booking) {
    try {
      await apiRequest(`/bookings/${booking.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: booking.date,
          customer_name: booking.customer_name,
          vehicle_type: booking.vehicle_type,
          address: booking.address,
          phone: booking.phone,
          amount: booking.amount,
          payment_status: "Paid",
        }),
      });
      setStatus(`Payment marked paid for ${booking.customer_name}.`);
      loadBookings();
      loadDashboard();
    } catch (error) {
      setStatus(`Error updating payment status: ${error.message}`);
    }
  }

  function handleEdit(booking) {
    setEditingId(booking.id);
    setFormData({
      date: booking.date,
      customer_name: booking.customer_name,
      vehicle_type: booking.vehicle_type,
      address: booking.address,
      phone: booking.phone,
      amount: booking.amount,
      payment_status: booking.payment_status,
    });
    setStatus("Editing booking.");
  }

  if (!signedIn) {
    return (
      <div className="app-shell">
        <header className="app-header auth-header">
          <div>
            <h1>Car Wash Management</h1>
            <p className="welcome-message">Manage your car wash bookings</p>
          </div>
          <div className="auth-panel">
            <input
              type="text"
              value={loginUsername}
              onChange={(e) => setLoginUsername(e.target.value)}
              placeholder="Username"
            />
            <input
              type="password"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              placeholder="Password"
            />
            <button onClick={handleSignIn} disabled={!loginUsername.trim() || !loginPassword}>
              Sign In
            </button>
          </div>
        </header>
        <footer className="app-footer">
          <span>{status || "Please sign in."}</span>
        </footer>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>Piston Club Car/Bike Wash</h1>
          <p className="welcome-message">Manage your car wash bookings</p>
        </div>
        <div className="auth-controls">
          <button onClick={handleSignOut}>Sign Out</button>
        </div>
      </header>

      <main className="page-grid">
        <section className="panel dashboard">
          <h2>Dashboard</h2>
          <div className="stat-row">
            <div className="stat-card">
              <span className="stat-label">Total Bookings</span>
              <span className="stat-value">{dashboard.total_bookings}</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Total Amount Received</span>
              <span className="stat-value">₹{dashboard.total_paid.toFixed(2)}</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Pending</span>
              <span className="stat-value">₹{dashboard.total_pending.toFixed(2)}</span>
            </div>
          </div>
        </section>

        <section className="panel filters-section">
          <h2>Booking Filters</h2>
          <div className="filters-grid">
            <div>
              <label>Date</label>
              <input
                type="date"
                value={filters.date}
                onChange={(e) => setFilters({ ...filters, date: e.target.value })}
              />
            </div>
            <div>
              <label>Payment Status</label>
              <select
                value={filters.paymentStatus}
                onChange={(e) => setFilters({ ...filters, paymentStatus: e.target.value })}
              >
                <option value="All">All</option>
                <option value="Paid">Paid</option>
                <option value="Pending">Pending</option>
              </select>
            </div>
            <div>
              <label>Vehicle Type</label>
              <select
                value={filters.vehicleType}
                onChange={(e) => setFilters({ ...filters, vehicleType: e.target.value })}
              >
                <option value="All">All</option>
                <option value="car">Car</option>
                <option value="bike">Bike</option>
              </select>
            </div>
            <div className="filter-actions">
              <label>&nbsp;</label>
              <button
                type="button"
                className="secondary"
                onClick={() => setFilters({ date: "", paymentStatus: "All", vehicleType: "All" })}
              >
                Reset filters
              </button>
            </div>
          </div>
          <p className="filter-note">
            Showing {filteredBookings.length} of {bookings.length} bookings
          </p>
        </section>

        <section className="panel">
          <h2>{editingId ? "Edit Booking" : "New Booking"}</h2>
          <form onSubmit={handleSubmit}>
            <label>Date</label>
            <input
              type="date"
              value={formData.date}
              onChange={(e) => setFormData({ ...formData, date: e.target.value })}
            />

            <label>Customer Name</label>
            <input
              type="text"
              value={formData.customer_name}
              onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
              placeholder="Enter customer name"
            />

            <label>Vehicle Type</label>
            <select
              value={formData.vehicle_type}
              onChange={(e) => setFormData({ ...formData, vehicle_type: e.target.value })}
            >
              <option value="car">Car</option>
              <option value="bike">Bike</option>
            </select>

            <label>Address</label>
            <input
              type="text"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              placeholder="Enter address"
            />

            <label>Phone Number</label>
            <input
              type="tel"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              placeholder="Enter phone number"
            />

            <label>Amount</label>
            <input
              type="number"
              value={formData.amount}
              onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
              placeholder="Enter amount"
              step="0.01"
            />

            <label>Payment Status</label>
            <select
              value={formData.payment_status}
              onChange={(e) => setFormData({ ...formData, payment_status: e.target.value })}
            >
              <option value="Pending">Pending</option>
              <option value="Paid">Paid</option>
            </select>

            <button type="submit">{editingId ? "Update Booking" : "Create Booking"}</button>
            {editingId && (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setEditingId(null);
                  setFormData({
                    date: "",
                    customer_name: "",
                    vehicle_type: "car",
                    address: "",
                    phone: "",
                    amount: "",
                    payment_status: "Pending",
                  });
                }}
              >
                Cancel
              </button>
            )}
          </form>
        </section>

        <section className="panel bookings-section">
          <h2>Bookings</h2>
          <div className="bookings-table">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>Vehicle</th>
                  <th>Address</th>
                  <th>Phone</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredBookings.length === 0 ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: "center" }}>
                      No bookings match the filters
                    </td>
                  </tr>
                ) : (
                  filteredBookings.map((booking) => (
                    <tr key={booking.id}>
                      <td>{booking.date}</td>
                      <td>{booking.customer_name}</td>
                      <td>{booking.vehicle_type}</td>
                      <td>{booking.address}</td>
                      <td>{booking.phone}</td>
                      <td>₹{booking.amount}</td>
                      <td className={booking.payment_status === "Paid" ? "status-paid" : "status-pending"}>
                        {booking.payment_status}
                      </td>
                      <td>
                        <button className="action-btn edit" onClick={() => handleEdit(booking)}>
                          Edit
                        </button>
                        {booking.payment_status === "Pending" && (
                          <button className="action-btn secondary" onClick={() => handleMarkPaid(booking)}>
                            Mark Paid
                          </button>
                        )}
                        <button className="action-btn delete" onClick={() => handleDelete(booking.id)}>
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel customers-section">
          <h2>Customer List ({customers.length})</h2>
          <div className="bookings-table">
            <table>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Phone</th>
                  <th>Address</th>
                  <th>Bookings</th>
                  <th>Last Booking</th>
                </tr>
              </thead>
              <tbody>
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan="5" style={{ textAlign: "center" }}>
                      No customers yet
                    </td>
                  </tr>
                ) : (
                  customers.map((customer) => (
                    <tr key={customer.customer_name}>
                      <td>{customer.customer_name}</td>
                      <td>{customer.phone}</td>
                      <td>{customer.address}</td>
                      <td>{customer.total_bookings}</td>
                      <td>{customer.last_booking}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel daily-services-section">
          <div className="daily-services-header">
            <h2>Services by Day</h2>
            <button
              type="button"
              className="secondary"
              onClick={() => setShowDailyServices(!showDailyServices)}
            >
              {showDailyServices ? "Hide" : "Show"} daily services
            </button>
          </div>

          {showDailyServices ? (
            sortedServiceDates.length === 0 ? (
              <p>No services recorded yet.</p>
            ) : (
              sortedServiceDates.map((date) => (
                <div className="service-day" key={date}>
                  <div className="service-day-title">
                    <strong>{date}</strong>
                    <span>{servicesByDate[date].length} service{servicesByDate[date].length === 1 ? "" : "s"}</span>
                  </div>
                  <div className="bookings-table">
                    <table>
                      <thead>
                        <tr>
                          <th>Customer</th>
                          <th>Vehicle</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Phone</th>
                        </tr>
                      </thead>
                      <tbody>
                        {servicesByDate[date].map((booking) => (
                          <tr key={`${date}-${booking.id}`}>
                            <td>{booking.customer_name}</td>
                            <td>{booking.vehicle_type}</td>
                            <td>₹{booking.amount}</td>
                            <td className={booking.payment_status === "Paid" ? "status-paid" : "status-pending"}>
                              {booking.payment_status}
                            </td>
                            <td>{booking.phone}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))
            )
          ) : (
            <p className="filter-note">Toggle the daily services view to review the services performed each day.</p>
          )}
        </section>
      </main>

      <footer className="app-footer">
        <span>{status || "Ready"}</span>
      </footer>
    </div>
  );
}

export default App;
