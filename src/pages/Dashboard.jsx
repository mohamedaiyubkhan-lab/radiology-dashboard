
import React, {
  useEffect,
  useState,
  useCallback,
  useMemo,
} from "react";

import "./Dashboard.css";

import {
  ClipboardList,
  FileText,
  Users,
  CheckCircle,
  Clock,
  Scan,
  CreditCard,
  Wallet,
  Search,
  X,
  CalendarDays,
  RotateCcw,
} from "lucide-react";

import {
  getData,
  ENTRY_KEY,
  CENTRE_KEY,
  BILLING_KEY,
} from "../utils/storage";

const PAYMENT_KEY = "hospitalPaymentData";

const safeArray = (value) =>
  Array.isArray(value) ? value : [];

const normalize = (value) =>
  String(value ?? "").trim().toLowerCase();

const normalizeText = (value) =>
  normalize(value).replace(/[^a-z0-9]/g, "");

const getPatientId = (item) =>
  String(
    item?.patientId ||
    item?.patientID ||
    item?.uhid ||
    item?.patient?.patientId ||
    item?.patient?.patientID ||
    item?.patient?.uhid ||
    item?.patient?.id ||
    item?.patientDetails?.patientId ||
    item?.patientInfo?.patientId ||
    ""
  ).trim();

const getPatientName = (item) =>
  String(
    item?.patientName ||
    item?.patient?.name ||
    item?.patient?.fullName ||
    item?.patientDetails?.name ||
    item?.patientInfo?.name ||
    item?.name ||
    ""
  ).trim();

const getBillId = (bill) =>
  String(
    bill?.id ||
    bill?._id ||
    bill?.billId ||
    bill?.invoiceId ||
    ""
  ).trim();

const getBillNumber = (bill) =>
  String(
    bill?.billNumber ||
    bill?.invoiceNumber ||
    bill?.invoiceNo ||
    ""
  ).trim();

const getAmount = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.max(0, amount) : 0;
};

const getBillAmount = (bill) =>
  getAmount(
    bill.amount ??
    bill.totalAmount ??
    bill.grandTotal
  );

const getStoredPaidAmount = (bill) =>
  getAmount(bill.paidAmount ?? bill.paid);

const getPaymentAmount = (payment) =>
  getAmount(
    payment.amount ??
    payment.paymentAmount ??
    payment.paidAmount ??
    payment.receivedAmount ??
    payment.transactionAmount
  );

const isRadiologyBill = (bill) =>
  normalize(bill.department).includes("radiology");

const getPaymentReference = (payment) => ({
  billId: String(
    payment.billId ||
    payment.invoiceId ||
    payment.bill?.id ||
    payment.invoice?.id ||
    payment.referenceId ||
    ""
  ).trim(),

  billNumber: String(
    payment.billNumber ||
    payment.invoiceNumber ||
    payment.invoiceNo ||
    payment.bill?.billNumber ||
    payment.invoice?.billNumber ||
    ""
  ).trim(),
});

// ==========================================
// DATE HELPERS
// ==========================================

// Always use local date for the dashboard.
const getTodayKey = () => {
  const today = new Date();

  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

// Convert different date formats to YYYY-MM-DD.
const getDateKey = (value) => {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";

    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  if (typeof value === "number") {
    const parsed = new Date(value);

    if (Number.isNaN(parsed.getTime())) return "";

    return getDateKey(parsed);
  }

  const text = String(value).trim();

  if (!text) return "";

  // YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss
  let match = text.match(
    /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/
  );

  if (match) {
    const year = match[1];
    const month = Number(match[2]);
    const day = Number(match[3]);

    if (
      month >= 1 &&
      month <= 12 &&
      day >= 1 &&
      day <= 31
    ) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
  match = text.match(
    /^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/
  );

  if (match) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = match[3];

    if (
      month >= 1 &&
      month <= 12 &&
      day >= 1 &&
      day <= 31
    ) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  const parsed = new Date(text);

  if (Number.isNaN(parsed.getTime())) return "";

  return getDateKey(parsed);
};

const addDays = (dateKey, amount) => {
  if (!dateKey) return "";

  const [year, month, day] = dateKey.split("-").map(Number);

  const date = new Date(year, month - 1, day);

  date.setDate(date.getDate() + amount);

  const resultYear = date.getFullYear();
  const resultMonth = String(date.getMonth() + 1).padStart(2, "0");
  const resultDay = String(date.getDate()).padStart(2, "0");

  return `${resultYear}-${resultMonth}-${resultDay}`;
};

// Get date from possible fields on a record or scan.
const getRecordDate = (item, parent = null) => {
  const candidates = [
    // Individual scan/request dates
    item?.requestDate,
    item?.requestedDate,
    item?.requestedAt,
    item?.scanDate,
    item?.testDate,
    item?.appointmentDate,
    item?.createdAt,
    item?.createdDate,
    item?.updatedAt,
    item?.reportDate,
    item?.date,
    item?.timestamp,

    // Nested request/appointment dates
    item?.request?.requestDate,
    item?.request?.requestedAt,
    item?.request?.date,
    item?.appointment?.appointmentDate,
    item?.appointment?.date,

    // Parent medical record dates
    parent?.requestDate,
    parent?.requestedDate,
    parent?.requestedAt,
    parent?.scanDate,
    parent?.testDate,
    parent?.appointmentDate,
    parent?.createdAt,
    parent?.createdDate,
    parent?.updatedAt,
    parent?.date,
    parent?.timestamp,
    parent?.recordDate,

    // Parent nested appointment/patient dates
    parent?.appointment?.appointmentDate,
    parent?.appointment?.date,
    parent?.patientDetails?.appointmentDate,
    parent?.patientInfo?.appointmentDate,
    parent?.patient?.appointmentDate,
    parent?.medicalRecord?.appointmentDate,
  ];

  for (const candidate of candidates) {
    const dateKey = getDateKey(candidate);

    if (dateKey) return dateKey;
  }

  return "";
};

const isWithinDateRange = (dateKey, start, end) => {
  if (!dateKey) return false;

  if (start && dateKey < start) return false;
  if (end && dateKey > end) return false;

  return true;
};

// ==========================================
// COMPONENT
// ==========================================

function Dashboard() {
  const [dashboardData, setDashboardData] = useState({
    requests: [],
    entries: [],
    reports: [],
    paymentRows: [],
  });

  const [patientIdSearch, setPatientIdSearch] = useState("");

  const [dateFilter, setDateFilter] = useState("all");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");

  // ==========================================
  // DATE RANGE
  // ==========================================

  const dateRange = useMemo(() => {
    const today = getTodayKey();

    switch (dateFilter) {
      case "today":
        return {
          start: today,
          end: today,
          valid: true,
        };

      case "yesterday": {
        const yesterday = addDays(today, -1);

        return {
          start: yesterday,
          end: yesterday,
          valid: true,
        };
      }

      case "last7":
        return {
          start: addDays(today, -6),
          end: today,
          valid: true,
        };

      case "last30":
        return {
          start: addDays(today, -29),
          end: today,
          valid: true,
        };

      case "custom":
        return {
          start: customStartDate,
          end: customEndDate,
          valid:
            Boolean(customStartDate) &&
            Boolean(customEndDate) &&
            customStartDate <= customEndDate,
        };

      default:
        return {
          start: "",
          end: "",
          valid: true,
        };
    }
  }, [dateFilter, customStartDate, customEndDate]);

  const filterByDate = useCallback(
    (items) => {
      if (dateFilter === "all") return items;

      if (!dateRange.valid) return [];

      return items.filter((item) =>
        isWithinDateRange(
          item.dateKey,
          dateRange.start,
          dateRange.end
        )
      );
    },
    [dateFilter, dateRange]
  );

  // ==========================================
  // LOAD DASHBOARD DATA
  // ==========================================

  const updateDashboard = useCallback(() => {
    const medicalRecords = safeArray(
      getData("doctorMedicalRecords")
    );

    const entries = safeArray(getData(ENTRY_KEY));
    const reports = safeArray(getData(CENTRE_KEY));

    const bills = safeArray(getData(BILLING_KEY));
    const payments = safeArray(getData(PAYMENT_KEY));

    // ========================================
    // 1. DOCTOR RADIOLOGY REQUESTS
    // ========================================

    const requests = [];

    medicalRecords.forEach((record, recordIndex) => {
      let scans = record?.radiologyRequests || [];

      if (typeof scans === "string") {
        scans = scans.trim()
          ? scans.split(",").map((item) => item.trim())
          : [];
      }

      if (!Array.isArray(scans)) return;

      scans.forEach((scan, scanIndex) => {
        const scanName =
          typeof scan === "string"
            ? scan.trim()
            : String(
              scan?.scanName ||
              scan?.testName ||
              scan?.name ||
              scan?.test ||
              scan?.scanType ||
              ""
            ).trim();

        if (!scanName) return;

        const requestId =
          `${record.id ?? recordIndex}-${scanIndex}-${scanName}`;

        const scanObject =
          typeof scan === "object" && scan !== null
            ? scan
            : null;

        const requestDate = getRecordDate(
          scanObject,
          record
        );

        requests.push({
          requestId,
          patientName:
            getPatientName(record) || "Unknown Patient",
          patientId: getPatientId(record),
          scanName,
          status: scanObject?.status || "Pending",
          dateKey: requestDate,
        });
      });
    });

    // ========================================
    // 2. REQUEST STATUS
    // ========================================

    let savedStatuses = {};

    try {
      const parsed = JSON.parse(
        localStorage.getItem("radiologyRequestStatuses") || "{}"
      );

      savedStatuses =
        parsed &&
          typeof parsed === "object" &&
          !Array.isArray(parsed)
          ? parsed
          : {};
    } catch {
      savedStatuses = {};
    }

    const requestsWithStatus = requests.map((request) => ({
      ...request,
      status:
        savedStatuses[request.requestId] || request.status,
    }));

    // ========================================
    // 3. RADIOLOGY BILLS
    // ========================================

    const radiologyBills = bills.filter(isRadiologyBill);

    // ========================================
    // 4. MATCH PAYMENTS
    // ========================================

    const getPaymentsForBill = (bill) => {
      const billId = getBillId(bill);
      const billNumber = getBillNumber(bill);

      if (!billId && !billNumber) return [];

      return payments.filter((payment) => {
        const reference = getPaymentReference(payment);

        const sameBillId =
          billId &&
          reference.billId &&
          billId === reference.billId;

        const sameBillNumber =
          billNumber &&
          reference.billNumber &&
          normalize(billNumber) ===
          normalize(reference.billNumber);

        return Boolean(sameBillId || sameBillNumber);
      });
    };

    // ========================================
    // 5. MATCH REQUESTS WITH BILLS
    // ========================================

    const paymentRows = requestsWithStatus.map((request) => {
      const matchingBills = radiologyBills.filter((bill) => {
        const requestPatientId = normalize(
          getPatientId(request)
        );

        const billPatientId = normalize(
          getPatientId(bill)
        );

        const samePatient =
          requestPatientId && billPatientId
            ? requestPatientId === billPatientId
            : (
              normalize(getPatientName(request)) !== "" &&
              normalize(getPatientName(request)) ===
              normalize(getPatientName(bill))
            );

        if (!samePatient) return false;

        const scanName = normalizeText(request.scanName);

        const serviceName = normalizeText(
          bill.serviceName ||
          bill.testName ||
          bill.scanName
        );

        if (!serviceName) return true;

        return (
          scanName === serviceName ||
          serviceName.includes(scanName) ||
          scanName.includes(serviceName)
        );
      });

      // ======================================
      // 6. PAYMENT CALCULATION
      // ======================================

      let totalAmount = 0;
      let paidAmount = 0;

      matchingBills.forEach((bill) => {
        totalAmount += getBillAmount(bill);

        const linkedPayments = getPaymentsForBill(bill);

        if (linkedPayments.length > 0) {
          const billPaid = linkedPayments.reduce(
            (sum, payment) => {
              const status = normalize(
                payment.paymentStatus || payment.status
              );

              if (
                [
                  "failed",
                  "cancelled",
                  "canceled",
                  "rejected",
                  "refunded",
                  "void",
                ].includes(status)
              ) {
                return sum;
              }

              return sum + getPaymentAmount(payment);
            },
            0
          );

          paidAmount += billPaid;
        } else {
          paidAmount += getStoredPaidAmount(bill);
        }
      });

      paidAmount = Math.min(paidAmount, totalAmount);

      const isPaid =
        matchingBills.length > 0 &&
        totalAmount > 0 &&
        paidAmount >= totalAmount;

      const balanceAmount = Math.max(
        0,
        totalAmount - paidAmount
      );

      return {
        ...request,
        totalAmount,
        paidAmount,
        balanceAmount,
        paymentStatus: isPaid ? "Paid" : "Unpaid",
      };
    });

    // ========================================
    // 7. REPORT ENTRIES AND CENTRE
    // ========================================

    const preparedEntries = entries.map((item) => ({
      ...item,
      dateKey: getRecordDate(item),
    }));

    const preparedReports = reports.map((item) => ({
      ...item,
      dateKey: getRecordDate(item),
    }));

    // ========================================
    // 8. UPDATE STATE
    // ========================================

    setDashboardData({
      requests: requestsWithStatus,
      entries: preparedEntries,
      reports: preparedReports,
      paymentRows,
    });
  }, []);

  // ==========================================
  // AUTOMATIC REFRESH
  // ==========================================

  useEffect(() => {
    updateDashboard();

    const relevantKeys = [
      BILLING_KEY,
      PAYMENT_KEY,
      "doctorMedicalRecords",
      ENTRY_KEY,
      CENTRE_KEY,
      "radiologyRequestStatuses",
    ];

    const handleStorage = (event) => {
      if (!event.key || relevantKeys.includes(event.key)) {
        updateDashboard();
      }
    };

    const handleUpdate = () => updateDashboard();

    window.addEventListener("storage", handleStorage);
    window.addEventListener("doctor-data-updated", handleUpdate);
    window.addEventListener("radiology-data-updated", handleUpdate);
    window.addEventListener("hospital-data-updated", handleUpdate);
    window.addEventListener("billing-data-updated", handleUpdate);
    window.addEventListener("focus", handleUpdate);

    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("doctor-data-updated", handleUpdate);
      window.removeEventListener("radiology-data-updated", handleUpdate);
      window.removeEventListener("hospital-data-updated", handleUpdate);
      window.removeEventListener("billing-data-updated", handleUpdate);
      window.removeEventListener("focus", handleUpdate);
    };
  }, [updateDashboard]);

  // ==========================================
  // FILTER REQUESTS, ENTRIES AND REPORTS
  // ==========================================

  const filteredRequests = useMemo(
    () => filterByDate(dashboardData.requests),
    [dashboardData.requests, filterByDate]
  );

  const filteredEntries = useMemo(
    () => filterByDate(dashboardData.entries),
    [dashboardData.entries, filterByDate]
  );

  const filteredReports = useMemo(
    () => filterByDate(dashboardData.reports),
    [dashboardData.reports, filterByDate]
  );

  // ==========================================
  // PAYMENT TABLE FILTER
  // ==========================================

  const filteredPaymentRows = useMemo(() => {
    return filterByDate(dashboardData.paymentRows).filter((row) =>
      normalize(row.patientId).includes(
        normalize(patientIdSearch)
      )
    );
  }, [
    dashboardData.paymentRows,
    filterByDate,
    patientIdSearch,
  ]);

  // ==========================================
  // DASHBOARD COUNTS
  // ==========================================

  const counts = useMemo(() => {
    const pending = filteredRequests.filter((request) =>
      ["pending", "in progress"].includes(
        normalize(request.status)
      )
    ).length;

    const paid = filteredRequests.filter((request) => {
      const paymentRow = dashboardData.paymentRows.find(
        (row) => row.requestId === request.requestId
      );

      return paymentRow?.paymentStatus === "Paid";
    }).length;

    const unpaid = filteredRequests.length - paid;

    return {
      requests: filteredRequests.length,
      entries: filteredEntries.length,
      reports: filteredReports.length,
      pending,
      paid,
      unpaid,
    };
  }, [
    filteredRequests,
    filteredEntries,
    filteredReports,
    dashboardData.paymentRows,
  ]);

  // ==========================================
  // RESET FILTERS
  // ==========================================

  const resetDateFilter = () => {
    setDateFilter("all");
    setCustomStartDate("");
    setCustomEndDate("");
  };

  // ==========================================
  // DASHBOARD CARDS
  // ==========================================

  const cards = [
    {
      label: "Doctor Requests",
      value: counts.requests,
      icon: ClipboardList,
      color: "purple",
    },
    {
      label: "Report Entries",
      value: counts.entries,
      icon: FileText,
      color: "blue",
    },
    {
      label: "Reports in Centre",
      value: counts.reports,
      icon: Users,
      color: "green",
    },
    {
      label: "Pending Requests",
      value: counts.pending,
      icon: Clock,
      color: "orange",
    },
    {
      label: "Paid Requests",
      value: counts.paid,
      icon: CheckCircle,
      color: "green",
    },
    {
      label: "Unpaid Requests",
      value: counts.unpaid,
      icon: Wallet,
      color: "orange",
    },
  ];

  // ==========================================
  // UI
  // ==========================================

  return (
    <div className="dashboard-page">

      {/* WELCOME BANNER */}

      <div className="welcome-banner">
        <div>
          <span>RADIOLOGY MANAGEMENT</span>
          <h1>Welcome to RadiologyCare</h1>
          <p>
            Manage scan requests, radiology findings and doctor reports in one place.
          </p>
        </div>

        <div className="banner-icon">
          <Scan size={65} />
        </div>
      </div>

      {/* DASHBOARD TITLE */}

      <div className="dashboard-section-title">
        <div>
          <h2>Dashboard Overview</h2>
          <p>Radiology activity and payment summary</p>
        </div>
      </div>

      {/* DATE FILTER */}

      <div className="radiology-date-filter-panel">
        <div className="radiology-date-filter-heading">
          <div className="radiology-date-filter-title">
            <CalendarDays size={21} />

            <div>
              <h3>Filter Dashboard by Date</h3>
              <p>Select a date range to view radiology activity</p>
            </div>
          </div>

          <button
            type="button"
            className="radiology-date-reset"
            onClick={resetDateFilter}
          >
            <RotateCcw size={15} />
            Reset Filter
          </button>
        </div>

        <div className="radiology-date-filter-controls">
          <div className="radiology-date-select-group">
            <label htmlFor="radiology-date-filter">
              Date Range
            </label>

            <select
              id="radiology-date-filter"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            >
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="last7">Last 7 Days</option>
              <option value="last30">Last 30 Days</option>
              <option value="custom">Custom Date Range</option>
            </select>
          </div>

          {dateFilter === "custom" && (
            <>
              <div className="radiology-date-select-group">
                <label htmlFor="radiology-start-date">
                  From Date
                </label>

                <input
                  id="radiology-start-date"
                  type="date"
                  value={customStartDate}
                  max={customEndDate || undefined}
                  onChange={(e) =>
                    setCustomStartDate(e.target.value)
                  }
                />
              </div>

              <div className="radiology-date-select-group">
                <label htmlFor="radiology-end-date">
                  To Date
                </label>

                <input
                  id="radiology-end-date"
                  type="date"
                  value={customEndDate}
                  min={customStartDate || undefined}
                  onChange={(e) =>
                    setCustomEndDate(e.target.value)
                  }
                />
              </div>
            </>
          )}
        </div>

        {dateFilter === "custom" && !dateRange.valid && (
          <p className="radiology-date-validation">
            Please select a valid From Date and To Date.
          </p>
        )}

        {dateFilter !== "all" && dateRange.valid && (
          <p className="radiology-date-active">
            Showing records from{" "}
            <strong>{dateRange.start}</strong>
            {" "}to{" "}
            <strong>{dateRange.end}</strong>
          </p>
        )}
      </div>

      {/* DASHBOARD CARDS */}

      <div className="dashboard-cards">
        {cards.map(({ label, value, icon: Icon, color }) => (
          <div className="dashboard-card" key={label}>
            <div className={`dashboard-card-icon ${color}`}>
              <Icon size={23} />
            </div>

            <div>
              <p>{label}</p>
              <h2>{value}</h2>
            </div>
          </div>
        ))}
      </div>

      {/* PAYMENT STATUS */}

      <div className="info-panel radiology-payment-panel">
        <div className="panel-heading">
          <div>
            <h3>Radiology Payment Status</h3>
            <p>
              Search patients and view their radiology payment details
            </p>
          </div>

          <CreditCard size={24} />
        </div>

        {/* PATIENT ID SEARCH */}

        <div className="radiology-search-row">
          <div className="radiology-search-box">
            <Search size={19} />

            <input
              type="text"
              placeholder="Enter Patient ID to search..."
              value={patientIdSearch}
              onChange={(e) =>
                setPatientIdSearch(e.target.value)
              }
            />

            {patientIdSearch && (
              <button
                type="button"
                className="radiology-search-clear"
                onClick={() => setPatientIdSearch("")}
                title="Clear search"
              >
                <X size={18} />
              </button>
            )}
          </div>

          <span className="radiology-search-count">
            {filteredPaymentRows.length} result(s)
          </span>
        </div>

        {/* PAYMENT TABLE */}

        <div className="radiology-payment-table-wrapper">
          <table className="radiology-payment-table">
            <thead>
              <tr>
                <th>Patient Name</th>
                <th>Patient ID</th>
                <th>Scan / Test</th>
                <th>Bill Amount</th>
                <th>Paid Amount</th>
                <th>Balance</th>
                <th>Payment Status</th>
              </tr>
            </thead>

            <tbody>
              {filteredPaymentRows.length > 0 ? (
                filteredPaymentRows.map((row) => (
                  <tr key={row.requestId}>
                    <td>{row.patientName}</td>

                    <td>
                      <strong>{row.patientId || "—"}</strong>
                    </td>

                    <td>{row.scanName}</td>

                    <td>
                      ₹{row.totalAmount.toLocaleString("en-IN")}
                    </td>

                    <td>
                      ₹{row.paidAmount.toLocaleString("en-IN")}
                    </td>

                    <td>
                      ₹{row.balanceAmount.toLocaleString("en-IN")}
                    </td>

                    <td>
                      <span
                        className={`radiology-payment-status ${row.paymentStatus === "Paid"
                            ? "paid"
                            : "unpaid"
                          }`}
                      >
                        {row.paymentStatus}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="empty-payment-row">
                    {dateFilter === "custom" && !dateRange.valid
                      ? "Select a valid custom date range."
                      : patientIdSearch.trim()
                        ? "No patient found with this Patient ID."
                        : "No radiology requests available for this date range."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* DASHBOARD INFORMATION */}

      <div className="dashboard-info-grid">

        <div className="info-panel">
          <div className="panel-heading">
            <h3>Radiology Workflow</h3>
            <span>Overview</span>
          </div>

          <div className="workflow-item">
            <div className="workflow-icon purple">
              <ClipboardList size={19} />
            </div>

            <div>
              <strong>Doctor Request</strong>
              <p>Register and track scan requests</p>
            </div>

            <CheckCircle size={19} className="workflow-check" />
          </div>

          <div className="workflow-item">
            <div className="workflow-icon blue">
              <FileText size={19} />
            </div>

            <div>
              <strong>Report Entry</strong>
              <p>Record scan findings and details</p>
            </div>

            <CheckCircle size={19} className="workflow-check" />
          </div>

          <div className="workflow-item">
            <div className="workflow-icon green">
              <Users size={19} />
            </div>

            <div>
              <strong>Report Centre</strong>
              <p>Manage reports for doctors</p>
            </div>

            <CheckCircle size={19} className="workflow-check" />
          </div>
        </div>

        <div className="info-panel quick-panel">
          <div className="panel-heading">
            <h3>System Summary</h3>
          </div>

          <div className="summary-line">
            <span>Total scan requests</span>
            <strong>{counts.requests}</strong>
          </div>

          <div className="summary-line">
            <span>Reports entered</span>
            <strong>{counts.entries}</strong>
          </div>

          <div className="summary-line">
            <span>Reports available</span>
            <strong>{counts.reports}</strong>
          </div>

          <div className="summary-line">
            <span>Pending requests</span>
            <strong>{counts.pending}</strong>
          </div>

          <div className="summary-line">
            <span>Paid requests</span>
            <strong>{counts.paid}</strong>
          </div>

          <div className="summary-line">
            <span>Unpaid requests</span>
            <strong>{counts.unpaid}</strong>
          </div>
        </div>

      </div>
    </div>
  );
}

export default Dashboard;
