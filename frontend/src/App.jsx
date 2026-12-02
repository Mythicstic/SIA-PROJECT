import { useEffect, useState } from "react";
import { api } from "./api.js";
import NetworkBackground from "./NetworkBackground.jsx";

const isStaging = window.location.hostname.includes("-dev.");

const statusLabels = {
  available: "Vacant",
  occupied: "Occupied",
  cleaning: "For Cleaning",
  maintenance: "Maintenance",
};

const statIcons = {
  total: "🛏️",
  available: "✓",
  occupied: "👤",
  cleaning: "🧹",
  maintenance: "🛠️",
};

const ADMISSIONS_PER_PAGE = 10;

const EMPTY_WARD_FORM = {
  ward_name: "",
  ward_type: "",
  floor_number: "",
  description: "",
  nurse_username: "",
  nurse_full_name: "",
  nurse_password: "",
};

function StatCard({ label, value, type }) {
  return (
    <div className={`stat-card stat-${type}`}>
      <p>{label}</p>
      <div className="stat-value-row">
        <span className="stat-icon" aria-hidden="true">
          {statIcons[type]}
        </span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

const STATUS_ORDER = ["available", "occupied", "cleaning", "maintenance"];

const STATUS_COLORS = {
  available: "#16a36a",
  occupied: "#e05252",
  cleaning: "#d99a24",
  maintenance: "#7b61a8",
};

function BedOverview({ beds, wards }) {
  const total = beds.length;
  const counts = {};
  STATUS_ORDER.forEach((s) => {
    counts[s] = beds.filter((b) => b.status === s).length;
  });

  const circumference = 2 * Math.PI * 52;
  const occupiedPct =
    total === 0 ? 0 : Math.round((counts.occupied / total) * 100);

  let offset = 0;
  const segments = STATUS_ORDER.map((status) => {
    const len = total === 0 ? 0 : (counts[status] / total) * circumference;
    const segment = {
      status,
      dash: len > 2 ? len - 2 : len,
      offset,
    };
    offset += len;
    return segment;
  });

  return (
    <section className="bed-overview">
      <div className="bed-overview-head">
        <h3>Bed overview</h3>
        <span>Updates every 10 seconds</span>
      </div>

      {total === 0 ? (
        <p className="empty-state">No beds to show yet.</p>
      ) : (
        <div className="bed-overview-body">
          <div className="overview-donut">
            <svg
              viewBox="0 0 140 140"
              role="img"
              aria-label={`${total} beds: ${counts.available} vacant, ${counts.occupied} occupied, ${counts.cleaning} for cleaning, ${counts.maintenance} in maintenance`}
            >
              <g transform="rotate(-90 70 70)" fill="none" strokeWidth="18">
                {segments.map((seg) =>
                  seg.dash > 0 ? (
                    <circle
                      key={seg.status}
                      cx="70"
                      cy="70"
                      r="52"
                      stroke={STATUS_COLORS[seg.status]}
                      strokeDasharray={`${seg.dash} ${circumference}`}
                      strokeDashoffset={-seg.offset}
                    />
                  ) : null,
                )}
              </g>
              <text x="70" y="68" textAnchor="middle" className="donut-value">
                {occupiedPct}%
              </text>
              <text x="70" y="86" textAnchor="middle" className="donut-label">
                occupied
              </text>
            </svg>

            <div className="overview-legend">
              {STATUS_ORDER.map((status) => (
                <span key={status}>
                  <i style={{ background: STATUS_COLORS[status] }} />
                  {statusLabels[status]} {counts[status]}
                </span>
              ))}
            </div>
          </div>

          <div className="overview-wards">
            {wards.map((ward) => {
              const wardBeds = beds.filter(
                (b) => Number(b.ward_id) === Number(ward.id),
              );
              const vacant = wardBeds.filter(
                (b) => b.status === "available",
              ).length;

              return (
                <div key={ward.id}>
                  <div className="overview-ward-row">
                    <strong>{ward.ward_name}</strong>
                    <span>
                      {vacant} vacant of {wardBeds.length}
                    </span>
                  </div>

                  <div className="overview-bar">
                    {wardBeds.length === 0 ? (
                      <div className="overview-bar-empty" />
                    ) : (
                      STATUS_ORDER.map((status) => {
                        const n = wardBeds.filter(
                          (b) => b.status === status,
                        ).length;
                        return n > 0 ? (
                          <div
                            key={status}
                            title={`${statusLabels[status]}: ${n}`}
                            style={{
                              flex: n,
                              background: STATUS_COLORS[status],
                            }}
                          />
                        ) : null;
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

export default function App() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("kamaLuminaUser")) || null;
    } catch {
      return null;
    }
  });

  const [lastUpdated, setLastUpdated] = useState(null);
  const [activityLogs, setActivityLogs] = useState([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState("");
  const [beds, setBeds] = useState([]);
  const [wards, setWards] = useState([]);
  const [selectedWard, setSelectedWard] = useState("all");
  const [confirmAction, setConfirmAction] = useState(null);

  const [admissions, setAdmissions] = useState([]);
  const [currentPage, setCurrentPage] = useState("dashboard");
  const [searchAdmission, setSearchAdmission] = useState("");
  const [admissionError, setAdmissionError] = useState("");
  const [admissionLoading, setAdmissionLoading] = useState(false);
  const [addedAdmission, setAddedAdmission] = useState(null);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showAdmissionForm, setShowAdmissionForm] = useState(false);
  const [dischargingId, setDischargingId] = useState(null);
  const [updatingBedId, setUpdatingBedId] = useState(null);

  const [newAdmission, setNewAdmission] = useState({
    patient_name: "",
    patient_age: "",
    patient_gender: "",
    bed_id: "",
  });

  const [showBedForm, setShowBedForm] = useState(false);
  const [bedLoading, setBedLoading] = useState(false);
  const [bedError, setBedError] = useState("");
  const [addedBed, setAddedBed] = useState(null);
  const [editingBed, setEditingBed] = useState(null);
  const [editBedNumber, setEditBedNumber] = useState("");
  const [editBedWard, setEditBedWard] = useState("");
  const [editBedLoading, setEditBedLoading] = useState(false);
  const [editBedError, setEditBedError] = useState("");

  const [showWardForm, setShowWardForm] = useState(false);
  const [editingWard, setEditingWard] = useState(null);
  const [wardForm, setWardForm] = useState(EMPTY_WARD_FORM);
  const [wardLoading, setWardLoading] = useState(false);
  const [wardError, setWardError] = useState("");
  const [wardNotice, setWardNotice] = useState("");

  const [deletingBedId, setDeletingBedId] = useState(null);
  const [deletingWardId, setDeletingWardId] = useState(null);
  const [bedNotice, setBedNotice] = useState("");

  const [editingAdmission, setEditingAdmission] = useState(null);
  const [editAdmissionForm, setEditAdmissionForm] = useState({
    patient_name: "",
    patient_age: "",
    patient_gender: "",
  });
  const [editAdmissionLoading, setEditAdmissionLoading] = useState(false);
  const [admissionNotice, setAdmissionNotice] = useState("");
  const [deletingAdmissionId, setDeletingAdmissionId] = useState(null);
  const [admissionPage, setAdmissionPage] = useState(1);

  const [transferringAdmission, setTransferringAdmission] = useState(null);
  const [transferBedId, setTransferBedId] = useState("");
  const [transferLoading, setTransferLoading] = useState(false);

  const [newBed, setNewBed] = useState({
    ward_id: "",
    bed_number: "",
    status: "available",
  });

  async function handleLogin(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = await api.post("login.php", {
        username,
        password,
      });

      localStorage.setItem("kamaLuminaUser", JSON.stringify(result.user));
      setUser(result.user);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadDashboard(showLoading = false) {
    if (showLoading) setRefreshing(true);

    try {
      const [bedData, wardData] = await Promise.all([
        api.get("beds.php"),
        api.get("wards.php"),
      ]);

      setBeds(bedData);
      setWards(wardData);
      setLastUpdated(new Date());
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setRefreshing(false);
    }
  }

  async function loadActivityLogs() {
    setActivityLoading(true);
    setActivityError("");

    try {
      const data = await api.get("activity_logs.php");
      setActivityLogs(data.activity_logs || []);
    } catch (e) {
      setActivityError(e.message);
    } finally {
      setActivityLoading(false);
    }
  }

  async function loadAdmissions() {
    setAdmissionLoading(true);
    setAdmissionError("");

    try {
      const data = await api.get("admissions.php");
      setAdmissions(data);
    } catch (e) {
      setAdmissionError(e.message);
    } finally {
      setAdmissionLoading(false);
    }
  }

  async function handleCreateAdmission(e) {
    e.preventDefault();
    setAdmissionError("");
    setAddedAdmission(null);
    setAdmissionLoading(true);

    const submitted = { ...newAdmission };
    const selectedBed = beds.find(
      (bed) => Number(bed.id) === Number(submitted.bed_id),
    );

    try {
      const result = await api.post("admissions.php", {
        patient_name: submitted.patient_name,
        patient_age: Number(submitted.patient_age),
        patient_gender: submitted.patient_gender.toLowerCase(),
        bed_id: Number(submitted.bed_id),
      });

      setAddedAdmission({
        admission_id: result.admission_id,
        patient_name: submitted.patient_name.trim(),
        patient_age: submitted.patient_age,
        patient_gender: submitted.patient_gender,
        bed_number: selectedBed?.bed_number || "—",
        ward_name: selectedBed?.ward_name || "—",
      });

      setNewAdmission({
        patient_name: "",
        patient_age: "",
        patient_gender: "",
        bed_id: "",
      });

      setShowAdmissionForm(false);
      await loadAdmissions();
      await loadDashboard();
    } catch (e) {
      setAdmissionError(e.message);
    } finally {
      setAdmissionLoading(false);
    }
  }

  async function handleDischarge(admission) {
    const confirmed = window.confirm(
      `Discharge ${admission.patient_name}? Their bed will be marked For Cleaning.`,
    );

    if (!confirmed) return;

    setAdmissionError("");
    setDischargingId(admission.id);

    try {
      await api.put(`admissions.php?id=${admission.id}`, {
        action: "discharge",
      });

      await Promise.all([loadAdmissions(), loadDashboard()]);
    } catch (e) {
      setAdmissionError(e.message);
    } finally {
      setDischargingId(null);
    }
  }

  function handleBedStatusChange(bed, newStatus) {
    openConfirmAction({
      type: "bed-status",
      bed,
      newStatus,
      title:
        newStatus === "maintenance"
          ? "Mark this bed for maintenance?"
          : "Return this bed to available?",
      message:
        newStatus === "maintenance"
          ? `Are you sure you want to mark bed ${bed.bed_number} for maintenance?`
          : `Are you sure you want to return bed ${bed.bed_number} to available?`,
      warning:
        newStatus === "available"
          ? "Make sure this bed is ready for use."
          : "This bed will no longer be available for admission.",
      confirmLabel:
        newStatus === "maintenance"
          ? "Yes, mark for maintenance"
          : "Yes, set available",
    });
  }

  function previewNextBed(wardId) {
    if (!wardId) return "Select a ward first";

    const ward = wards.find((w) => Number(w.id) === Number(wardId));
    let max = 0;
    let prefix = "";
    let width = 2;

    bedsForWard(wardId).forEach((b) => {
      const m = String(b.bed_number).match(/^(.*?)(\d+)$/);
      if (m && Number(m[2]) >= max) {
        max = Number(m[2]);
        prefix = m[1];
        width = Math.max(2, m[2].length);
      }
    });

    if (prefix === "" && max === 0) {
      prefix = (ward?.ward_name?.[0] || "B").toUpperCase() + "-";
    }

    return prefix + String(max + 1).padStart(width, "0");
  }

  async function handleCreateBed(e) {
    e.preventDefault();
    setBedError("");
    setAddedBed(null);
    setBedLoading(true);

    const selectedWardRow = wards.find(
      (ward) => Number(ward.id) === Number(newBed.ward_id),
    );

    const initialStatus = newBed.status;

    try {
      const result = await api.post("beds.php", {
        ward_id: Number(newBed.ward_id),
        status: initialStatus,
      });

      setAddedBed({
        bed_id: result.bed_id,
        bed_number: result.bed_number,
        ward_name: selectedWardRow?.ward_name || "Selected ward",
        status: result.status || initialStatus,
      });

      setNewBed({
        ward_id: "",
        bed_number: "",
        status: "available",
      });

      setShowBedForm(false);
      await loadDashboard();
    } catch (e) {
      setBedError(e.message);
    } finally {
      setBedLoading(false);
    }
  }

  function openAddWard() {
    setEditingWard(null);
    setWardForm(EMPTY_WARD_FORM);
    setWardError("");
    setWardNotice("");
    setShowWardForm(true);
  }

  function openEditWard(ward) {
    setEditingWard(ward);
    setWardForm({
      ...EMPTY_WARD_FORM,
      ward_name: ward.ward_name,
      ward_type: ward.ward_type,
      floor_number: String(ward.floor_number),
      description: ward.description || "",
    });
    setWardError("");
    setWardNotice("");
    setShowWardForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function closeWardForm() {
    setShowWardForm(false);
    setEditingWard(null);
    setWardError("");
  }

  async function handleSaveWard(e) {
    e.preventDefault();
    setWardError("");
    setWardLoading(true);

    const payload = {
      ward_name: wardForm.ward_name.trim(),
      ward_type: wardForm.ward_type.trim(),
      floor_number: Number(wardForm.floor_number),
      description: wardForm.description.trim(),
    };

    try {
      if (editingWard) {
        await api.put(`wards.php?id=${editingWard.id}`, payload);
        setWardNotice(`Ward "${payload.ward_name}" updated.`);
      } else {
        const result = await api.post("wards.php", {
          ...payload,
          nurse_username: wardForm.nurse_username.trim(),
          nurse_full_name: wardForm.nurse_full_name.trim(),
          nurse_password: wardForm.nurse_password,
        });

        setWardNotice(
          result.nurse_username
            ? `Ward "${payload.ward_name}" added with nurse account "${result.nurse_username}".`
            : `Ward "${payload.ward_name}" added (no nurse account yet).`,
        );
      }

      closeWardForm();
      await loadDashboard();
    } catch (e) {
      setWardError(e.message);
    } finally {
      setWardLoading(false);
    }
  }

  async function handleDeleteWard(ward) {
    if (bedsForWard(ward.id).length > 0) {
      setWardNotice("");
      setError(
        `Cannot delete ${ward.ward_name}: remove or move its beds first.`,
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    openConfirmAction({
      type: "delete-ward",
      ward,
      title: "Delete this ward?",
      message: `Are you sure you want to delete ${ward.ward_name}?`,
      warning: "This action cannot be undone.",
      confirmLabel: "Yes, delete ward",
    });
  }

  function openConfirmAction(action) {
    setConfirmAction(action);
  }

  function closeConfirmAction() {
    if (
      updatingBedId !== null ||
      deletingBedId !== null ||
      deletingWardId !== null ||
      deletingAdmissionId !== null
    ) {
      return;
    }
    setConfirmAction(null);
  }

  async function handleConfirmAction() {
    if (!confirmAction) return;

    const action = confirmAction;

    if (action.type === "delete-bed") {
      const bed = action.bed;

      setError("");
      setBedNotice("");
      setDeletingBedId(bed.id);

      try {
        await api.del(`beds.php?id=${bed.id}`);
        setBedNotice(`Bed ${bed.bed_number} deleted successfully.`);
        setConfirmAction(null);
        await loadDashboard();
      } catch (e) {
        setError(e.message);
        setConfirmAction(null);
      } finally {
        setDeletingBedId(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }

      return;
    }

    if (action.type === "delete-ward") {
      const ward = action.ward;

      setError("");
      setWardNotice("");
      setDeletingWardId(ward.id);

      try {
        await api.del(`wards.php?id=${ward.id}`);
        setWardNotice(`Ward "${ward.ward_name}" deleted successfully.`);
        setConfirmAction(null);
        await loadDashboard();
      } catch (e) {
        setError(e.message);
        setConfirmAction(null);
      } finally {
        setDeletingWardId(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }

      return;
    }

    if (action.type === "delete-admission") {
      const admission = action.admission;

      setAdmissionError("");
      setAdmissionNotice("");
      setDeletingAdmissionId(admission.id);

      try {
        await api.del(`admissions.php?id=${admission.id}`);
        setAdmissionNotice(
          `Record of ${admission.patient_name} deleted successfully.`,
        );
        setConfirmAction(null);
        await loadAdmissions();
      } catch (e) {
        setAdmissionError(e.message);
        setConfirmAction(null);
      } finally {
        setDeletingAdmissionId(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }

      return;
    }

    if (action.type === "bed-status") {
      const { bed, newStatus } = action;

      setError("");
      setUpdatingBedId(bed.id);

      try {
        await api.put(`beds.php?id=${bed.id}`, { status: newStatus });
        setConfirmAction(null);
        await loadDashboard();
      } catch (e) {
        setError(e.message);
        setConfirmAction(null);
      } finally {
        setUpdatingBedId(null);
      }
    }
  }

  function handleDeleteBed(bed) {
    openConfirmAction({
      type: "delete-bed",
      bed,
      title: "Delete this bed?",
      message: `Are you sure you want to delete bed ${bed.bed_number}?`,
      warning: "This action cannot be undone.",
      confirmLabel: "Yes, delete bed",
    });
  }


  function startEditAdmission(admission) {
    setEditingAdmission(admission);
    setEditAdmissionForm({
      patient_name: admission.patient_name,
      patient_age: String(admission.patient_age),
      patient_gender: admission.patient_gender,
    });
    setAdmissionError("");
    setAdmissionNotice("");
    setAddedAdmission(null);
    setShowAdmissionForm(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEditAdmission() {
    setEditingAdmission(null);
    setAdmissionError("");
  }

  async function handleSaveAdmission(e) {
    e.preventDefault();
    setAdmissionError("");
    setEditAdmissionLoading(true);

    try {
      await api.put(`admissions.php?id=${editingAdmission.id}`, {
        action: "edit",
        patient_name: editAdmissionForm.patient_name.trim(),
        patient_age: Number(editAdmissionForm.patient_age),
        patient_gender: editAdmissionForm.patient_gender,
      });

      setAdmissionNotice(
        `Details for ${editAdmissionForm.patient_name.trim()} updated successfully.`,
      );
      setEditingAdmission(null);
      await loadAdmissions();
    } catch (e) {
      setAdmissionError(e.message);
    } finally {
      setEditAdmissionLoading(false);
    }
  }

  async function handleDeleteAdmission(admission) {
    openConfirmAction({
      type: "delete-admission",
      admission,
      title: "Delete this admission record?",
      message: `Are you sure you want to delete the record of ${admission.patient_name}?`,
      warning: "This action cannot be undone.",
      confirmLabel: "Yes, delete record",
    });
  }

  function startTransfer(admission) {
    setTransferringAdmission(admission);
    setTransferBedId("");
    setAdmissionError("");
    setAdmissionNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelTransfer() {
    setTransferringAdmission(null);
    setTransferBedId("");
    setAdmissionError("");
  }

  async function handleTransfer(e) {
    e.preventDefault();
    setAdmissionError("");
    setTransferLoading(true);

    const target = beds.find((b) => Number(b.id) === Number(transferBedId));

    try {
      await api.put(`admissions.php?id=${transferringAdmission.id}`, {
        action: "transfer",
        target_bed_id: Number(transferBedId),
      });

      setAdmissionNotice(
        `${transferringAdmission.patient_name} transferred from ${transferringAdmission.bed_number} to ${target?.bed_number || "the new bed"}. The old bed is now marked For Cleaning.`,
      );
      setTransferringAdmission(null);
      setTransferBedId("");
      await Promise.all([loadAdmissions(), loadDashboard()]);
    } catch (e) {
      setAdmissionError(e.message);
    } finally {
      setTransferLoading(false);
    }
  }

  function startEditBed(bed) {
    setEditingBed(bed);
    setEditBedNumber(bed.bed_number);
    setEditBedWard(String(bed.ward_id));
    setEditBedError("");
  }

  function cancelEditBed() {
    setEditingBed(null);
    setEditBedNumber("");
    setEditBedWard("");
    setEditBedError("");
  }

  async function handleEditBed(e) {
    e.preventDefault();

    if (!editingBed) return;

    setEditBedError("");
    setEditBedLoading(true);

    try {
      await api.put(`beds.php?id=${editingBed.id}`, {
        bed_number: editBedNumber.trim(),
        ward_id: Number(editBedWard),
      });

      cancelEditBed();
      await loadDashboard();
    } catch (e) {
      setEditBedError(e.message);
    } finally {
      setEditBedLoading(false);
    }
  }

  useEffect(() => {
    if (!user) return;

    loadDashboard(true);

    const interval = setInterval(() => {
      loadDashboard();
    }, 10000);

    return () => clearInterval(interval);
  }, [user]);

  const counts = {
    total: beds.length,
    available: beds.filter((b) => b.status === "available").length,
    occupied: beds.filter((b) => b.status === "occupied").length,
    cleaning: beds.filter((b) => b.status === "cleaning").length,
    maintenance: beds.filter((b) => b.status === "maintenance").length,
  };

  const visibleWards = wards.filter((ward) => {
    return selectedWard === "all" || String(ward.id) === selectedWard;
  });

  async function handleLogout() {
    try {
      await api.post("logout.php", {});
    } catch {
      // ignore: we still clear the screen below
    }

    localStorage.removeItem("kamaLuminaUser");
    setUser(null);
    setPassword("");
    setCurrentPage("dashboard");
    setShowAdmissionForm(false);
  }

  function bedsForWard(wardId) {
    return beds.filter((bed) => Number(bed.ward_id) === Number(wardId));
  }

  const filteredAdmissions = admissions.filter((admission) => {
    const search = searchAdmission.toLowerCase();

    return (
      admission.patient_name?.toLowerCase().includes(search) ||
      admission.bed_number?.toLowerCase().includes(search) ||
      admission.ward_name?.toLowerCase().includes(search) ||
      admission.status?.toLowerCase().includes(search)
    );
  });

  const totalAdmissionPages = Math.max(
    1,
    Math.ceil(filteredAdmissions.length / ADMISSIONS_PER_PAGE),
  );
  const currentAdmissionPage = Math.min(admissionPage, totalAdmissionPages);
  const pagedAdmissions = filteredAdmissions.slice(
    (currentAdmissionPage - 1) * ADMISSIONS_PER_PAGE,
    currentAdmissionPage * ADMISSIONS_PER_PAGE,
  );

  if (!user) {
    return (
      <main className="login-page">
        <NetworkBackground variant="dark" overlay zIndex={0} />
        {isStaging && (
          <div className="staging">STAGING: development version</div>
        )}

        <section className="login-card">
          <div className="brand">
            <div className="brand-logo-wrap">
              <img
                src="/images/KamaLuminaLogo.jpeg"
                alt="KamaLumina Shield"
                className="brand-logo"
              />
            </div>
            <div>
              <h1>KamaLumina</h1>
              <p>Hospital Bed Availability</p>
            </div>
          </div>

          <div className="login-heading">
            <h2>Welcome back</h2>
            <p>Sign in to access your hospital dashboard.</p>
          </div>

          <form onSubmit={handleLogin}>
            <label htmlFor="username">Username</label>
            <input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter your username"
              autoComplete="username"
              required
            />

            <label htmlFor="password">Password</label>
            <div className="password-field">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />

              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>

            {error && <p className="error-message">{error}</p>}

            <button className="login-button" disabled={loading}>
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <div className="demo-accounts">
            <p>
              Demo accounts (password: <code>test123</code>)
            </p>
            <ul>
              <li>
                <code>clerk1</code> Admitting Clerk, all wards
              </li>
              <li>
                <code>nurse1</code> Medical Ward
              </li>
              <li>
                <code>nurse2</code> Surgical Ward
              </li>
              <li>
                <code>nurse3</code> Maternity Ward
              </li>
              <li>
                <code>nurse4</code> Pediatric Ward
              </li>
            </ul>
          </div>

          <p className="login-footer">Sta. Lumina District Hospital</p>
        </section>
      </main>
    );
  }

  return (
    <main className="dashboard">
      <NetworkBackground variant="light" />
      {isStaging && <div className="staging">STAGING: development version</div>}

      <header className="dashboard-header">
        <div className="dashboard-brand">
          <div className="dashboard-logo-wrap">
            <img
              src="/images/KamaLuminaLogo.jpeg"
              alt="KamaLumina Hospital Logo"
              className="dashboard-logo"
            />
          </div>
          <div>
            <h1>KamaLumina Hospital</h1>
            <p>Hospital Bed Availability</p>
          </div>
        </div>

        <div className="user-info">
          <div>
            <strong>{user.full_name}</strong>
            <span>
              {user.role === "admitting_clerk"
                ? "Admitting Clerk"
                : "Nurse Station"}
            </span>
          </div>

          <button
            type="button"
            className="logout-button"
            onClick={handleLogout}
          >
            Log out
          </button>
        </div>
      </header>

      <div className="page-navigation">
        <button
          className={`nav-button ${currentPage === "dashboard" ? "active" : ""}`}
          onClick={() => setCurrentPage("dashboard")}
        >
          Bed Availability
        </button>

        <button
          className={`nav-button ${currentPage === "admissions" ? "active" : ""}`}
          onClick={() => {
            setCurrentPage("admissions");
            loadAdmissions();
          }}
        >
          Patient Admissions
        </button>

        <button
          className={`nav-button ${currentPage === "activity" ? "active" : ""}`}
          onClick={() => {
            setCurrentPage("activity");
            loadActivityLogs();
          }}
        >
          Activity Logs
        </button>
      </div>

      {currentPage === "dashboard" && (
        <>
          <section className="dashboard-heading">
            <div>
              <p className="eyebrow">STA. LUMINA DISTRICT HOSPITAL</p>
              <h2>Bed Availability</h2>
              <p>Monitor bed status across hospital wards.</p>
            </div>

            <button
              className="refresh-button"
              onClick={() => loadDashboard(true)}
              disabled={refreshing}
            >
              {refreshing ? "Refreshing..." : "↻ Refresh"}
            </button>
          </section>

          <div className="management-row">
            {user.role === "admitting_clerk" && (
              <section className="bed-management">
                <button
                  type="button"
                  className="refresh-button"
                  onClick={() => {
                    setShowBedForm(!showBedForm);
                    setBedError("");
                    setAddedBed(null);
                  }}
                >
                  {showBedForm ? "Cancel" : "+ Add Bed"}
                </button>

                {showBedForm && (
                  <form className="bed-form" onSubmit={handleCreateBed}>
                    <h3>Add a Bed</h3>

                    <label htmlFor="new-bed-ward">Ward</label>
                    <select
                      id="new-bed-ward"
                      value={newBed.ward_id}
                      onChange={(e) =>
                        setNewBed({ ...newBed, ward_id: e.target.value })
                      }
                      required
                    >
                      <option value="">Select a ward</option>
                      {wards.map((ward) => (
                        <option key={ward.id} value={ward.id}>
                          {ward.ward_name}
                        </option>
                      ))}
                    </select>

                    <label>Bed Number</label>
                    <p className="next-bed-preview">
                      {previewNextBed(newBed.ward_id)}
                      <span> (assigned automatically)</span>
                    </p>

                    <label htmlFor="new-bed-status">Initial Status</label>
                    <select
                      id="new-bed-status"
                      value={newBed.status}
                      onChange={(e) =>
                        setNewBed({ ...newBed, status: e.target.value })
                      }
                      required
                    >
                      <option value="available">Vacant</option>
                      <option value="maintenance">Maintenance</option>
                    </select>

                    {bedError && <p className="error-message">{bedError}</p>}

                    <button
                      type="submit"
                      className="admission-submit"
                      disabled={bedLoading}
                    >
                      {bedLoading ? "Adding Bed..." : "Add Bed"}
                    </button>
                  </form>
                )}
              </section>
            )}

            {user.role === "admitting_clerk" && (
              <section className="bed-management">
                <button
                  type="button"
                  className="refresh-button"
                  onClick={showWardForm ? closeWardForm : openAddWard}
                >
                  {showWardForm ? "Cancel" : "+ Add Ward"}
                </button>

                {wardNotice && (
                  <section className="added-bed-confirmation">
                    <p>{wardNotice}</p>
                    <button
                      type="button"
                      className="bed-action-btn"
                      onClick={() => setWardNotice("")}
                    >
                      Dismiss
                    </button>
                  </section>
                )}

                {showWardForm && (
                  <form className="bed-form" onSubmit={handleSaveWard}>
                    <h3>
                      {editingWard
                        ? `Edit ${editingWard.ward_name}`
                        : "Add a Ward"}
                    </h3>

                    <label htmlFor="ward-name">Ward Name</label>
                    <input
                      id="ward-name"
                      value={wardForm.ward_name}
                      onChange={(e) =>
                        setWardForm({ ...wardForm, ward_name: e.target.value })
                      }
                      placeholder="e.g. Maternity Ward"
                      required
                    />

                    <label htmlFor="ward-type">Ward Type</label>
                    <input
                      id="ward-type"
                      value={wardForm.ward_type}
                      onChange={(e) =>
                        setWardForm({ ...wardForm, ward_type: e.target.value })
                      }
                      placeholder="e.g. Obstetrics"
                      required
                    />

                    <label htmlFor="ward-floor">Floor</label>
                    <input
                      id="ward-floor"
                      type="number"
                      value={wardForm.floor_number}
                      onChange={(e) =>
                        setWardForm({
                          ...wardForm,
                          floor_number: e.target.value,
                        })
                      }
                      placeholder="e.g. 2"
                      required
                    />

                    <label htmlFor="ward-description">Description</label>
                    <input
                      id="ward-description"
                      value={wardForm.description}
                      onChange={(e) =>
                        setWardForm({
                          ...wardForm,
                          description: e.target.value,
                        })
                      }
                      placeholder="Optional"
                    />

                    {!editingWard && (
                      <>
                        <p className="form-section-title">
                          Nurse account for this ward (optional)
                        </p>

                        <label htmlFor="nurse-username">Username</label>
                        <input
                          id="nurse-username"
                          value={wardForm.nurse_username}
                          onChange={(e) =>
                            setWardForm({
                              ...wardForm,
                              nurse_username: e.target.value,
                            })
                          }
                          placeholder="e.g. nurse5"
                          autoComplete="off"
                        />

                        <label htmlFor="nurse-fullname">Full Name</label>
                        <input
                          id="nurse-fullname"
                          value={wardForm.nurse_full_name}
                          onChange={(e) =>
                            setWardForm({
                              ...wardForm,
                              nurse_full_name: e.target.value,
                            })
                          }
                          placeholder="e.g. Maternity Ward Nurse"
                          autoComplete="off"
                        />

                        <label htmlFor="nurse-password">Password</label>
                        <input
                          id="nurse-password"
                          type="password"
                          value={wardForm.nurse_password}
                          onChange={(e) =>
                            setWardForm({
                              ...wardForm,
                              nurse_password: e.target.value,
                            })
                          }
                          placeholder="At least 8 characters"
                          autoComplete="new-password"
                        />
                      </>
                    )}

                    {wardError && <p className="error-message">{wardError}</p>}

                    <button
                      type="submit"
                      className="admission-submit"
                      disabled={wardLoading}
                    >
                      {wardLoading
                        ? "Saving..."
                        : editingWard
                          ? "Save Changes"
                          : "Add Ward"}
                    </button>
                  </form>
                )}
              </section>
            )}
          </div>

          {addedBed && (
            <section className="added-bed-confirmation">
              <h3>Bed Added Successfully</h3>
              <p>
                <strong>Bed Number:</strong> {addedBed.bed_number}
              </p>
              <p>
                <strong>Ward:</strong> {addedBed.ward_name}
              </p>
              <p>
                <strong>Initial Status:</strong>{" "}
                {statusLabels[addedBed.status] || addedBed.status}
              </p>
              {addedBed.bed_id && (
                <p>
                  <strong>Bed ID:</strong> {addedBed.bed_id}
                </p>
              )}
              <button
                type="button"
                className="bed-action-btn"
                onClick={() => setAddedBed(null)}
              >
                Dismiss
              </button>
            </section>
          )}

          {bedNotice && (
            <section className="added-bed-confirmation">
              <h3>Deleted</h3>
              <p>{bedNotice}</p>
              <button
                type="button"
                className="bed-action-btn"
                onClick={() => setBedNotice("")}
              >
                Dismiss
              </button>
            </section>
          )}

          {error && <div className="error-message">{error}</div>}

          <section className="stats-grid">
            <StatCard label="Total Beds" value={counts.total} type="total" />
            <StatCard
              label="Vacant"
              value={counts.available}
              type="available"
            />
            <StatCard
              label="Occupied"
              value={counts.occupied}
              type="occupied"
            />
            <StatCard
              label="For Cleaning"
              value={counts.cleaning}
              type="cleaning"
            />
            <StatCard
              label="Maintenance"
              value={counts.maintenance}
              type="maintenance"
            />
          </section>

          <BedOverview beds={beds} wards={wards} />
          <section className="bed-board">
            <div className="section-heading">
              <div>
                <h3>Ward Bed Board</h3>
                <p>Current status of beds by ward</p>
              </div>

              <select
                value={selectedWard}
                onChange={(e) => setSelectedWard(e.target.value)}
                aria-label="Filter by ward"
              >
                <option value="all">All Wards</option>
                {wards.map((ward) => (
                  <option key={ward.id} value={String(ward.id)}>
                    {ward.ward_name}
                  </option>
                ))}
              </select>
            </div>

            {visibleWards.length === 0 ? (
              <p className="empty-state">No wards found.</p>
            ) : (
              <div className="wards-grid">
                {visibleWards.map((ward) => {
                  const wardBeds = bedsForWard(ward.id);
                  const vacant = wardBeds.filter(
                    (b) => b.status === "available",
                  ).length;

                  return (
                    <article className="ward-card" key={ward.id}>
                      <div className="ward-header">
                        <div>
                          <h4>{ward.ward_name}</h4>
                          <p>
                            {ward.ward_type} · Floor {ward.floor_number}
                          </p>
                        </div>

                        <span
                          className={`bed-count ${vacant === 0 ? "bed-count-full" : "bed-count-open"}`}
                        >
                          {vacant} vacant of {wardBeds.length} beds
                        </span>
                      </div>

                      <div className="bed-list">
                        {wardBeds.map((bed) => (
                          <div className="bed-item" key={bed.id}>
                            <span className="bed-number">{bed.bed_number}</span>

                            <div className="bed-actions">
                              <span className={`status status-${bed.status}`}>
                                {statusLabels[bed.status] || bed.status}
                              </span>

                              {user.role === "nurse_station" &&
                                bed.status === "cleaning" && (
                                  <button
                                    type="button"
                                    className="bed-action-btn"
                                    onClick={() =>
                                      handleBedStatusChange(bed, "available")
                                    }
                                    disabled={updatingBedId === bed.id}
                                  >
                                    {updatingBedId === bed.id
                                      ? "Updating..."
                                      : "Mark Clean"}
                                  </button>
                                )}

                              {user.role === "nurse_station" &&
                                bed.status === "available" && (
                                  <button
                                    type="button"
                                    className="bed-action-btn"
                                    onClick={() =>
                                      handleBedStatusChange(bed, "maintenance")
                                    }
                                    disabled={updatingBedId === bed.id}
                                  >
                                    {updatingBedId === bed.id
                                      ? "Updating..."
                                      : "Maintenance"}
                                  </button>
                                )}

                              {user.role === "nurse_station" &&
                                bed.status === "maintenance" && (
                                  <button
                                    type="button"
                                    className="bed-action-btn"
                                    onClick={() =>
                                      handleBedStatusChange(bed, "available")
                                    }
                                    disabled={updatingBedId === bed.id}
                                  >
                                    {updatingBedId === bed.id
                                      ? "Updating..."
                                      : "Set Available"}
                                  </button>
                                )}

                              {user.role === "admitting_clerk" &&
                                !["occupied", "cleaning"].includes(
                                  bed.status,
                                ) && (
                                  <>
                                    <button
                                      type="button"
                                      className="bed-action-btn"
                                      onClick={() => startEditBed(bed)}
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      className="bed-action-btn bed-delete-btn"
                                      onClick={() => handleDeleteBed(bed)}
                                      disabled={deletingBedId === bed.id}
                                    >
                                      {deletingBedId === bed.id
                                        ? "Deleting..."
                                        : "Delete"}
                                    </button>
                                  </>
                                )}
                            </div>

                            {editingBed?.id === bed.id && (
                              <form
                                className="bed-form"
                                onSubmit={handleEditBed}
                              >
                                <h3>Edit Bed {bed.bed_number}</h3>

                                <label htmlFor={`edit-bed-number-${bed.id}`}>
                                  Bed Number
                                </label>
                                <input
                                  id={`edit-bed-number-${bed.id}`}
                                  value={editBedNumber}
                                  onChange={(e) =>
                                    setEditBedNumber(e.target.value)
                                  }
                                  required
                                />

                                <label htmlFor={`edit-bed-ward-${bed.id}`}>
                                  Ward
                                </label>
                                <select
                                  id={`edit-bed-ward-${bed.id}`}
                                  value={editBedWard}
                                  onChange={(e) =>
                                    setEditBedWard(e.target.value)
                                  }
                                  required
                                >
                                  <option value="">Select a ward</option>
                                  {wards.map((w) => (
                                    <option key={w.id} value={w.id}>
                                      {w.ward_name}
                                    </option>
                                  ))}
                                </select>

                                {editBedError && (
                                  <p className="error-message">
                                    {editBedError}
                                  </p>
                                )}

                                <button
                                  type="submit"
                                  className="admission-submit"
                                  disabled={editBedLoading}
                                >
                                  {editBedLoading
                                    ? "Saving..."
                                    : "Save Changes"}
                                </button>

                                <button
                                  type="button"
                                  className="bed-action-btn"
                                  onClick={cancelEditBed}
                                  disabled={editBedLoading}
                                >
                                  Cancel
                                </button>
                              </form>
                            )}
                          </div>
                        ))}

                        {wardBeds.length === 0 && (
                          <p className="empty-state">No beds in this ward.</p>
                        )}
                      </div>

                      {user.role === "admitting_clerk" && (
                        <div className="ward-footer">
                          <button
                            type="button"
                            className="bed-action-btn"
                            onClick={() => openEditWard(ward)}
                          >
                            Edit Ward
                          </button>
                          <button
                            type="button"
                            className="bed-action-btn bed-delete-btn"
                            onClick={() => handleDeleteWard(ward)}
                          >
                            Delete Ward
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <footer className="dashboard-footer">
            <span>Bed data refreshes automatically every 10 seconds.</span>
            <span className="last-updated">
              Last updated:{" "}
              {lastUpdated
                ? lastUpdated.toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })
                : "Waiting for first refresh..."}
            </span>
          </footer>
        </>
      )}

      {currentPage === "admissions" && (
        <section className="admissions-page">
          <section className="dashboard-heading">
            <div>
              <p className="eyebrow">STA. LUMINA DISTRICT HOSPITAL</p>
              <h2>Patient Admissions</h2>
              <p>View and search hospital admission records.</p>
            </div>

            <button
              className="refresh-button"
              onClick={loadAdmissions}
              disabled={admissionLoading}
            >
              {admissionLoading ? "Loading..." : "↻ Refresh"}
            </button>
          </section>

          {user.role === "admitting_clerk" && (
            <button
              className="refresh-button"
              onClick={() => {
                setShowAdmissionForm(!showAdmissionForm);
                setAddedAdmission(null);
              }}
            >
              {showAdmissionForm ? "Cancel" : "+ New Admission"}
            </button>
          )}

          {showAdmissionForm && user.role === "admitting_clerk" && (
            <form className="admission-form" onSubmit={handleCreateAdmission}>
              <h3>Register Patient</h3>

              <label htmlFor="patient-name">Patient Name</label>
              <input
                id="patient-name"
                value={newAdmission.patient_name}
                onChange={(e) =>
                  setNewAdmission({
                    ...newAdmission,
                    patient_name: e.target.value,
                  })
                }
                placeholder="Enter patient's full name"
                required
              />

              <label htmlFor="patient-age">Age</label>
              <input
                id="patient-age"
                type="number"
                min="0"
                value={newAdmission.patient_age}
                onChange={(e) =>
                  setNewAdmission({
                    ...newAdmission,
                    patient_age: e.target.value,
                  })
                }
                placeholder="Enter age"
                required
              />

              <label htmlFor="patient-gender">Gender</label>
              <select
                id="patient-gender"
                value={newAdmission.patient_gender}
                onChange={(e) =>
                  setNewAdmission({
                    ...newAdmission,
                    patient_gender: e.target.value,
                  })
                }
                required
              >
                <option value="">Select gender</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>

              <label htmlFor="bed-id">Vacant Bed</label>
              <select
                id="bed-id"
                value={newAdmission.bed_id}
                onChange={(e) =>
                  setNewAdmission({
                    ...newAdmission,
                    bed_id: e.target.value,
                  })
                }
                required
              >
                <option value="">Select a vacant bed</option>
                {beds
                  .filter((bed) => bed.status === "available")
                  .map((bed) => (
                    <option key={bed.id} value={bed.id}>
                      {bed.bed_number} — {bed.ward_name}
                    </option>
                  ))}
              </select>

              {admissionError && (
                <p className="error-message">{admissionError}</p>
              )}

              <button
                type="submit"
                className="admission-submit"
                disabled={admissionLoading}
              >
                {admissionLoading ? "Registering..." : "Register Admission"}
              </button>
            </form>
          )}

          {admissionNotice && (
            <section className="added-bed-confirmation">
              <h3>Done</h3>
              <p>{admissionNotice}</p>
              <button
                type="button"
                className="bed-action-btn"
                onClick={() => setAdmissionNotice("")}
              >
                Dismiss
              </button>
            </section>
          )}

          {transferringAdmission && user.role === "nurse_station" && (
            <form className="admission-form" onSubmit={handleTransfer}>
              <h3>Transfer Patient: {transferringAdmission.patient_name}</h3>

              <label>Current Bed</label>
              <p className="next-bed-preview">
                {transferringAdmission.bed_number} ·{" "}
                {transferringAdmission.ward_name}
              </p>

              <label htmlFor="transfer-bed">New Bed (same ward)</label>
              <select
                id="transfer-bed"
                value={transferBedId}
                onChange={(e) => setTransferBedId(e.target.value)}
                required
              >
                <option value="">Select a vacant bed</option>
                {beds
                  .filter(
                    (b) =>
                      b.status === "available" &&
                      Number(b.ward_id) ===
                        Number(transferringAdmission.ward_id) &&
                      Number(b.id) !== Number(transferringAdmission.bed_id),
                  )
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bed_number}
                    </option>
                  ))}
              </select>

              {admissionError && (
                <p className="error-message">{admissionError}</p>
              )}

              <button
                type="submit"
                className="admission-submit"
                disabled={transferLoading}
              >
                {transferLoading ? "Transferring..." : "Confirm Transfer"}
              </button>
              <button
                type="button"
                className="bed-action-btn"
                onClick={cancelTransfer}
                disabled={transferLoading}
              >
                Cancel
              </button>
            </form>
          )}

          {editingAdmission && user.role === "admitting_clerk" && (
            <form className="admission-form" onSubmit={handleSaveAdmission}>
              <h3>Edit Patient: {editingAdmission.patient_name}</h3>

              <label htmlFor="edit-patient-name">Patient Name</label>
              <input
                id="edit-patient-name"
                value={editAdmissionForm.patient_name}
                onChange={(e) =>
                  setEditAdmissionForm({
                    ...editAdmissionForm,
                    patient_name: e.target.value,
                  })
                }
                required
              />

              <label htmlFor="edit-patient-age">Age</label>
              <input
                id="edit-patient-age"
                type="number"
                min="0"
                value={editAdmissionForm.patient_age}
                onChange={(e) =>
                  setEditAdmissionForm({
                    ...editAdmissionForm,
                    patient_age: e.target.value,
                  })
                }
                required
              />

              <label htmlFor="edit-patient-gender">Gender</label>
              <select
                id="edit-patient-gender"
                value={editAdmissionForm.patient_gender}
                onChange={(e) =>
                  setEditAdmissionForm({
                    ...editAdmissionForm,
                    patient_gender: e.target.value,
                  })
                }
                required
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>

              {admissionError && (
                <p className="error-message">{admissionError}</p>
              )}

              <button
                type="submit"
                className="admission-submit"
                disabled={editAdmissionLoading}
              >
                {editAdmissionLoading ? "Saving..." : "Save Changes"}
              </button>
              <button
                type="button"
                className="bed-action-btn"
                onClick={cancelEditAdmission}
                disabled={editAdmissionLoading}
              >
                Cancel
              </button>
            </form>
          )}

          {addedAdmission && (
            <section className="added-bed-confirmation">
              <h3>Patient Admitted Successfully</h3>
              <p>
                <strong>Patient:</strong> {addedAdmission.patient_name}
              </p>
              <p>
                <strong>Age / Gender:</strong> {addedAdmission.patient_age} ·{" "}
                <span style={{ textTransform: "capitalize" }}>
                  {addedAdmission.patient_gender}
                </span>
              </p>
              <p>
                <strong>Ward:</strong> {addedAdmission.ward_name}
              </p>
              <p>
                <strong>Bed:</strong> {addedAdmission.bed_number}
              </p>
              {addedAdmission.admission_id && (
                <p>
                  <strong>Admission ID:</strong> {addedAdmission.admission_id}
                </p>
              )}
              <button
                type="button"
                className="bed-action-btn"
                onClick={() => setAddedAdmission(null)}
              >
                Dismiss
              </button>
            </section>
          )}

          <div className="admissions-records">
            <div className="section-heading">
              <div>
                <h3>Admission Records</h3>
                <p>Active and discharged patient records</p>
              </div>

              <input
                type="search"
                className="admissions-search"
                placeholder="Search patient, bed, ward, status..."
                value={searchAdmission}
                onChange={(e) => {
                  setSearchAdmission(e.target.value);
                  setAdmissionPage(1);
                }}
              />
            </div>

            {admissionError &&
              !showAdmissionForm &&
              !editingAdmission &&
              !transferringAdmission && (
                <p className="error-message">{admissionError}</p>
              )}

            <div className="admissions-table-wrap">
              <table className="admissions-table">
                <thead>
                  <tr>
                    <th>Patient</th>
                    <th>Age / Gender</th>
                    <th>Ward</th>
                    <th>Bed</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAdmissions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="empty-state">
                        No admission records found.
                      </td>
                    </tr>
                  ) : (
                    pagedAdmissions.map((admission) => (
                      <tr key={admission.id}>
                        <td>{admission.patient_name}</td>
                        <td>
                          {admission.patient_age} · {admission.patient_gender}
                        </td>
                        <td>{admission.ward_name}</td>
                        <td>{admission.bed_number}</td>
                        <td>
                          <span className={`status status-${admission.status}`}>
                            {admission.status}
                          </span>
                        </td>
                        <td>
                          {user.role === "nurse_station" &&
                            (admission.status === "admitted" ? (
                              <div className="bed-actions">
                                <button
                                  type="button"
                                  className="bed-action-btn"
                                  onClick={() => startTransfer(admission)}
                                >
                                  Transfer
                                </button>
                                <button
                                  type="button"
                                  className="bed-action-btn"
                                  onClick={() => handleDischarge(admission)}
                                  disabled={dischargingId === admission.id}
                                >
                                  {dischargingId === admission.id
                                    ? "Discharging..."
                                    : "Discharge"}
                                </button>
                              </div>
                            ) : (
                              "—"
                            ))}

                          {user.role === "admitting_clerk" && (
                            <div className="bed-actions">
                              <button
                                type="button"
                                className="bed-action-btn"
                                onClick={() => startEditAdmission(admission)}
                              >
                                Edit
                              </button>
                              {admission.status === "discharged" && (
                                <button
                                  type="button"
                                  className="bed-action-btn bed-delete-btn"
                                  onClick={() =>
                                    handleDeleteAdmission(admission)
                                  }
                                  disabled={
                                    deletingAdmissionId === admission.id
                                  }
                                >
                                  {deletingAdmissionId === admission.id
                                    ? "Deleting..."
                                    : "Delete"}
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {totalAdmissionPages > 1 && (
              <div className="pagination">
                <button
                  type="button"
                  className="bed-action-btn"
                  onClick={() => setAdmissionPage(currentAdmissionPage - 1)}
                  disabled={currentAdmissionPage === 1}
                >
                  ← Previous
                </button>
                <span>
                  Page {currentAdmissionPage} of {totalAdmissionPages} ·{" "}
                  {filteredAdmissions.length} records
                </span>
                <button
                  type="button"
                  className="bed-action-btn"
                  onClick={() => setAdmissionPage(currentAdmissionPage + 1)}
                  disabled={currentAdmissionPage === totalAdmissionPages}
                >
                  Next →
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {currentPage === "activity" && (
        <section className="admissions-page">
          <section className="dashboard-heading">
            <div>
              <p className="eyebrow">STA. LUMINA DISTRICT HOSPITAL</p>
              <h2>Activity Logs</h2>
              <p>Review recent bed and patient activity.</p>
            </div>

            <button
              className="refresh-button"
              onClick={loadActivityLogs}
              disabled={activityLoading}
            >
              {activityLoading ? "Loading..." : "↻ Refresh"}
            </button>
          </section>

          {activityError && <p className="error-message">{activityError}</p>}

          {activityLoading ? (
            <p className="empty-state">Loading activity logs...</p>
          ) : (
            <div className="admissions-table-wrap">
              <table className="admissions-table">
                <thead>
                  <tr>
                    <th>Date / Time</th>
                    <th>User</th>
                    <th>Activity</th>
                    <th>Ward</th>
                    <th>Bed</th>
                    <th>Details</th>
                  </tr>
                </thead>

                <tbody>
                  {activityLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="empty-state">
                        No activity logs found.
                      </td>
                    </tr>
                  ) : (
                    activityLogs.map((log) => (
                      <tr key={log.id}>
                        <td>{log.created_at || "—"}</td>
                        <td>{log.username || "Unknown user"}</td>
                        <td>
                          {String(log.action || "Activity").replaceAll(
                            "_",
                            " ",
                          )}
                        </td>
                        <td>{log.ward_name || "—"}</td>
                        <td>{log.bed_number || "—"}</td>
                        <td>
                          {log.details ||
                            [log.previous_status, log.new_status]
                              .filter(Boolean)
                              .join(" → ") ||
                            "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      {confirmAction && (
        <div className="confirm-modal-backdrop" onClick={closeConfirmAction}>
          <section
            className="confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-action-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`confirm-modal-icon ${
                confirmAction.type === "bed-status" &&
                confirmAction.newStatus === "available"
                  ? "confirm-modal-icon-success"
                  : ""
              }`}
            >
              {confirmAction.type === "bed-status" &&
              confirmAction.newStatus === "available"
                ? "✓"
                : "!"}
            </div>

            <h2 id="confirm-action-title">{confirmAction.title}</h2>

            <p>{confirmAction.message}</p>

            {confirmAction.warning && (
              <p className="confirm-modal-warning">{confirmAction.warning}</p>
            )}

            <div className="confirm-modal-actions">
              <button
                type="button"
                className="confirm-cancel-btn"
                onClick={closeConfirmAction}
                disabled={
                  updatingBedId !== null ||
                  deletingBedId !== null ||
                  deletingWardId !== null ||
                  deletingAdmissionId !== null
                }
              >
                Cancel
              </button>

              <button
                type="button"
                className="confirm-delete-btn"
                onClick={handleConfirmAction}
                disabled={
                  updatingBedId !== null ||
                  deletingBedId !== null ||
                  deletingWardId !== null ||
                  deletingAdmissionId !== null
                }
              >
                {updatingBedId !== null ||
                deletingBedId !== null ||
                deletingWardId !== null ||
                deletingAdmissionId !== null
                  ? "Please wait..."
                  : confirmAction.confirmLabel}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
