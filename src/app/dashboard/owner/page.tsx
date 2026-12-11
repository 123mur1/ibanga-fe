"use client";

import Link from "next/link";
import { useMemo } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { RequireAuth } from "@/components/require-auth";
import { kigaliDay } from "@/features/admin-dashboard/metrics";
import { useNow } from "@/features/admin-platform/use-now";
import { EmptyNote, Hero, HeroLink, Icon, NumberTile, Panel, PanelLink } from "@/features/importer-dashboard/kit";
import { FleetCards } from "@/features/owner-dashboard/fleet";
import { TripPipeline } from "@/features/owner-dashboard/pipeline";
import { NewRequests } from "@/features/owner-dashboard/requests";
import {
  ActionLink,
  Agenda,
  bookingEvents,
  Checklist,
  ContactCard,
  CountdownPill,
  formatInt,
  formatKm,
  formatRwf,
  formatShortDay,
  HelpCard,
  inMonth,
  isLapsed,
  LapsedTrips,
  monthKeys,
  MonthTile,
  QuickActions,
  ReviewList,
  Spotlight,
  Stars,
  TodayLine,
  UnitsNote,
  useGreeting,
} from "@/features/role-home/home-kit";
import { useOps } from "@/hooks/use-ops";
import { bookingStage, type BookingStage } from "@/lib/booking-stage";
import { paymentShares } from "@/lib/payments";
import { useIbanga } from "@/lib/store";
import type { Booking } from "@/lib/types";

const DEPARTING: BookingStage[] = ["READY_TO_START", "DOCUMENTS_IN_REVIEW", "DOCUMENTS_DUE", "DEPOSIT_DUE"];
const LIVE = ["ACCEPTED", "IN_PROGRESS", "DELIVERED", "COMPLETED"];
const DRIVER_STATUS: Record<string, { label: string; tone: string }> = {
  AVAILABLE: { label: "Available", tone: "bg-good-soft text-good" },
  ON_TRIP: { label: "On a trip", tone: "bg-brand-soft text-brand-dark" },
  OFF_DUTY: { label: "Off duty", tone: "bg-background text-muted" },
  SUSPENDED: { label: "Suspended", tone: "bg-bad-soft text-bad" },
};

/** Days of [start, end] (inclusive, Kigali calendar) that fall in the month "YYYY-MM". */
function daysInMonthOverlap(booking: Booking, month: string) {
  const start = kigaliDay(booking.pickupDate);
  const end = kigaliDay(booking.expectedDeliveryDate) ?? start;
  if (!start || !end) return 0;
  const [year, monthIndex] = month.split("-").map(Number);
  const first = `${month}-01`;
  const last = new Date(Date.UTC(year, monthIndex, 0)).toISOString().slice(0, 10);
  const from = start > first ? start : first;
  const to = end < last ? end : last;
  if (from > to) return 0;
  return Math.round((new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86_400_000) + 1;
}

export default function OwnerDashboard() {
  const { currentUser, trucks, bookings, users, reviews, walletBalance } = useIbanga();
  const { drivers } = useOps();
  const now = useNow();
  const hello = useGreeting(currentUser?.name);
  const months = monthKeys(now);

  const mine = useMemo(() => trucks.filter((truck) => truck.ownerId === currentUser?.id), [trucks, currentUser?.id]);
  const allBookings = useMemo(() => bookings.filter((booking) => mine.some((truck) => truck.id === booking.truckId)), [bookings, mine]);
  // Bookings whose dates passed without the trip starting are listed apart, never as live work.
  const lapsed = useMemo(() => allBookings.filter((booking) => isLapsed(booking, now)), [allBookings, now]);
  const myBookings = useMemo(() => allBookings.filter((booking) => !isLapsed(booking, now)), [allBookings, now]);
  const myDrivers = drivers.filter((driver) => driver.ownerId === currentUser?.id);
  const myReviews = useMemo(
    () => reviews.filter((review) => mine.some((truck) => truck.id === review.truckId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [reviews, mine],
  );

  const requests = myBookings.filter((booking) => booking.status === "PENDING").length;
  const ready = myBookings.filter((booking) => bookingStage(booking) === "READY_TO_START").length;
  const onRoad = myBookings.filter((booking) => booking.status === "IN_PROGRESS").length;
  const held = myBookings.reduce((sum, booking) => sum + (booking.payment && ["FUNDED", "HELD"].includes(booking.payment.status) ? booking.payment.ownerAmountRwf : 0), 0);

  // This month vs last month (Kigali calendar).
  const earnedIn = (month: string) =>
    myBookings.reduce((sum, booking) => sum + (booking.payment?.status === "RELEASED" && inMonth(booking.payment.releasedAt ?? booking.payment.paidAt, month) ? booking.payment.ownerAmountRwf : 0), 0);
  const tripsIn = (month: string) =>
    myBookings.filter((booking) => booking.status === "COMPLETED" && inMonth(booking.payment?.releasedAt ?? booking.payment?.balancePaidAt ?? booking.expectedDeliveryDate, month)).length;
  const daysIn = (month: string) => myBookings.filter((booking) => LIVE.includes(booking.status)).reduce((sum, booking) => sum + daysInMonthOverlap(booking, month), 0);
  const kmIn = (month: string) => myBookings.filter((booking) => LIVE.includes(booking.status) && inMonth(booking.pickupDate, month)).reduce((sum, booking) => sum + (booking.distanceKm ?? 0), 0);

  // Performance, as plain numbers.
  const [year, monthIndex] = months.current.split("-").map(Number);
  const daysThisMonth = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();
  const utilisation = mine.length ? Math.min(100, (daysIn(months.current) / (mine.length * daysThisMonth)) * 100) : null;
  const ninetyDaysAgo = now - 90 * 86_400_000;
  const answered = myBookings.filter((booking) => new Date(booking.createdAt).getTime() >= ninetyDaysAgo && (booking.status === "REJECTED" || booking.acceptedAt || ["ACCEPTED", "IN_PROGRESS", "DELIVERED", "COMPLETED", "DISPUTED"].includes(booking.status)));
  const acceptance = answered.length ? (answered.filter((booking) => booking.status !== "REJECTED").length / answered.length) * 100 : null;
  const rating = myReviews.length ? myReviews.reduce((sum, review) => sum + review.rating, 0) / myReviews.length : null;
  const verified = mine.filter((truck) => truck.verification === "APPROVED").length;

  // Spotlight: the next departure, or the trip on the road.
  const next = useMemo(() => {
    const departing = myBookings.filter((booking) => DEPARTING.includes(bookingStage(booking))).sort((a, b) => a.pickupDate.localeCompare(b.pickupDate))[0];
    return departing ?? myBookings.filter((booking) => booking.status === "IN_PROGRESS").sort((a, b) => a.expectedDeliveryDate.localeCompare(b.expectedDeliveryDate))[0];
  }, [myBookings]);
  const nextTruck = next ? mine.find((truck) => truck.id === next.truckId) : undefined;
  const nextImporter = next ? users.find((user) => user.id === next.importerId) : undefined;
  const nextDriver = nextTruck ? myDrivers.find((driver) => driver.assignedTruckId === nextTruck.id) : undefined;
  const nextStage = next ? bookingStage(next) : null;

  const events = bookingEvents(
    myBookings.filter((booking) => ["ACCEPTED", "IN_PROGRESS", "DELIVERED"].includes(booking.status)),
    (booking) => `/dashboard/owner/bookings/${booking.id}`,
    (booking) => `${mine.find((truck) => truck.id === booking.truckId)?.plateNumber ?? "Truck"} · ${booking.cargoType}`,
  );

  return (
    <RequireAuth role="TRUCK_OWNER">
      <DashboardShell role="TRUCK_OWNER">
        <div className="space-y-6">
          <Hero
            eyebrow="Truck owner workspace"
            title={`${hello}.`}
            subtitle={
              requests
                ? `${requests} request${requests === 1 ? " is" : "s are"} waiting for your answer. Once you accept, the importer pays 50% within the hour.`
                : ready
                  ? `${ready} trip${ready === 1 ? " is" : "s are"} paid and documented: ready to start.`
                  : "Your verified trucks are on the marketplace. Importers book the days they need; other days stay open."
            }
            actions={
              <>
                <HeroLink href="/dashboard/owner/bookings" primary>
                  <Icon name="inbox" className="h-4 w-4" /> Bookings
                  {requests ? <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">{requests}</span> : null}
                </HeroLink>
                <HeroLink href="/dashboard/owner/trucks/new">
                  <Icon name="plus" className="h-4 w-4" /> Add a truck
                </HeroLink>
              </>
            }
            aside={
              <div className="space-y-3 sm:w-80">
                <TodayLine />
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { value: requests, label: "requests" },
                    { value: ready, label: "ready" },
                    { value: onRoad, label: "on the road" },
                  ].map((item) => (
                    <div key={item.label} className="rounded-2xl bg-white/10 p-3 text-center ring-1 ring-white/20 backdrop-blur">
                      <p className="text-2xl font-semibold tabular-nums">{item.value}</p>
                      <p className="text-xs text-white/75">{item.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            }
          />

          <QuickActions
            items={[
              { href: "/dashboard/owner/bookings?status=PENDING", label: "Answer requests", hint: requests ? `${requests} waiting` : "Inbox is clear", icon: "inbox", badge: requests || undefined },
              { href: "/dashboard/owner/opportunities", label: "Find cargo", hint: "Quote on open requests", icon: "box" },
              { href: "/dashboard/owner/drivers", label: "Drivers", hint: `${myDrivers.length} on your team`, icon: "users" },
              { href: "/dashboard/wallet", label: "Wallet", hint: formatRwf(walletBalance), icon: "wallet" },
            ]}
          />

          {requests ? <NewRequests bookings={myBookings} trucks={mine} users={users} /> : null}

          {next && nextStage ? (
            <Spotlight
              eyebrow={nextStage === "ON_THE_ROAD" ? "On the road" : "Next departure"}
              title={`${nextTruck?.plateNumber ?? "Truck"} to ${next.destinationCity || next.destination}`}
              booking={next}
              countdown={
                nextStage === "ON_THE_ROAD"
                  ? <CountdownPill target={next.expectedDeliveryDate} label="Arrives" pastLabel="Due" />
                  : <CountdownPill target={next.pickupDate} label="Departs" pastLabel="Pickup was" />
              }
              facts={[
                { label: "Pickup", value: formatShortDay(next.pickupDate) },
                { label: "Delivery", value: formatShortDay(next.expectedDeliveryDate) },
                { label: "Cargo", value: `${next.cargoType}${next.cargoWeight ? ` · ${next.cargoWeight} t` : ""}` },
                { label: "Your share", value: next.payment ? formatRwf(next.payment.ownerAmountRwf) : next.agreedPriceRwf ? formatRwf(paymentShares(next.agreedPriceRwf).ownerAmountRwf) : "—" },
              ]}
              aside={
                <div className="space-y-2">
                  {nextImporter ? <ContactCard role="Importer" name={nextImporter.company || nextImporter.name} detail={nextImporter.company ? nextImporter.name : nextImporter.location} phone={nextImporter.phone} email={nextImporter.email} /> : null}
                  {nextDriver ? <ContactCard role="Driver" name={nextDriver.name} detail={`Licence ${nextDriver.licenceCategory}`} phone={nextDriver.phone} email={nextDriver.email} /> : null}
                </div>
              }
              actions={
                <>
                  <ActionLink href={`/dashboard/owner/bookings/${next.id}`} primary>
                    Open trip <span aria-hidden="true">→</span>
                  </ActionLink>
                  <ActionLink href="/dashboard/tracking"><Icon name="pin" className="h-4 w-4" /> Live map</ActionLink>
                </>
              }
            />
          ) : null}

          <section aria-labelledby="month-heading">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="month-heading" className="font-display text-lg font-semibold text-navy">{months.currentName} so far</h2>
              <p className="text-xs text-muted">Compared with {months.previousName} · {formatRwf(held)} held for you in escrow</p>
            </div>
            <div className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MonthTile label="Earned" value={earnedIn(months.current)} previous={earnedIn(months.previous)} format={formatRwf} icon="wallet" previousName={months.previousName} href="/dashboard/owner/earnings" />
              <MonthTile label="Trips completed" value={tripsIn(months.current)} previous={tripsIn(months.previous)} icon="check" unit="trips" previousName={months.previousName} href="/dashboard/owner/history" />
              <MonthTile label="Days booked" value={daysIn(months.current)} previous={daysIn(months.previous)} icon="calendar" unit="days" previousName={months.previousName} />
              <MonthTile label="Distance" value={kmIn(months.current)} previous={kmIn(months.previous)} format={formatKm} icon="route" previousName={months.previousName} />
            </div>
          </section>

          <section aria-labelledby="perf-heading">
            <h2 id="perf-heading" className="mb-3 font-display text-lg font-semibold text-navy">How you are doing</h2>
            <div className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <NumberTile label="Fleet booked this month" value={utilisation === null ? "—" : `${utilisation.toFixed(0)}%`} hint={`${formatInt(daysIn(months.current))} of ${formatInt(mine.length * daysThisMonth)} truck-days`} icon={<Icon name="gauge" />} />
              <NumberTile label="Requests accepted" value={acceptance === null ? "—" : `${acceptance.toFixed(0)}%`} hint={answered.length ? `${answered.length} answered in the last 90 days` : "No answers yet"} tone="good" icon={<Icon name="check" />} />
              <NumberTile label="Rating" value={rating === null ? "No reviews" : `${rating.toFixed(1)} / 5`} hint={`${formatInt(myReviews.length)} ${myReviews.length === 1 ? "review" : "reviews"}`} tone="warn" icon={<Icon name="star" />} />
              <NumberTile label="Verified trucks" value={`${verified} / ${mine.length}`} hint={verified < mine.length ? "Upload documents to list the rest" : "Every truck is listed"} tone="accent" icon={<Icon name="shield" />} href="/dashboard/owner/documents" />
            </div>
          </section>

          <TripPipeline bookings={myBookings} trucks={mine} />

          <LapsedTrips bookings={lapsed} href={(booking) => `/dashboard/owner/bookings/${booking.id}`} who="the importer" />

          <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
            <Agenda events={events} emptyText="No departures or deliveries in the next seven days." />

            <Panel title="Your drivers" subtitle="Usual truck shown. Approved drivers can be assigned to any of your trucks." action={<PanelLink href="/dashboard/owner/drivers">Manage</PanelLink>}>
              {myDrivers.length === 0 ? (
                <EmptyNote
                  title="No drivers yet"
                  text="Add your drivers so they can start trips, share their location and record deliveries."
                  action={<Link href="/dashboard/owner/drivers/new" className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark"><Icon name="plus" className="h-4 w-4" /> Add a driver</Link>}
                />
              ) : (
                <ul className="space-y-2.5">
                  {myDrivers.slice(0, 5).map((driver) => {
                    const truck = mine.find((item) => item.id === driver.assignedTruckId);
                    const status = DRIVER_STATUS[driver.status] ?? DRIVER_STATUS.OFF_DUTY;
                    return (
                      <li key={driver.id} className="flex items-center gap-3 rounded-xl border border-line bg-background/40 p-2.5">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white" aria-hidden="true">
                          {driver.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
                        </span>
                        <Link href={`/dashboard/owner/drivers/${driver.id}`} className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-navy hover:text-brand">{driver.name}</span>
                          <span className="flex items-center gap-2 text-xs text-muted">
                            {driver.verification === "APPROVED" ? (
                              <span className={`rounded-full px-2 py-0.5 font-semibold ${status.tone}`}>{status.label}</span>
                            ) : (
                              <span className="rounded-full bg-warn-soft px-2 py-0.5 font-semibold text-warn">{driver.verification === "REJECTED" ? "Not approved" : "Awaiting approval"}</span>
                            )}
                            <span className="truncate">{truck ? truck.plateNumber : "No truck"}</span>
                          </span>
                        </Link>
                        {driver.phone ? (
                          <a href={`tel:${driver.phone.replace(/\s+/g, "")}`} aria-label={`Call ${driver.name}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-good-soft text-good transition hover:bg-good hover:text-white">
                            <Icon name="phone" className="h-4 w-4" />
                          </a>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

            <Panel
              title="What importers say"
              subtitle={rating === null ? "Reviews of your trucks." : undefined}
              action={rating !== null ? <span className="flex items-center gap-2 text-sm font-semibold text-navy"><Stars rating={rating} /> {rating.toFixed(1)}</span> : undefined}
            >
              <ReviewList reviews={myReviews.slice(0, 3)} empty="Reviews appear after importers complete a trip with you." />
            </Panel>
          </div>

          <FleetCards trucks={mine} />

          <Checklist
            storageKey={`ibanga-owner-setup-${currentUser?.id ?? "guest"}`}
            title="Get your fleet earning"
            items={[
              { label: "List your first truck", hint: "Photos, capacity and where it goes", done: mine.length > 0, href: "/dashboard/owner/trucks/new" },
              { label: "Get a truck verified", hint: "Upload registration and insurance", done: verified > 0, href: "/dashboard/owner/documents" },
              { label: "Set a rate per km", hint: "Importers see a price instantly", done: mine.some((truck) => truck.pricePerKmRwf), href: "/dashboard/owner/trucks" },
              { label: "Choose destinations", hint: "Where your trucks deliver", done: mine.some((truck) => (truck.destinations ?? []).length > 0), href: "/dashboard/owner/trucks" },
              { label: "Add a driver", hint: "Drivers start trips and share location", done: myDrivers.length > 0, href: "/dashboard/owner/drivers/new" },
              { label: "Add your phone number", hint: "Importers call you about pickups", done: Boolean(currentUser?.phone), href: "/dashboard/owner/profile" },
            ]}
          />

          <HelpCard
            href="/dashboard/owner/support"
            tips={[
              "Answer requests quickly: fast owners win more bookings.",
              "After you accept, the importer has one hour to pay the 50% deposit.",
              "Keep insurance and registration up to date so your trucks stay listed.",
              "Your share is released to your wallet when the importer confirms receipt.",
            ]}
          />
          <UnitsNote />
        </div>
      </DashboardShell>
    </RequireAuth>
  );
}
