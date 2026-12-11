/**
 * Pure aggregation for the administrator dashboard. Every figure is derived from the loaded
 * marketplace records; nothing here calls a service, so the same functions work on API results.
 *
 * Conventions (so figures read the same in every report):
 * - Dates are bucketed on the Kigali calendar (Africa/Kigali, UTC+02:00, no daylight saving).
 * - Periods are half-open in time and inclusive in calendar days: [start, end].
 * - Money is Rwandan francs (ISO 4217: RWF), whole units.
 * - "Previous period" is the period of equal length immediately before the selected one.
 */
import { canonicalPlace, PAYMENT_METHOD_LABEL, type Booking, type BookingStatus, type Dispute, type RefundRequest, type Review, type Role, type Truck, type User } from "@/lib/types";

export const TIME_ZONE = "Africa/Kigali";
export const TIME_ZONE_LABEL = "Africa/Kigali (UTC+02:00)";
export const CURRENCY = "RWF";
const KIGALI_OFFSET_MS = 2 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type PeriodKey = "7d" | "30d" | "90d" | "12m" | "ytd" | "all";
export type Granularity = "day" | "week" | "month";

export const PERIOD_OPTIONS: { key: PeriodKey; label: string; short: string }[] = [
  { key: "7d", label: "Last 7 days", short: "7D" },
  { key: "30d", label: "Last 30 days", short: "30D" },
  { key: "90d", label: "Last 90 days", short: "90D" },
  { key: "12m", label: "Last 12 months", short: "12M" },
  { key: "ytd", label: "Year to date", short: "YTD" },
  { key: "all", label: "All time", short: "All" },
];

/** Kigali calendar day of an instant, "YYYY-MM-DD". */
export function kigaliDay(value: string | number | Date | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return null;
  return new Date(time + KIGALI_OFFSET_MS).toISOString().slice(0, 10);
}

/** Kigali weekday (0 = Monday … 6 = Sunday, ISO 8601) and hour of an instant. */
export function kigaliWeekdayHour(value: string | null | undefined): { weekday: number; hour: number } | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return null;
  const local = new Date(time + KIGALI_OFFSET_MS);
  return { weekday: (local.getUTCDay() + 6) % 7, hour: local.getUTCHours() };
}

const dayToUtc = (day: string) => new Date(`${day}T00:00:00Z`);
const utcToDay = (date: Date) => date.toISOString().slice(0, 10);
const addDays = (day: string, days: number) => utcToDay(new Date(dayToUtc(day).getTime() + days * DAY_MS));
const daysBetween = (from: string, to: string) => Math.round((dayToUtc(to).getTime() - dayToUtc(from).getTime()) / DAY_MS);

export type Period = {
  key: PeriodKey;
  label: string;
  /** Inclusive Kigali calendar days. */
  start: string;
  end: string;
  /** The equal-length period just before; null for "All time". */
  previous: { start: string; end: string } | null;
  granularity: Granularity;
  days: number;
};

export function resolvePeriod(key: PeriodKey, now: Date, earliest: string | null): Period {
  const today = kigaliDay(now)!;
  const label = PERIOD_OPTIONS.find((option) => option.key === key)!.label;
  let start: string;
  if (key === "7d") start = addDays(today, -6);
  else if (key === "30d") start = addDays(today, -29);
  else if (key === "90d") start = addDays(today, -89);
  else if (key === "12m") {
    const date = dayToUtc(today);
    start = utcToDay(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 11, 1)));
  } else if (key === "ytd") start = `${today.slice(0, 4)}-01-01`;
  else start = earliest && earliest < today ? earliest : addDays(today, -29);

  const days = daysBetween(start, today) + 1;
  const previous = key === "all" ? null : { start: addDays(start, -days), end: addDays(start, -1) };
  const granularity: Granularity = days <= 31 ? "day" : days <= 120 ? "week" : "month";
  return { key, label, start, end: today, previous, granularity, days };
}

/** ISO 8601 interval, e.g. "2026-11-12/2026-12-11". */
export const isoInterval = (range: { start: string; end: string }) => `${range.start}/${range.end}`;

export function inPeriod(value: string | null | undefined, range: { start: string; end: string } | null): boolean {
  if (!range) return false;
  const day = kigaliDay(value);
  return day !== null && day >= range.start && day <= range.end;
}

// ---------------------------------------------------------------------------------------------
// Time buckets
// ---------------------------------------------------------------------------------------------

export type Bucket = { key: string; label: string; start: string; end: string };

const shortDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const shortMonth = new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });

/** Calendar buckets covering a range: days, ISO weeks (Monday start) or months. */
export function buckets(range: { start: string; end: string }, granularity: Granularity): Bucket[] {
  const result: Bucket[] = [];
  if (granularity === "day") {
    for (let day = range.start; day <= range.end; day = addDays(day, 1)) {
      result.push({ key: day, label: shortDay.format(dayToUtc(day)), start: day, end: day });
    }
  } else if (granularity === "week") {
    const first = dayToUtc(range.start);
    let monday = addDays(range.start, -((first.getUTCDay() + 6) % 7));
    while (monday <= range.end) {
      const sunday = addDays(monday, 6);
      const start = monday < range.start ? range.start : monday;
      result.push({ key: monday, label: shortDay.format(dayToUtc(start)), start, end: sunday > range.end ? range.end : sunday });
      monday = addDays(monday, 7);
    }
  } else {
    let cursor = `${range.start.slice(0, 7)}-01`;
    while (cursor <= range.end) {
      const date = dayToUtc(cursor);
      const next = utcToDay(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)));
      const start = cursor < range.start ? range.start : cursor;
      const lastDay = addDays(next, -1);
      result.push({ key: cursor.slice(0, 7), label: shortMonth.format(date), start, end: lastDay > range.end ? range.end : lastDay });
      cursor = next;
    }
  }
  return result;
}

export type SeriesPoint = { label: string; value: number; previous?: number; range: string };

/**
 * Sums `getValue` of each record into the bucket its date falls in. When a previous range is
 * given, the same buckets are laid over it by position, so both lines share one axis.
 */
export function series<T>(
  records: T[],
  getDate: (record: T) => string | null | undefined,
  period: Period,
  getValue: (record: T) => number = () => 1,
): SeriesPoint[] {
  const current = buckets(period, period.granularity);
  const sumInto = (list: Bucket[]) => {
    const totals = list.map(() => 0);
    for (const record of records) {
      const day = kigaliDay(getDate(record));
      if (!day) continue;
      const index = list.findIndex((bucket) => day >= bucket.start && day <= bucket.end);
      if (index >= 0) totals[index] += getValue(record);
    }
    return totals;
  };
  const values = sumInto(current);
  let previousValues: number[] | null = null;
  if (period.previous) {
    const offset = period.days;
    const shifted = current.map((bucket) => ({ ...bucket, start: addDays(bucket.start, -offset), end: addDays(bucket.end, -offset) }));
    previousValues = sumInto(shifted);
  }
  return current.map((bucket, index) => ({
    label: bucket.label,
    value: values[index],
    previous: previousValues ? previousValues[index] : undefined,
    range: bucket.start === bucket.end ? bucket.start : `${bucket.start}/${bucket.end}`,
  }));
}

// ---------------------------------------------------------------------------------------------
// Headline figures
// ---------------------------------------------------------------------------------------------

export type DashboardInput = {
  users: User[];
  trucks: Truck[];
  bookings: Booking[];
  disputes: Dispute[];
  refunds: RefundRequest[];
  reviews: Review[];
};

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const median = (values: number[]) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const ratio = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : null);

/** A payment counts once money has moved: anything but a pending checkout. */
export const isPaid = (booking: Booking) => Boolean(booking.payment && booking.payment.status !== "PENDING");
/** Commission is platform revenue only once the payment is released to the owner. */
export const isReleased = (booking: Booking) => booking.payment?.status === "RELEASED";
const releaseDate = (booking: Booking) => booking.payment?.releasedAt ?? booking.payment?.paidAt;

export type PeriodFigures = {
  bookings: number;
  grossBookingValueRwf: number;
  paymentVolumeRwf: number;
  payments: number;
  commissionRwf: number;
  averageBookingValueRwf: number | null;
  completed: number;
  completionRate: number | null;
  cancelled: number;
  cancellationRate: number | null;
  disputesRaised: number;
  disputeRate: number | null;
  refundsRequested: number;
  refundsApprovedRwf: number;
  newUsers: number;
  newImporters: number;
  newOwners: number;
  newDrivers: number;
  /** Distinct trucks that received at least one booking in the period. */
  trucksBooked: number;
  freightKm: number;
  averageTripKm: number | null;
  medianHoursToAccept: number | null;
  reviews: number;
  averageRating: number | null;
};

export function periodFigures(input: DashboardInput, range: { start: string; end: string } | null): PeriodFigures {
  const created = input.bookings.filter((booking) => inPeriod(booking.createdAt, range));
  const paid = input.bookings.filter((booking) => isPaid(booking) && inPeriod(booking.payment!.paidAt, range));
  const released = input.bookings.filter((booking) => isReleased(booking) && inPeriod(releaseDate(booking), range));
  const priced = created.filter((booking) => typeof booking.agreedPriceRwf === "number");
  const completed = created.filter((booking) => booking.status === "COMPLETED").length;
  const cancelled = created.filter((booking) => booking.status === "CANCELLED" || booking.status === "REJECTED").length;
  const disputes = input.disputes.filter((dispute) => inPeriod(dispute.createdAt, range));
  const refunds = input.refunds.filter((refund) => inPeriod(refund.createdAt, range));
  const users = input.users.filter((user) => user.role !== "ADMIN" && inPeriod(user.createdAt, range));
  const distances = created.map((booking) => booking.distanceKm).filter((km): km is number => typeof km === "number" && km > 0);
  const acceptHours = created
    .filter((booking) => booking.acceptedAt)
    .map((booking) => (new Date(booking.acceptedAt!).getTime() - new Date(booking.createdAt).getTime()) / 3_600_000)
    .filter((hours) => Number.isFinite(hours) && hours >= 0);
  const reviews = input.reviews.filter((review) => inPeriod(review.createdAt, range));
  return {
    bookings: created.length,
    grossBookingValueRwf: sum(priced.map((booking) => booking.agreedPriceRwf!)),
    paymentVolumeRwf: sum(paid.map((booking) => booking.payment!.amountRwf)),
    payments: paid.length,
    commissionRwf: sum(released.map((booking) => booking.payment!.commissionRwf)),
    averageBookingValueRwf: priced.length ? sum(priced.map((booking) => booking.agreedPriceRwf!)) / priced.length : null,
    completed,
    completionRate: ratio(completed, created.length),
    cancelled,
    cancellationRate: ratio(cancelled, created.length),
    disputesRaised: disputes.length,
    disputeRate: ratio(disputes.length, created.length),
    refundsRequested: refunds.length,
    refundsApprovedRwf: sum(refunds.filter((refund) => refund.status === "APPROVED").map((refund) => refund.approvedAmountRwf ?? refund.amountRwf)),
    newUsers: users.length,
    newImporters: users.filter((user) => user.role === "IMPORTER").length,
    newOwners: users.filter((user) => user.role === "TRUCK_OWNER").length,
    newDrivers: users.filter((user) => user.role === "DRIVER").length,

    trucksBooked: new Set(created.map((booking) => booking.truckId)).size,
    freightKm: sum(distances),
    averageTripKm: distances.length ? sum(distances) / distances.length : null,
    medianHoursToAccept: median(acceptHours),
    reviews: reviews.length,
    averageRating: reviews.length ? sum(reviews.map((review) => review.rating)) / reviews.length : null,
  };
}

/** Percentage change from previous to current; null when there is no base to compare with. */
export function change(current: number | null, previous: number | null | undefined): number | null {
  if (current === null || previous === null || previous === undefined) return null;
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

/** Difference in percentage points between two rates; null when either is missing. */
export function pointChange(current: number | null, previous: number | null | undefined): number | null {
  if (current === null || previous === null || previous === undefined) return null;
  return current - previous;
}

/** Live state, independent of the period. */
export function snapshot(input: DashboardInput) {
  const { bookings, trucks, users, disputes, refunds } = input;
  const live = bookings.filter((booking) => ["ACCEPTED", "IN_PROGRESS", "DELIVERED"].includes(booking.status));
  const held = bookings.filter((booking) => booking.payment?.status === "HELD" || booking.payment?.status === "FUNDED");
  const nonAdmins = users.filter((user) => user.role !== "ADMIN");
  return {
    liveTrips: live.length,
    inTransit: bookings.filter((booking) => booking.status === "IN_PROGRESS").length,
    awaitingOwner: bookings.filter((booking) => booking.status === "PENDING").length,
    escrowRwf: sum(held.map((booking) => booking.payment!.amountRwf)),
    escrowCount: held.length,
    openDisputes: disputes.filter((dispute) => dispute.status === "OPEN").length,
    pendingRefunds: refunds.filter((refund) => refund.status === "REQUESTED").length,
    pendingRefundsRwf: sum(refunds.filter((refund) => refund.status === "REQUESTED").map((refund) => refund.amountRwf)),
    trucks: trucks.length,
    availableTrucks: trucks.filter((truck) => truck.status === "AVAILABLE").length,
    unverifiedTrucks: trucks.filter((truck) => truck.verification && truck.verification !== "APPROVED").length,
    fleetCapacityTons: sum(trucks.map((truck) => truck.capacity || 0)),
    users: nonAdmins.length,
    activeUsers: nonAdmins.filter((user) => user.active !== false).length,
    suspendedUsers: nonAdmins.filter((user) => user.active === false).length,
  };
}

// ---------------------------------------------------------------------------------------------
// Breakdowns
// ---------------------------------------------------------------------------------------------

export type Share = { key: string; label: string; value: number; share: number; secondary?: number };

/** Sorted descending; the tail past `limit` folds into "Other" so the list stays readable. */
export function rank(entries: { key: string; label: string; value: number; secondary?: number }[], limit = 8): Share[] {
  const total = sum(entries.map((entry) => entry.value));
  const sorted = entries.filter((entry) => entry.value > 0).sort((a, b) => b.value - a.value);
  const head = sorted.slice(0, limit);
  const tail = sorted.slice(limit);
  if (tail.length) {
    head.push({
      key: "__other",
      label: `Other (${tail.length})`,
      value: sum(tail.map((entry) => entry.value)),
      secondary: tail.some((entry) => entry.secondary !== undefined) ? sum(tail.map((entry) => entry.secondary ?? 0)) : undefined,
    });
  }
  return head.map((entry) => ({ ...entry, share: total ? (entry.value / total) * 100 : 0 }));
}

function groupBy<T>(records: T[], getKey: (record: T) => string) {
  const map = new Map<string, T[]>();
  for (const record of records) {
    const key = getKey(record);
    map.set(key, [...(map.get(key) ?? []), record]);
  }
  return map;
}

export const STATUS_LABEL: Record<BookingStatus, string> = {
  PENDING: "Pending",
  ACCEPTED: "Accepted",
  IN_PROGRESS: "In progress",
  DELIVERED: "Delivered",
  COMPLETED: "Completed",
  DISPUTED: "Disputed",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};
export const STATUS_ORDER: BookingStatus[] = ["PENDING", "ACCEPTED", "IN_PROGRESS", "DELIVERED", "COMPLETED", "DISPUTED", "REJECTED", "CANCELLED"];
export const ROLE_LABEL: Record<Role, string> = { IMPORTER: "Importers", TRUCK_OWNER: "Truck owners", DRIVER: "Drivers", ADMIN: "Administrators" };

export const bookingsIn = (input: DashboardInput, range: { start: string; end: string }) =>
  input.bookings.filter((booking) => inPeriod(booking.createdAt, range));

export function statusMix(bookings: Booking[]): Share[] {
  const total = bookings.length;
  return STATUS_ORDER.map((status) => {
    const value = bookings.filter((booking) => booking.status === status).length;
    return { key: status, label: STATUS_LABEL[status], value, share: total ? (value / total) * 100 : 0 };
  });
}

/** How far each booking got. A rejected or cancelled booking stops at "Requested". */
const STAGE_REACHED: Record<BookingStatus, number> = {
  PENDING: 0,
  REJECTED: 0,
  CANCELLED: 0,
  ACCEPTED: 1,
  IN_PROGRESS: 2,
  DISPUTED: 2,
  DELIVERED: 3,
  COMPLETED: 4,
};

export type FunnelStage = { label: string; value: number; ofFirst: number; ofPrevious: number };

export function funnel(bookings: Booking[]): FunnelStage[] {
  const labels = ["Requested", "Accepted by owner", "On the road", "Delivered", "Completed & paid out"];
  const counts = labels.map((_, stage) => bookings.filter((booking) => STAGE_REACHED[booking.status] >= stage).length);
  return labels.map((label, index) => ({
    label,
    value: counts[index],
    ofFirst: counts[0] ? (counts[index] / counts[0]) * 100 : 0,
    ofPrevious: index === 0 ? 100 : counts[index - 1] ? (counts[index] / counts[index - 1]) * 100 : 0,
  }));
}

export function corridors(bookings: Booking[], limit = 8): Share[] {
  const groups = groupBy(bookings, (booking) => `${canonicalPlace(booking.pickupCity || booking.pickupLocation)} → ${canonicalPlace(booking.destinationCity || booking.destination)}`);
  return rank(
    [...groups].map(([key, list]) => ({ key, label: key, value: list.length, secondary: sum(list.map((booking) => booking.agreedPriceRwf ?? 0)) })),
    limit,
  );
}

export function destinationCountries(bookings: Booking[], limit = 8): Share[] {
  const groups = groupBy(bookings, (booking) => booking.destinationCountry?.trim() || "Not recorded");
  return rank([...groups].map(([key, list]) => ({ key, label: key, value: list.length })), limit);
}

export function cargoMix(bookings: Booking[], limit = 8): Share[] {
  const groups = groupBy(bookings, (booking) => booking.cargoType?.trim() || "Not recorded");
  return rank(
    [...groups].map(([key, list]) => ({ key, label: key, value: list.length, secondary: sum(list.map((booking) => booking.agreedPriceRwf ?? 0)) })),
    limit,
  );
}

export function paymentMethodMix(bookings: Booking[]): Share[] {
  const paid = bookings.filter(isPaid);
  const groups = groupBy(paid, (booking) => booking.payment!.method);
  return rank(
    [...groups].map(([key, list]) => ({ key, label: PAYMENT_METHOD_LABEL[key] ?? key, value: sum(list.map((booking) => booking.payment!.amountRwf)), secondary: list.length })),
    8,
  );
}

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  PENDING: "Awaiting payment",
  AUTHORIZED: "Authorised",
  FUNDED: "Funded",
  HELD: "Held in escrow",
  RELEASED: "Released to owner",
  REFUNDED: "Refunded",
};

export function paymentPipeline(bookings: Booking[]): Share[] {
  const withPayment = bookings.filter((booking) => booking.payment);
  const total = sum(withPayment.map((booking) => booking.payment!.amountRwf));
  return ["PENDING", "AUTHORIZED", "FUNDED", "HELD", "RELEASED", "REFUNDED"].map((status) => {
    const list = withPayment.filter((booking) => booking.payment!.status === status);
    const value = sum(list.map((booking) => booking.payment!.amountRwf));
    return { key: status, label: PAYMENT_STATUS_LABEL[status], value, secondary: list.length, share: total ? (value / total) * 100 : 0 };
  });
}

export type FleetRow = { label: string; available: number; unavailable: number; total: number; capacityTons: number };

export function fleetByType(trucks: Truck[]): FleetRow[] {
  const groups = groupBy(trucks, (truck) => truck.truckType || "Not recorded");
  return [...groups]
    .map(([label, list]) => ({
      label,
      available: list.filter((truck) => truck.status === "AVAILABLE").length,
      unavailable: list.filter((truck) => truck.status !== "AVAILABLE").length,
      total: list.length,
      capacityTons: sum(list.map((truck) => truck.capacity || 0)),
    }))
    .sort((a, b) => b.total - a.total);
}

export const VERIFICATION_LABEL: Record<string, string> = {
  APPROVED: "Approved",
  PENDING: "Pending review",
  NOT_SUBMITTED: "Not submitted",
  REJECTED: "Rejected",
  EXPIRED: "Expired",
};

export function verificationMix(trucks: Truck[]): Share[] {
  const total = trucks.length;
  return ["APPROVED", "PENDING", "NOT_SUBMITTED", "REJECTED", "EXPIRED"].map((key) => {
    const value = trucks.filter((truck) => (truck.verification ?? "NOT_SUBMITTED") === key).length;
    return { key, label: VERIFICATION_LABEL[key], value, share: total ? (value / total) * 100 : 0 };
  });
}

export const CAPACITY_BANDS = [
  { label: "Under 5 t", min: 0, max: 5 },
  { label: "5–10 t", min: 5, max: 10 },
  { label: "10–20 t", min: 10, max: 20 },
  { label: "20–30 t", min: 20, max: 30 },
  { label: "30 t and over", min: 30, max: Infinity },
];

export function capacityHistogram(trucks: Truck[]) {
  return CAPACITY_BANDS.map((band) => ({
    label: band.label,
    value: trucks.filter((truck) => (truck.capacity || 0) >= band.min && (truck.capacity || 0) < band.max).length,
    range: band.label,
  }));
}

export function usersByRole(users: User[]): Share[] {
  const total = users.length;
  return (["IMPORTER", "TRUCK_OWNER", "DRIVER", "ADMIN"] as Role[]).map((role) => {
    const list = users.filter((user) => user.role === role);
    return { key: role, label: ROLE_LABEL[role], value: list.length, secondary: list.filter((user) => user.active === false).length, share: total ? (list.length / total) * 100 : 0 };
  });
}

/** Bookings per Kigali weekday (rows, Monday first) and hour of day (columns). */
export function weekdayHourMatrix(bookings: Booking[]): number[][] {
  const matrix = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  for (const booking of bookings) {
    const slot = kigaliWeekdayHour(booking.createdAt);
    if (slot) matrix[slot.weekday][slot.hour] += 1;
  }
  return matrix;
}

export type Leader = {
  id: string;
  name: string;
  detail: string;
  bookings: number;
  completed: number;
  valueRwf: number;
  commissionRwf: number;
  completionRate: number | null;
  rating: number | null;
};

export function topOwners(input: DashboardInput, bookings: Booking[], limit = 8): Leader[] {
  const truckOwner = new Map(input.trucks.map((truck) => [truck.id, truck.ownerId]));
  const groups = groupBy(bookings.filter((booking) => truckOwner.has(booking.truckId)), (booking) => truckOwner.get(booking.truckId)!);
  return [...groups]
    .map(([ownerId, list]) => {
      const user = input.users.find((item) => item.id === ownerId);
      const truck = input.trucks.find((item) => item.ownerId === ownerId);
      const ownerTrucks = new Set(input.trucks.filter((item) => item.ownerId === ownerId).map((item) => item.id));
      const reviews = input.reviews.filter((review) => ownerTrucks.has(review.truckId));
      const completed = list.filter((booking) => booking.status === "COMPLETED").length;
      return {
        id: ownerId,
        name: user?.name ?? truck?.owner?.name ?? "Unknown owner",
        detail: `${ownerTrucks.size} ${ownerTrucks.size === 1 ? "truck" : "trucks"}`,
        bookings: list.length,
        completed,
        valueRwf: sum(list.map((booking) => booking.agreedPriceRwf ?? 0)),
        commissionRwf: sum(list.filter(isReleased).map((booking) => booking.payment!.commissionRwf)),
        completionRate: ratio(completed, list.length),
        rating: reviews.length ? sum(reviews.map((review) => review.rating)) / reviews.length : null,
      };
    })
    .sort((a, b) => b.valueRwf - a.valueRwf || b.bookings - a.bookings)
    .slice(0, limit);
}

export function topImporters(input: DashboardInput, bookings: Booking[], limit = 8): Leader[] {
  const groups = groupBy(bookings, (booking) => booking.importerId);
  return [...groups]
    .map(([importerId, list]) => {
      const user = input.users.find((item) => item.id === importerId);
      const completed = list.filter((booking) => booking.status === "COMPLETED").length;
      return {
        id: importerId,
        name: user?.name ?? "Unknown importer",
        detail: user?.company || user?.location || "—",
        bookings: list.length,
        completed,
        valueRwf: sum(list.map((booking) => booking.agreedPriceRwf ?? 0)),
        commissionRwf: sum(list.filter(isReleased).map((booking) => booking.payment!.commissionRwf)),
        completionRate: ratio(completed, list.length),
        rating: null,
      };
    })
    .sort((a, b) => b.valueRwf - a.valueRwf || b.bookings - a.bookings)
    .slice(0, limit);
}

/** Earliest record date, so "All time" starts where the data does. */
export function earliestDay(input: DashboardInput): string | null {
  const days = [
    ...input.bookings.map((booking) => kigaliDay(booking.createdAt)),
    ...input.users.map((user) => kigaliDay(user.createdAt)),
  ].filter((day): day is string => Boolean(day) && day! > "2000-01-01");
  return days.length ? days.sort()[0] : null;
}
