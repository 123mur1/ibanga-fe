"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { RequireAuth } from "@/components/require-auth";
import { DashboardWelcomeCard } from "@/components/ui";
import { computeKpis, type AnalyticsInput } from "@/features/admin-platform/analytics";
import { useNow } from "@/features/admin-platform/use-now";
import {
  ChartCard,
  ColumnChart,
  DataTable,
  EmptyState,
  fmt,
  Funnel,
  Heatmap,
  KpiTile,
  LiveFigure,
  RankedBars,
  ShareBar,
  SplitBars,
  TrendChart,
} from "@/features/admin-dashboard/charts";
import {
  capacityHistogram,
  cargoMix,
  change,
  corridors,
  CURRENCY,
  destinationCountries,
  earliestDay,
  fleetByType,
  funnel,
  inPeriod,
  isoInterval,
  isPaid,
  isReleased,
  paymentMethodMix,
  paymentPipeline,
  PERIOD_OPTIONS,
  periodFigures,
  pointChange,
  resolvePeriod,
  ROLE_LABEL,
  series,
  snapshot,
  statusMix,
  TIME_ZONE_LABEL,
  topImporters,
  topOwners,
  usersByRole,
  verificationMix,
  weekdayHourMatrix,
  type DashboardInput,
  type Leader,
  type PeriodKey,
} from "@/features/admin-dashboard/metrics";
import {
  BOOKING_COLUMNS,
  bookingRow,
  downloadCsv,
  downloadExcel,
  downloadPdf,
  isoStamp,
  type Report,
  type ReportSection,
} from "@/features/admin-dashboard/reports";
import { useOps } from "@/hooks/use-ops";
import { useIbanga } from "@/lib/store";
import { PAYMENT_METHOD_LABEL } from "@/lib/types";
import { pendingDocuments } from "@/lib/booking-stage";

type ReportKind = "summary" | "bookings" | "payments" | "trucks" | "users" | "owners" | "corridors" | "disputes" | "refunds";

const REPORTS: { kind: ReportKind; label: string; description: string }[] = [
  { kind: "summary", label: "Executive summary", description: "Every headline figure against the previous period, plus status, funnel, corridors, cargo, payments, fleet, users, leaders and operational risk." },
  { kind: "bookings", label: "Booking register", description: "One row per booking created in the period: parties, route, dates, distance, price and payment." },
  { kind: "payments", label: "Payments & commission", description: "Every payment received in the period with receipt, method, escrow status, commission and owner share." },
  { kind: "trucks", label: "Fleet register", description: "Every truck with type, capacity, owner, verification, availability and its bookings and value in the period." },
  { kind: "users", label: "User directory", description: "Every account with role, status, registration date and booking activity in the period." },
  { kind: "owners", label: "Truck owner performance", description: "Bookings, completion rate, booking value, commission and rating per owner for the period." },
  { kind: "corridors", label: "Corridor analysis", description: "Bookings and booking value per pickup → destination corridor in the period." },
  { kind: "disputes", label: "Disputes", description: "Disputes raised in the period with status, reason and resolution time." },
  { kind: "refunds", label: "Refunds", description: "Refund requests in the period with amounts requested and approved, and payout state." },
];

const ICONS = {
  csv: <path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3" />,
  pdf: <><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 14h6M10 17h6" /></>,
  xls: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 10h16M10 4v16" /></>,
};

function SectionHeading({ id, title, description }: { id: string; title: string; description: string }) {
  return (
    <div className="mb-4 mt-10 flex flex-wrap items-end justify-between gap-2 border-b border-line pb-3" id={id}>
      <div>
        <h2 className="font-display text-xl font-semibold tracking-tight text-navy">{title}</h2>
        <p className="mt-0.5 text-sm text-muted">{description}</p>
      </div>
    </div>
  );
}

function LeaderTable({ leaders, kind }: { leaders: Leader[]; kind: "owner" | "importer" }) {
  if (!leaders.length) return <EmptyState>No bookings in this period.</EmptyState>;
  const maxValue = Math.max(1, ...leaders.map((leader) => leader.valueRwf));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-130 border-collapse text-sm">
        <caption className="sr-only">{kind === "owner" ? "Top truck owners" : "Top importers"} by booking value</caption>
        <thead>
          <tr className="text-xs uppercase tracking-wide text-muted">
            <th scope="col" className="w-8 py-2 text-left font-semibold">#</th>
            <th scope="col" className="py-2 text-left font-semibold">{kind === "owner" ? "Owner" : "Importer"}</th>
            <th scope="col" className="py-2 text-right font-semibold">Bookings</th>
            <th scope="col" className="py-2 text-right font-semibold">Completed</th>
            <th scope="col" className="py-2 pl-4 text-left font-semibold">Booking value ({CURRENCY})</th>
            {kind === "owner" ? <th scope="col" className="py-2 text-right font-semibold">Rating</th> : null}
          </tr>
        </thead>
        <tbody>
          {leaders.map((leader, index) => (
            <tr key={leader.id} className="border-t border-line">
              <td className="py-2 tabular-nums text-muted">{index + 1}</td>
              <th scope="row" className="py-2 text-left font-normal">
                <span className="block font-semibold text-navy">{leader.name}</span>
                <span className="block text-xs text-muted">{leader.detail}</span>
              </th>
              <td className="py-2 text-right tabular-nums text-navy">{fmt.int(leader.bookings)}</td>
              <td className="py-2 text-right tabular-nums text-muted">{fmt.pct(leader.completionRate, 0)}</td>
              <td className="py-2 pl-4">
                <div className="flex items-center gap-2">
                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-background">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${(leader.valueRwf / maxValue) * 100}%` }} />
                  </div>
                  <span className="tabular-nums text-navy">{fmt.int(leader.valueRwf)}</span>
                </div>
              </td>
              {kind === "owner" ? <td className="py-2 text-right tabular-nums text-muted">{leader.rating === null ? "—" : `${leader.rating.toFixed(1)} / 5`}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AdminHome() {
  const { trucks, bookings, disputes, refunds, reviews, users, adminCommission: commission, currentUser, refreshMarketplace } = useIbanga();
  const ops = useOps();
  const now = useNow();
  const [periodKey, setPeriodKey] = useState<PeriodKey>("30d");
  const [reportKind, setReportKind] = useState<ReportKind>("summary");
  const [refreshing, setRefreshing] = useState(false);

  const input: DashboardInput = useMemo(() => ({ users, trucks, bookings, disputes, refunds, reviews }), [users, trucks, bookings, disputes, refunds, reviews]);
  const period = useMemo(() => resolvePeriod(periodKey, new Date(now), earliestDay(input)), [periodKey, now, input]);
  const current = useMemo(() => periodFigures(input, period), [input, period]);
  const previous = useMemo(() => (period.previous ? periodFigures(input, period.previous) : null), [input, period]);
  const live = useMemo(() => snapshot(input), [input]);
  const inRange = useMemo(() => bookings.filter((booking) => inPeriod(booking.createdAt, period)), [bookings, period]);
  const opsKpis = useMemo(() => {
    const analyticsInput: AnalyticsInput = { users, trucks, bookings, refunds, disputes, ops, now: new Date(now) };
    return computeKpis(analyticsInput, { from: period.start, to: period.end, shipmentStatus: "" });
  }, [users, trucks, bookings, refunds, disputes, ops, now, period]);

  const paymentSeries = series(bookings.filter(isPaid), (booking) => booking.payment!.paidAt, period, (booking) => booking.payment!.amountRwf);
  const commissionSeries = series(bookings.filter(isReleased), (booking) => booking.payment!.releasedAt ?? booking.payment!.paidAt, period, (booking) => booking.payment!.commissionRwf);
  const bookingSeries = series(bookings, (booking) => booking.createdAt, period);
  const userSeries = series(users.filter((user) => user.role !== "ADMIN"), (user) => user.createdAt, period);
  const roleSeries = (["IMPORTER", "TRUCK_OWNER", "DRIVER"] as const).map((role) => ({
    role,
    points: series(users.filter((user) => user.role === role), (user) => user.createdAt, period),
  }));
  const disputeSeries = series(disputes, (dispute) => dispute.createdAt, period);
  const refundSeries = series(refunds, (refund) => refund.createdAt, period);
  const incidentSeries = series(ops.incidents, (incident) => incident.createdAt, period);

  const statuses = statusMix(inRange);
  const stages = funnel(inRange);
  const routes = corridors(inRange);
  const cargo = cargoMix(inRange);
  const countries = destinationCountries(inRange);
  const methods = paymentMethodMix(bookings.filter((booking) => isPaid(booking) && inPeriod(booking.payment!.paidAt, period)));
  const pipeline = paymentPipeline(bookings);
  const fleet = fleetByType(trucks);
  const verification = verificationMix(trucks);
  const capacity = capacityHistogram(trucks);
  const roles = usersByRole(users);
  const heat = weekdayHourMatrix(inRange);
  const owners = topOwners(input, inRange);
  const importers = topImporters(input, inRange);

  const comparison = period.previous ? "previous period" : null;
  const periodText = `${period.label} · ${isoInterval(period)}`;
  const granularityText = period.granularity === "day" ? "per day" : period.granularity === "week" ? "per week (Monday start)" : "per month";
  const firstName = (currentUser?.name ?? "").split(" ")[0] || "there";
  const spark = (points: { value: number }[]) => points.map((point) => point.value);
  const seriesTable = (points: { range: string; value: number; previous?: number }[], unit: string, format: (value: number) => string = fmt.int) => ({
    columns: period.previous ? ["Period", `This period (${unit})`, `Previous period (${unit})`, "Change"] : ["Period", unit],
    rows: points.map((point) => period.previous
      ? [point.range, format(point.value), format(point.previous ?? 0), fmt.pct(change(point.value, point.previous ?? 0))]
      : [point.range, format(point.value)]),
  });

  const names = useMemo(() => {
    const userName = new Map(users.map((user) => [user.id, user.name]));
    const truckById = new Map(trucks.map((truck) => [truck.id, truck]));
    return (booking: (typeof bookings)[number]) => {
      const truck = truckById.get(booking.truckId);
      return {
        importer: userName.get(booking.importerId) ?? booking.importerId,
        owner: truck ? userName.get(truck.ownerId) ?? truck.owner?.name ?? truck.ownerId : "",
        plate: truck?.plateNumber ?? booking.truckId,
      };
    };
  }, [users, trucks]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await refreshMarketplace();
    } finally {
      setRefreshing(false);
    }
  }

  function keyFigureRows() {
    const rows: [string, string, number | null, number | null | undefined][] = [
      ["Payment volume", CURRENCY, current.paymentVolumeRwf, previous?.paymentVolumeRwf],
      ["Payments received", "count", current.payments, previous?.payments],
      ["Platform commission (released)", CURRENCY, current.commissionRwf, previous?.commissionRwf],
      ["Bookings created", "count", current.bookings, previous?.bookings],
      ["Gross booking value", CURRENCY, current.grossBookingValueRwf, previous?.grossBookingValueRwf],
      ["Average booking value", CURRENCY, current.averageBookingValueRwf === null ? null : Math.round(current.averageBookingValueRwf), previous?.averageBookingValueRwf === null || previous === null ? null : Math.round(previous.averageBookingValueRwf)],
      ["Completion rate", "%", current.completionRate, previous?.completionRate],
      ["Cancellation and rejection rate", "%", current.cancellationRate, previous?.cancellationRate],
      ["Dispute rate", "%", current.disputeRate, previous?.disputeRate],
      ["Disputes raised", "count", current.disputesRaised, previous?.disputesRaised],
      ["Refund requests", "count", current.refundsRequested, previous?.refundsRequested],
      ["Refunds approved", CURRENCY, current.refundsApprovedRwf, previous?.refundsApprovedRwf],
      ["New users (excluding administrators)", "count", current.newUsers, previous?.newUsers],
      ["New importers", "count", current.newImporters, previous?.newImporters],
      ["New truck owners", "count", current.newOwners, previous?.newOwners],
      ["New drivers", "count", current.newDrivers, previous?.newDrivers],
      ["Trucks booked", "count", current.trucksBooked, previous?.trucksBooked],
      ["Freight distance", "km", current.freightKm, previous?.freightKm],
      ["Average trip distance", "km", current.averageTripKm === null ? null : Math.round(current.averageTripKm), previous?.averageTripKm === null || previous === null ? null : Math.round(previous.averageTripKm)],
      ["Median time to owner acceptance", "hours", current.medianHoursToAccept === null ? null : Number(current.medianHoursToAccept.toFixed(2)), previous?.medianHoursToAccept === null || previous === null ? null : Number(previous.medianHoursToAccept.toFixed(2))],
      ["Reviews received", "count", current.reviews, previous?.reviews],
      ["Average rating", "out of 5", current.averageRating === null ? null : Number(current.averageRating.toFixed(2)), previous?.averageRating === null || previous === null ? null : Number(previous.averageRating.toFixed(2))],
    ];
    return rows.map(([measure, unit, now, before]) => {
      const rounded = (value: number | null | undefined) => (value === null || value === undefined ? "" : unit === "%" ? Number(value.toFixed(1)) : value);
      const isRate = unit === "%";
      const delta = isRate ? pointChange(now, before) : change(now, before);
      return [measure, unit, rounded(now), period.previous ? rounded(before) : "", delta === null || !period.previous ? "" : Number(delta.toFixed(1)), delta === null || !period.previous ? "" : isRate ? "pp" : "%"];
    });
  }

  function buildReport(kind: ReportKind): Report {
    const title = REPORTS.find((report) => report.kind === kind)!.label;
    const base = { kind, title, period, preparedBy: currentUser ? `${currentUser.name} <${currentUser.email}>` : "Administrator" };
    const share = (rows: { label: string; value: number; share: number; secondary?: number }[], valueLabel: string, secondaryLabel?: string): ReportSection["rows"] =>
      rows.map((row) => [row.label, row.value, Number(row.share.toFixed(1)), ...(secondaryLabel ? [row.secondary ?? ""] : [])]);
    let sections: ReportSection[] = [];

    if (kind === "summary") {
      sections = [
        { title: "Key figures", note: "Change is (this period − previous) ÷ previous, in %. For rates it is the difference in percentage points (pp). Blank when there is no base to compare with.", columns: ["Measure", "Unit", "This period", "Previous period", "Change", "Change unit"], rows: keyFigureRows() },
        {
          title: "Live position",
          note: `Current state at export time, not limited to the period.`,
          columns: ["Measure", "Value"],
          rows: [
            ["Trips accepted, on the road or delivered", live.liveTrips],
            ["Bookings awaiting owner response", live.awaitingOwner],
            [`Money held in escrow (${CURRENCY})`, live.escrowRwf],
            ["Open disputes", live.openDisputes],
            ["Refund requests awaiting decision", live.pendingRefunds],
            [`Commission available to withdraw (${CURRENCY})`, commission?.availableRwf ?? ""],
            [`Commission earned to date (${CURRENCY})`, commission?.totalEarnedRwf ?? ""],
            ["Trucks listed", live.trucks],
            ["Trucks available", live.availableTrucks],
            ["Trucks without approved documents", live.unverifiedTrucks],
            ["Fleet capacity (tonnes)", live.fleetCapacityTons],
            ["Users (excluding administrators)", live.users],
            ["Suspended users", live.suspendedUsers],
          ],
        },
        { title: "Bookings by status", columns: ["Status", "Bookings", "Share (%)"], rows: share(statuses, "Bookings") },
        { title: "Booking funnel", note: "How far bookings created in the period progressed. Rejected and cancelled bookings stop at Requested.", columns: ["Stage", "Bookings", "Share of requests (%)", "Continued from previous stage (%)"], rows: stages.map((stage) => [stage.label, stage.value, Number(stage.ofFirst.toFixed(1)), Number(stage.ofPrevious.toFixed(1))]) },
        { title: "Top corridors", columns: ["Corridor", "Bookings", "Share (%)", `Booking value (${CURRENCY})`], rows: share(routes, "Bookings", "value") },
        { title: "Cargo types", columns: ["Cargo type", "Bookings", "Share (%)", `Booking value (${CURRENCY})`], rows: share(cargo, "Bookings", "value") },
        { title: "Destination countries", columns: ["Country", "Bookings", "Share (%)"], rows: share(countries, "Bookings") },
        { title: "Payment methods", columns: ["Method", `Amount (${CURRENCY})`, "Share (%)", "Payments"], rows: share(methods, "Amount", "count") },
        { title: "Payment pipeline (all time)", columns: ["Payment status", `Amount (${CURRENCY})`, "Share (%)", "Payments"], rows: share(pipeline, "Amount", "count") },
        { title: "Fleet by truck type", columns: ["Truck type", "Trucks", "Available", "Unavailable", "Capacity (tonnes)"], rows: fleet.map((row) => [row.label, row.total, row.available, row.unavailable, row.capacityTons]) },
        { title: "Truck verification", columns: ["Verification", "Trucks", "Share (%)"], rows: share(verification, "Trucks") },
        { title: "Users by role", columns: ["Role", "Users", "Share (%)", "Suspended"], rows: share(roles, "Users", "suspended") },
        { title: "Top truck owners", columns: ["Owner", "Trucks", "Bookings", "Completion rate (%)", `Booking value (${CURRENCY})`, `Commission (${CURRENCY})`, "Rating (of 5)"], rows: owners.map((leader) => [leader.name, leader.detail, leader.bookings, leader.completionRate === null ? "" : Number(leader.completionRate.toFixed(1)), leader.valueRwf, leader.commissionRwf, leader.rating === null ? "" : Number(leader.rating.toFixed(2))]) },
        { title: "Top importers", columns: ["Importer", "Company or location", "Bookings", "Completion rate (%)", `Booking value (${CURRENCY})`], rows: importers.map((leader) => [leader.name, leader.detail, leader.bookings, leader.completionRate === null ? "" : Number(leader.completionRate.toFixed(1)), leader.valueRwf]) },
        {
          title: "Operations and risk",
          columns: ["Measure", "Value"],
          rows: [
            ["Active shipments", opsKpis.activeShipments],
            ["Completed shipments", opsKpis.completedShipments],
            ["Cancelled shipments", opsKpis.cancelledShipments],
            ["Incidents reported", opsKpis.incidents],
            ["Open incidents", opsKpis.openIncidents],
            ["Accidents", opsKpis.accidents],
            ["Insurance claims", opsKpis.insuranceClaims],
            ["Pending settlements", opsKpis.pendingSettlementsCount],
            [`Pending settlements (${CURRENCY})`, opsKpis.pendingSettlementsRwf],
            ["Failed payouts", opsKpis.failedPayouts],
            ["Reconciliation discrepancies", opsKpis.reconciliationDiscrepancies],
            ["Pending verifications", opsKpis.pendingVerifications],
            ["Document expiry alerts", opsKpis.documentAlerts],
          ],
        },
      ];
    } else if (kind === "bookings") {
      sections = [{ title: "Booking register", note: `${inRange.length} bookings created in the period.`, columns: BOOKING_COLUMNS, rows: inRange.map((booking) => bookingRow(booking, names(booking))) }];
    } else if (kind === "payments") {
      const paid = bookings.filter((booking) => booking.payment && inPeriod(booking.payment.paidAt, period));
      sections = [{
        title: "Payments and commission",
        note: `${paid.length} payments received in the period. Commission counts as platform revenue once released.`,
        columns: ["Receipt", "Booking ID", "Paid (ISO 8601)", "Payer", "Method", "Account", "Status", `Amount (${CURRENCY})`, `Deposit (${CURRENCY})`, `Balance (${CURRENCY})`, `Commission (${CURRENCY})`, `Owner share (${CURRENCY})`, "Released (ISO 8601)", "Refunded (ISO 8601)"],
        rows: paid.map((booking) => {
          const payment = booking.payment!;
          return [payment.receiptNumber, booking.id, isoStamp(payment.paidAt), payment.payerName, PAYMENT_METHOD_LABEL[payment.method] ?? payment.method, payment.accountMask, payment.status, payment.amountRwf, payment.depositRwf ?? "", payment.balanceRwf ?? "", payment.commissionRwf, payment.ownerAmountRwf, isoStamp(payment.releasedAt), isoStamp(payment.refundedAt)];
        }),
      }];
    } else if (kind === "trucks") {
      sections = [{
        title: "Fleet register",
        note: "Truck details are current; bookings and value are for the period.",
        columns: ["Truck ID", "Plate number", "Type", "Category", "Capacity (tonnes)", "Owner", "Status", "Verification", "Current location", `Rate per km (${CURRENCY})`, "Delivers to", "Bookings in period", `Booking value in period (${CURRENCY})`],
        rows: trucks.map((truck) => {
          const list = inRange.filter((booking) => booking.truckId === truck.id);
          return [truck.id, truck.plateNumber, truck.truckType, truck.category ?? "", truck.capacity, truck.owner?.name ?? users.find((user) => user.id === truck.ownerId)?.name ?? truck.ownerId, truck.status, truck.verification ?? "NOT_SUBMITTED", truck.currentLocation, truck.pricePerKmRwf ?? "", (truck.destinations ?? []).join("; "), list.length, list.reduce((total, booking) => total + (booking.agreedPriceRwf ?? 0), 0)];
        }),
      }];
    } else if (kind === "users") {
      sections = [{
        title: "User directory",
        note: "All accounts. Booking counts are for the period (as importer, or on the owner's trucks).",
        columns: ["User ID", "Name", "Email", "Phone", "Role", "Status", "Location", "Company", "Registered (ISO 8601)", "Bookings in period"],
        rows: users.map((user) => {
          const ownTrucks = new Set(trucks.filter((truck) => truck.ownerId === user.id).map((truck) => truck.id));
          const count = inRange.filter((booking) => booking.importerId === user.id || ownTrucks.has(booking.truckId)).length;
          return [user.id, user.name, user.email, user.phone, ROLE_LABEL[user.role], user.active === false ? "Suspended" : "Active", user.location, user.company ?? "", isoStamp(user.createdAt), count];
        }),
      }];
    } else if (kind === "owners") {
      const all = topOwners(input, inRange, Number.MAX_SAFE_INTEGER);
      sections = [{ title: "Truck owner performance", columns: ["Owner", "Trucks", "Bookings", "Completed", "Completion rate (%)", `Booking value (${CURRENCY})`, `Commission (${CURRENCY})`, "Rating (of 5)"], rows: all.map((leader) => [leader.name, leader.detail, leader.bookings, leader.completed, leader.completionRate === null ? "" : Number(leader.completionRate.toFixed(1)), leader.valueRwf, leader.commissionRwf, leader.rating === null ? "" : Number(leader.rating.toFixed(2))]) }];
    } else if (kind === "corridors") {
      sections = [
        { title: "Corridors", columns: ["Corridor", "Bookings", "Share (%)", `Booking value (${CURRENCY})`], rows: share(corridors(inRange, Number.MAX_SAFE_INTEGER), "Bookings", "value") },
        { title: "Destination countries", columns: ["Country", "Bookings", "Share (%)"], rows: share(destinationCountries(inRange, Number.MAX_SAFE_INTEGER), "Bookings") },
      ];
    } else if (kind === "disputes") {
      const list = disputes.filter((dispute) => inPeriod(dispute.createdAt, period));
      sections = [{
        title: "Disputes",
        columns: ["Dispute ID", "Booking ID", "Raised by", "Raised (ISO 8601)", "Status", "Reason", "Resolved (ISO 8601)", "Days to resolve", "Resolution notes"],
        rows: list.map((dispute) => [dispute.id, dispute.bookingId, users.find((user) => user.id === dispute.raisedBy)?.name ?? dispute.raisedBy, isoStamp(dispute.createdAt), dispute.status, dispute.reason, isoStamp(dispute.resolvedAt), dispute.resolvedAt ? Number(((new Date(dispute.resolvedAt).getTime() - new Date(dispute.createdAt).getTime()) / 86_400_000).toFixed(1)) : "", dispute.resolutionNotes]),
      }];
    } else {
      const list = refunds.filter((refund) => inPeriod(refund.createdAt, period));
      sections = [{
        title: "Refunds",
        columns: ["Refund ID", "Booking ID", "Importer", "Requested (ISO 8601)", "Reason", "Status", `Requested (${CURRENCY})`, `Approved (${CURRENCY})`, "Refund to", "Payout", "Decided (ISO 8601)"],
        rows: list.map((refund) => [refund.ref ?? refund.id, refund.bookingId, users.find((user) => user.id === refund.importerId)?.name ?? refund.importerId, isoStamp(refund.createdAt), refund.reason, refund.status, refund.amountRwf, refund.status === "APPROVED" ? refund.approvedAmountRwf ?? refund.amountRwf : "", refund.refundTo, refund.payoutState ?? "", isoStamp(refund.resolvedAt)]),
      }];
    }
    return { ...base, sections };
  }

  function exportReport(format: "csv" | "xls" | "pdf") {
    const report = buildReport(reportKind);
    if (format === "csv") downloadCsv(report);
    else if (format === "xls") downloadExcel(report);
    else downloadPdf(report);
  }

  const selectedReport = REPORTS.find((report) => report.kind === reportKind)!;
  const documentsToCheck = bookings.filter((booking) => booking.status === "ACCEPTED").reduce((sum, booking) => sum + pendingDocuments(booking).length, 0);
  const driversToApprove = ops.drivers.filter((driver) => driver.verification === "PENDING").length;
  const approvalsWaiting = documentsToCheck + driversToApprove;
  const attention = live.openDisputes + live.pendingRefunds + opsKpis.failedPayouts + opsKpis.reconciliationDiscrepancies + approvalsWaiting;

  return (
    <RequireAuth role="ADMIN">
      <DashboardShell role="ADMIN">
        <DashboardWelcomeCard
          title={`Hello, ${firstName}.`}
          description={
            attention
              ? `${fmt.int(attention)} ${attention === 1 ? "item needs" : "items need"} a decision: approvals, disputes, refunds, failed payouts or reconciliation issues.`
              : "Nothing is waiting for a decision. Platform performance for the selected period is below."
          }
          actions={
            <>
              <Link href="/dashboard/admin/approvals" className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-brand-dark transition hover:bg-brand-soft">
                Approvals
                {approvalsWaiting ? <span className="rounded-full bg-warn px-2 py-0.5 text-xs font-bold text-white">{approvalsWaiting}</span> : null}
              </Link>
              <Link href="/dashboard/admin/disputes?status=OPEN" className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-brand-dark transition hover:bg-brand-soft">
                Review disputes
                {live.openDisputes ? <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">{live.openDisputes}</span> : null}
              </Link>
              <a href="#reports" className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/15">
                Generate a report
              </a>
            </>
          }
          metric={fmt.int(live.liveTrips)}
          metricLabel="trips in motion"
        />

        {approvalsWaiting ? (
          <Link
            href="/dashboard/admin/approvals"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warn/30 bg-warn-soft px-4 py-3 transition hover:border-warn/50"
          >
            <span className="text-sm text-navy">
              <strong className="font-semibold">Waiting for your approval:</strong>{" "}
              {[
                documentsToCheck ? `${fmt.int(documentsToCheck)} booking ${documentsToCheck === 1 ? "document" : "documents"} (trips cannot start until checked)` : "",
                driversToApprove ? `${fmt.int(driversToApprove)} ${driversToApprove === 1 ? "driver" : "drivers"}` : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            <span className="text-sm font-semibold text-brand-dark">Review now →</span>
          </Link>
        ) : null}

        {/* Period selector */}
        <div className="sticky top-0 z-20 -mx-4 mt-5 border-b border-line bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="radiogroup" aria-label="Reporting period" className="inline-flex flex-wrap rounded-lg border border-line bg-card p-1 shadow-soft">
              {PERIOD_OPTIONS.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  role="radio"
                  aria-checked={periodKey === option.key}
                  title={option.label}
                  onClick={() => setPeriodKey(option.key)}
                  className={`rounded-md px-3 py-1.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand ${periodKey === option.key ? "bg-brand text-white" : "text-muted hover:text-navy"}`}
                >
                  {option.short}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
              <span><span className="font-semibold text-navy">{periodText}</span></span>
              {period.previous ? <span>Compared with {isoInterval(period.previous)}</span> : <span>No comparison for all time</span>}
              <span>{TIME_ZONE_LABEL} · {CURRENCY}</span>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 rounded-md border border-line bg-card px-2.5 py-1 font-semibold text-navy transition hover:border-brand/40 disabled:opacity-60"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={refreshing ? "animate-spin" : ""}>
                  <path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" />
                </svg>
                {refreshing ? "Refreshing…" : "Refresh"}
              </button>
            </div>
          </div>
        </div>

        {/* Live position */}
        <SectionHeading id="live" title="Live position" description="Current state of the marketplace right now, independent of the period." />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <LiveFigure label="Trips in motion" value={fmt.int(live.liveTrips)} detail={`${fmt.int(live.inTransit)} on the road`} href="/dashboard/admin/bookings?status=ACCEPTED,IN_PROGRESS,DELIVERED" />
          <LiveFigure label="Awaiting owner" value={fmt.int(live.awaitingOwner)} detail="Pending booking requests" href="/dashboard/admin/bookings?status=PENDING" tone={live.awaitingOwner ? "warn" : "neutral"} />
          <LiveFigure label="Held in escrow" value={fmt.rwfCompact(live.escrowRwf)} detail={`${fmt.int(live.escrowCount)} payments`} href="/dashboard/admin/payments?status=HELD" />
          <LiveFigure label="Open disputes" value={fmt.int(live.openDisputes)} detail="Need a decision" href="/dashboard/admin/disputes?status=OPEN" tone={live.openDisputes ? "bad" : "neutral"} />
          <LiveFigure label="Refund requests" value={fmt.int(live.pendingRefunds)} detail={fmt.rwfCompact(live.pendingRefundsRwf)} href="/dashboard/admin/refunds" tone={live.pendingRefunds ? "warn" : "neutral"} />
          <LiveFigure label="Commission available" value={commission ? fmt.rwfCompact(commission.availableRwf) : "—"} detail={commission ? `${fmt.rwfCompact(commission.totalEarnedRwf)} earned to date` : "Loading"} href="/dashboard/admin/payments?status=RELEASED" />
        </div>

        {/* Headline figures */}
        <SectionHeading id="performance" title="Performance" description={`Headline figures for ${period.label.toLowerCase()}${period.previous ? ", with change against the previous period of equal length" : ""}.`} />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiTile label="Payment volume" value={fmt.rwf(current.paymentVolumeRwf)} delta={change(current.paymentVolumeRwf, previous?.paymentVolumeRwf)} comparisonLabel={comparison} hint={`${fmt.int(current.payments)} payments received`} spark={spark(paymentSeries)} href="/dashboard/admin/payments" />
          <KpiTile label="Platform commission" value={fmt.rwf(current.commissionRwf)} delta={change(current.commissionRwf, previous?.commissionRwf)} comparisonLabel={comparison} hint="Released payments · 6% fee" spark={spark(commissionSeries)} href="/dashboard/admin/payments?status=RELEASED" />
          <KpiTile label="Bookings created" value={fmt.int(current.bookings)} delta={change(current.bookings, previous?.bookings)} comparisonLabel={comparison} hint={`${fmt.int(current.trucksBooked)} trucks booked`} spark={spark(bookingSeries)} href="/dashboard/admin/bookings" />
          <KpiTile label="Average booking value" value={current.averageBookingValueRwf === null ? "—" : fmt.rwf(current.averageBookingValueRwf)} delta={change(current.averageBookingValueRwf, previous?.averageBookingValueRwf)} comparisonLabel={comparison} hint={`${fmt.rwfCompact(current.grossBookingValueRwf)} gross value`} />
          <KpiTile label="Completion rate" value={fmt.pct(current.completionRate)} delta={pointChange(current.completionRate, previous?.completionRate)} deltaUnit=" pp" comparisonLabel={comparison} hint={`${fmt.int(current.completed)} completed`} />
          <KpiTile label="Cancellation rate" value={fmt.pct(current.cancellationRate)} delta={pointChange(current.cancellationRate, previous?.cancellationRate)} deltaUnit=" pp" higherIsBetter={false} comparisonLabel={comparison} hint={`${fmt.int(current.cancelled)} cancelled or rejected`} />
          <KpiTile label="Dispute rate" value={fmt.pct(current.disputeRate)} delta={pointChange(current.disputeRate, previous?.disputeRate)} deltaUnit=" pp" higherIsBetter={false} comparisonLabel={comparison} hint={`${fmt.int(current.disputesRaised)} disputes raised`} href="/dashboard/admin/disputes" />
          <KpiTile label="New users" value={fmt.int(current.newUsers)} delta={change(current.newUsers, previous?.newUsers)} comparisonLabel={comparison} hint={`${current.newImporters} importers · ${current.newOwners} owners · ${current.newDrivers} drivers`} spark={spark(userSeries)} href="/dashboard/admin/users" />
          <KpiTile label="Freight distance" value={fmt.km(current.freightKm)} delta={change(current.freightKm, previous?.freightKm)} comparisonLabel={comparison} hint={`Average trip ${fmt.km(current.averageTripKm)}`} />
          <KpiTile label="Time to acceptance" value={fmt.hours(current.medianHoursToAccept)} delta={change(current.medianHoursToAccept, previous?.medianHoursToAccept)} higherIsBetter={false} comparisonLabel={comparison} hint="Median, request → owner accepts" />
          <KpiTile label="Refunds approved" value={fmt.rwf(current.refundsApprovedRwf)} delta={change(current.refundsApprovedRwf, previous?.refundsApprovedRwf)} higherIsBetter={false} comparisonLabel={comparison} hint={`${fmt.int(current.refundsRequested)} requests`} href="/dashboard/admin/refunds" />
          <KpiTile label="Average rating" value={current.averageRating === null ? "—" : `${current.averageRating.toFixed(2)} / 5`} delta={change(current.averageRating, previous?.averageRating)} comparisonLabel={comparison} hint={`${fmt.int(current.reviews)} reviews`} />
        </div>

        {/* Revenue & demand */}
        <SectionHeading id="revenue" title="Revenue and demand" description={`Money and bookings over time, ${granularityText}.`} />
        <div className="grid gap-4 xl:grid-cols-3">
          <ChartCard
            className="xl:col-span-2"
            title="Payment volume"
            subtitle={`Payments received, ${CURRENCY}, ${granularityText}`}
            badge={fmt.rwfCompact(current.paymentVolumeRwf)}
            table={seriesTable(paymentSeries, CURRENCY)}
            footnote="Counts every payment past checkout: funded, held, released or refunded."
            href="/dashboard/admin/payments"
          >
            <TrendChart points={paymentSeries} format={fmt.rwf} yTitle={CURRENCY} summary={`Payment volume ${periodText}: total ${fmt.rwf(current.paymentVolumeRwf)}.`} />
          </ChartCard>
          <ChartCard title="Platform commission" subtitle={`Released commission, ${CURRENCY}, ${granularityText}`} badge={fmt.rwfCompact(current.commissionRwf)} table={seriesTable(commissionSeries, CURRENCY)} footnote="Revenue is recognised when escrow is released to the owner.">
            <ColumnChart points={commissionSeries} format={fmt.rwf} yTitle={CURRENCY} summary={`Commission ${periodText}: total ${fmt.rwf(current.commissionRwf)}.`} />
          </ChartCard>
          <ChartCard className="xl:col-span-2" title="Bookings created" subtitle={`New booking requests, ${granularityText}`} badge={`${fmt.int(current.bookings)} bookings`} table={seriesTable(bookingSeries, "bookings")} href="/dashboard/admin/bookings">
            <TrendChart points={bookingSeries} format={(value) => `${fmt.int(value)} bookings`} yTitle="Bookings" summary={`Bookings created ${periodText}: ${current.bookings}.`} />
          </ChartCard>
          <ChartCard title="Booking funnel" subtitle="How far this period's bookings progressed" table={{ columns: ["Stage", "Bookings", "Of requests", "Continued"], rows: stages.map((stage) => [stage.label, fmt.int(stage.value), fmt.pct(stage.ofFirst), fmt.pct(stage.ofPrevious)]) }} footnote="Rejected and cancelled bookings stop at Requested.">
            <Funnel stages={stages} empty="No bookings in this period." />
          </ChartCard>
        </div>

        {/* Bookings mix */}
        <SectionHeading id="bookings" title="Bookings" description="What is being moved, where, and when. Bookings created in the period." />
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="Bookings by status" subtitle="Where each booking stands today" table={{ columns: ["Status", "Bookings", "Share"], rows: statuses.map((item) => [item.label, fmt.int(item.value), fmt.pct(item.share)]) }} href="/dashboard/admin/bookings">
            <RankedBars items={[...statuses].sort((a, b) => b.value - a.value)} format={fmt.int} empty="No bookings in this period." />
          </ChartCard>
          <ChartCard title="Top corridors" subtitle={`Bookings per pickup → destination, with booking value in ${CURRENCY}`} table={{ columns: ["Corridor", "Bookings", "Share", `Value (${CURRENCY})`], rows: routes.map((item) => [item.label, fmt.int(item.value), fmt.pct(item.share), fmt.int(item.secondary ?? 0)]) }}>
            <RankedBars items={routes} format={fmt.int} secondary={(item) => fmt.rwfCompact(item.secondary ?? 0)} empty="No bookings in this period." />
          </ChartCard>
          <ChartCard title="Cargo types" subtitle={`Bookings per cargo type, with booking value in ${CURRENCY}`} table={{ columns: ["Cargo type", "Bookings", "Share", `Value (${CURRENCY})`], rows: cargo.map((item) => [item.label, fmt.int(item.value), fmt.pct(item.share), fmt.int(item.secondary ?? 0)]) }}>
            <RankedBars items={cargo} format={fmt.int} secondary={(item) => fmt.rwfCompact(item.secondary ?? 0)} empty="No bookings in this period." />
          </ChartCard>
          <ChartCard title="Destination countries" subtitle="Bookings per destination country" table={{ columns: ["Country", "Bookings", "Share"], rows: countries.map((item) => [item.label, fmt.int(item.value), fmt.pct(item.share)]) }}>
            <RankedBars items={countries} format={fmt.int} empty="No bookings in this period." />
          </ChartCard>
          <ChartCard
            className="lg:col-span-2"
            title="When bookings arrive"
            subtitle={`Bookings created by weekday and hour, ${TIME_ZONE_LABEL}`}
            table={{ columns: ["Weekday", ...Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")}h`)], rows: heat.map((row, day) => [["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][day], ...row]) }}
            footnote="Darker cells mean more bookings. Use it to plan support and verification staffing."
          >
            <Heatmap matrix={heat} unit="bookings" empty="No bookings in this period." />
          </ChartCard>
        </div>

        {/* Payments */}
        <SectionHeading id="payments" title="Payments" description="How importers pay and where money sits in escrow." />
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="Payment methods" subtitle={`Amount received per method in the period, ${CURRENCY}`} table={{ columns: ["Method", `Amount (${CURRENCY})`, "Share", "Payments"], rows: methods.map((item) => [item.label, fmt.int(item.value), fmt.pct(item.share), fmt.int(item.secondary ?? 0)]) }} href="/dashboard/admin/payments">
            <RankedBars items={methods} format={fmt.rwfCompact} secondary={(item) => `${fmt.int(item.secondary ?? 0)} payments`} empty="No payments in this period." />
          </ChartCard>
          <ChartCard title="Payment pipeline" subtitle={`All payments by escrow status, ${CURRENCY} (all time)`} table={{ columns: ["Status", `Amount (${CURRENCY})`, "Share", "Payments"], rows: pipeline.map((item) => [item.label, fmt.int(item.value), fmt.pct(item.share), fmt.int(item.secondary ?? 0)]) }} href="/dashboard/admin/payments">
            <RankedBars items={pipeline} format={fmt.rwfCompact} secondary={(item) => `${fmt.int(item.secondary ?? 0)} payments`} empty="No payments recorded yet." />
          </ChartCard>
        </div>

        {/* Fleet */}
        <SectionHeading id="fleet" title="Fleet" description="Current trucks: availability, verification and capacity." />
        <div className="grid gap-4 lg:grid-cols-3">
          <ChartCard title="Availability" subtitle={`${fmt.int(live.trucks)} trucks · ${fmt.int(live.fleetCapacityTons)} t total capacity`} href="/dashboard/admin/trucks">
            <ShareBar parts={[{ label: "Available", value: live.availableTrucks }, { label: "Unavailable", value: live.trucks - live.availableTrucks }]} total={live.trucks} unit="trucks" />
            <div className="mt-6">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Document verification</p>
              <RankedBars items={verification} format={fmt.int} empty="No trucks listed yet." />
            </div>
          </ChartCard>
          <ChartCard title="Fleet by truck type" subtitle="Available out of total, per type" table={{ columns: ["Type", "Available", "Unavailable", "Total", "Capacity (t)"], rows: fleet.map((row) => [row.label, row.available, row.unavailable, row.total, fmt.int(row.capacityTons)]) }} href="/dashboard/admin/trucks">
            <SplitBars rows={fleet.map((row) => ({ label: row.label, a: row.available, b: row.unavailable, note: `${fmt.int(row.capacityTons)} t` }))} first="Available" second="Unavailable" empty="No trucks listed yet." />
          </ChartCard>
          <ChartCard title="Capacity distribution" subtitle="Trucks per payload band, tonnes" table={{ columns: ["Payload band", "Trucks"], rows: capacity.map((band) => [band.label, band.value]) }}>
            {live.trucks ? <ColumnChart points={capacity} format={(value) => `${fmt.int(value)} trucks`} axisFormat={fmt.int} yTitle="Trucks" summary={`Trucks by payload: ${capacity.map((band) => `${band.label} ${band.value}`).join(", ")}.`} /> : <EmptyState>No trucks listed yet.</EmptyState>}
          </ChartCard>
        </div>

        {/* Users */}
        <SectionHeading id="users" title="Users" description={`Who is on the platform and who joined, ${granularityText}.`} />
        <div className="grid gap-4 lg:grid-cols-3">
          <ChartCard title="Users by role" subtitle={`${fmt.int(users.length)} accounts in total`} table={{ columns: ["Role", "Users", "Share", "Suspended"], rows: roles.map((item) => [item.label, fmt.int(item.value), fmt.pct(item.share), fmt.int(item.secondary ?? 0)]) }} href="/dashboard/admin/users">
            <RankedBars items={roles} format={fmt.int} secondary={(item) => (item.secondary ? `${item.secondary} suspended` : "")} empty="No users yet." />
            <div className="mt-6">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Account status (excluding administrators)</p>
              <ShareBar parts={[{ label: "Active", value: live.activeUsers }, { label: "Suspended", value: live.suspendedUsers }]} total={live.users} unit="users" />
            </div>
          </ChartCard>
          <ChartCard
            className="lg:col-span-2"
            title="New registrations by role"
            subtitle={`Accounts created ${granularityText}; one panel per role on a shared scale`}
            table={{ columns: ["Period", "Importers", "Truck owners", "Drivers"], rows: roleSeries[0].points.map((point, index) => [point.range, roleSeries[0].points[index].value, roleSeries[1].points[index].value, roleSeries[2].points[index].value]) }}
          >
            <div className="grid gap-4 md:grid-cols-3">
              {roleSeries.map(({ role, points }) => (
                <div key={role}>
                  <p className="text-sm font-semibold text-navy">
                    {ROLE_LABEL[role]} <span className="font-normal tabular-nums text-muted">· {fmt.int(points.reduce((total, point) => total + point.value, 0))}</span>
                  </p>
                  <ColumnChart points={points} format={(value) => `${fmt.int(value)} ${ROLE_LABEL[role].toLowerCase()}`} axisFormat={fmt.int} yTitle="Accounts" height={170} summary={`${ROLE_LABEL[role]} registrations ${periodText}.`} />
                </div>
              ))}
            </div>
          </ChartCard>
        </div>

        {/* Leaders */}
        <SectionHeading id="leaders" title="Leaders" description="Who drives the most value in the period, ranked by booking value." />
        <div className="grid gap-4 xl:grid-cols-2">
          <ChartCard title="Top truck owners" subtitle={`Bookings on their trucks, completion and rating · values in ${CURRENCY}`} href="/dashboard/admin/users?role=TRUCK_OWNER">
            <LeaderTable leaders={owners} kind="owner" />
          </ChartCard>
          <ChartCard title="Top importers" subtitle={`Bookings placed and completion · values in ${CURRENCY}`} href="/dashboard/admin/users?role=IMPORTER">
            <LeaderTable leaders={importers} kind="importer" />
          </ChartCard>
        </div>

        {/* Operations & risk */}
        <SectionHeading id="risk" title="Operations and risk" description="Shipments, incidents, disputes, refunds, settlements and compliance for the period." />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
          <LiveFigure label="Active shipments" value={fmt.int(opsKpis.activeShipments)} detail={`${fmt.int(opsKpis.completedShipments)} completed`} href="/dashboard/admin/shipments" />
          <LiveFigure label="Incidents" value={fmt.int(opsKpis.incidents)} detail={`${fmt.int(opsKpis.openIncidents)} open · ${fmt.int(opsKpis.accidents)} accidents`} href="/dashboard/admin/incidents" tone={opsKpis.openIncidents ? "bad" : "neutral"} />
          <LiveFigure label="Insurance claims" value={fmt.int(opsKpis.insuranceClaims)} href="/dashboard/admin/insurance-claims" />
          <LiveFigure label="Pending settlements" value={fmt.int(opsKpis.pendingSettlementsCount)} detail={fmt.rwfCompact(opsKpis.pendingSettlementsRwf)} href="/dashboard/admin/settlements" tone={opsKpis.pendingSettlementsCount ? "warn" : "neutral"} />
          <LiveFigure label="Failed payouts" value={fmt.int(opsKpis.failedPayouts)} href="/dashboard/admin/settlements" tone={opsKpis.failedPayouts ? "bad" : "neutral"} />
          <LiveFigure label="Reconciliation" value={fmt.int(opsKpis.reconciliationDiscrepancies)} detail="Discrepancies" href="/dashboard/admin/reconciliation" tone={opsKpis.reconciliationDiscrepancies ? "bad" : "neutral"} />
          <LiveFigure label="Verifications" value={fmt.int(opsKpis.pendingVerifications)} detail="Awaiting review" href="/dashboard/admin/verifications" tone={opsKpis.pendingVerifications ? "warn" : "neutral"} />
          <LiveFigure label="Document alerts" value={fmt.int(opsKpis.documentAlerts)} detail="Expired or expiring" href="/dashboard/admin/document-expiry" tone={opsKpis.documentAlerts ? "warn" : "neutral"} />
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <ChartCard title="Disputes raised" subtitle={`Disputes opened, ${granularityText}`} badge={`${fmt.int(current.disputesRaised)} · ${fmt.pct(current.disputeRate)} of bookings`} table={seriesTable(disputeSeries, "disputes")} href="/dashboard/admin/disputes">
            <ColumnChart points={disputeSeries} format={(value) => `${fmt.int(value)} disputes`} axisFormat={fmt.int} yTitle="Disputes" summary={`Disputes raised ${periodText}: ${current.disputesRaised}.`} />
          </ChartCard>
          <ChartCard title="Refund requests" subtitle={`Requests received, ${granularityText}`} badge={`${fmt.int(current.refundsRequested)} requests`} table={seriesTable(refundSeries, "requests")} href="/dashboard/admin/refunds">
            <ColumnChart points={refundSeries} format={(value) => `${fmt.int(value)} requests`} axisFormat={fmt.int} yTitle="Requests" summary={`Refund requests ${periodText}: ${current.refundsRequested}.`} />
          </ChartCard>
          <ChartCard title="Incidents reported" subtitle={`Accidents, breakdowns, damage and delays, ${granularityText}`} badge={`${fmt.int(opsKpis.incidents)} incidents`} table={seriesTable(incidentSeries, "incidents")} href="/dashboard/admin/incidents">
            <ColumnChart points={incidentSeries} format={(value) => `${fmt.int(value)} incidents`} axisFormat={fmt.int} yTitle="Incidents" summary={`Incidents ${periodText}: ${opsKpis.incidents}.`} />
          </ChartCard>
        </div>

        {/* Reports */}
        <section id="reports" className="mt-10 scroll-mt-24 rounded-2xl border border-line bg-card p-5 shadow-soft sm:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-2xl">
              <h2 className="font-display text-xl font-semibold tracking-tight text-navy">Generate a report</h2>
              <p className="mt-1 text-sm text-muted">
                Reports cover <span className="font-semibold text-navy">{periodText}</span>. Each file opens with a metadata block: period (ISO 8601), time zone, currency (ISO 4217), generation time and preparer.
              </p>
              <label htmlFor="report-kind" className="mt-4 block text-sm font-medium text-navy">Report</label>
              <select
                id="report-kind"
                className="mt-1 min-h-11 w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm font-medium text-navy outline-none transition hover:border-brand/30 focus:border-brand focus:ring-2 focus:ring-brand/15 sm:max-w-sm"
                value={reportKind}
                onChange={(event) => setReportKind(event.target.value as ReportKind)}
              >
                {REPORTS.map((report) => <option key={report.kind} value={report.kind}>{report.label}</option>)}
              </select>
              <p className="mt-2 text-sm text-muted">{selectedReport.description}</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row lg:flex-col lg:pt-1">
              {([
                ["pdf", "Download PDF", "Formatted, A4 landscape"],
                ["xls", "Download Excel", "One sheet per section"],
                ["csv", "Download CSV", "UTF-8, RFC 4180"],
              ] as const).map(([format, label, hint]) => (
                <button
                  key={format}
                  type="button"
                  onClick={() => exportReport(format)}
                  className={`inline-flex min-h-11 items-center gap-3 rounded-lg px-4 py-2 text-left text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${format === "pdf" ? "bg-brand text-white hover:bg-brand-dark" : "border border-line bg-white text-navy hover:border-brand/40"}`}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[format]}</svg>
                  <span>
                    <span className="block">{label}</span>
                    <span className={`block text-xs font-normal ${format === "pdf" ? "text-white/80" : "text-muted"}`}>{hint}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
          {reportKind === "summary" ? (
            <details className="mt-5 rounded-lg border border-line">
              <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-navy">Preview key figures</summary>
              <div className="px-4 pb-4">
                <DataTable
                  caption="Key figures"
                  data={{
                    columns: ["Measure", "Unit", "This period", "Previous", "Change", "Change unit"],
                    rows: keyFigureRows().map((row) => row.map((cell, index) => (typeof cell === "number" && index >= 2 && index <= 3 ? cell.toLocaleString("en-GB", { maximumFractionDigits: 2 }) : cell === "" ? "—" : cell))) as (string | number)[][],
                  }}
                />
              </div>
            </details>
          ) : null}
        </section>
      </DashboardShell>
    </RequireAuth>
  );
}
