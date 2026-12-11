"use client";

import Link from "next/link";
import { useMemo } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { TruckThumb } from "@/components/photos";
import { RequireAuth } from "@/components/require-auth";
import { useNow } from "@/features/admin-platform/use-now";
import { ActionCenter, importerActions } from "@/features/importer-dashboard/action-center";
import { EmptyNote, Hero, HeroLink, Icon, Panel, PanelLink } from "@/features/importer-dashboard/kit";
import { ActiveTrips, RecentBookings } from "@/features/importer-dashboard/trip-lists";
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
  Spotlight,
  Stars,
  TodayLine,
  UnitsNote,
  useGreeting,
} from "@/features/role-home/home-kit";
import { bookingStage, type BookingStage } from "@/lib/booking-stage";
import { useIbanga } from "@/lib/store";
import type { Booking } from "@/lib/types";

/** Which trip deserves the spotlight: the one that needs the importer soonest. */
const SPOTLIGHT_ORDER: BookingStage[] = ["DEPOSIT_DUE", "BALANCE_DUE", "ON_THE_ROAD", "DOCUMENTS_DUE", "DOCUMENTS_IN_REVIEW", "READY_TO_START", "REQUESTED"];
const PAID = ["FUNDED", "HELD", "RELEASED"];

const NEXT_STEP: Partial<Record<BookingStage, { label: string; primary: boolean }>> = {
  DEPOSIT_DUE: { label: "Pay the deposit", primary: true },
  DOCUMENTS_DUE: { label: "Upload documents", primary: true },
  DOCUMENTS_IN_REVIEW: { label: "See document status", primary: false },
  BALANCE_DUE: { label: "Confirm receipt & pay", primary: true },
  ON_THE_ROAD: { label: "Open booking", primary: false },
  READY_TO_START: { label: "Open booking", primary: false },
  REQUESTED: { label: "Open booking", primary: false },
};

export default function ImporterHome() {
  const { currentUser, bookings, trucks, reviews, walletBalance } = useIbanga();
  const now = useNow();
  const hello = useGreeting(currentUser?.name);
  const allMine = useMemo(() => bookings.filter((booking) => booking.importerId === currentUser?.id), [bookings, currentUser?.id]);
  // Bookings whose dates passed without the trip starting are listed apart, never as "in motion".
  const lapsed = useMemo(() => allMine.filter((booking) => isLapsed(booking, now)), [allMine, now]);
  const mine = useMemo(() => allMine.filter((booking) => !isLapsed(booking, now)), [allMine, now]);
  const months = monthKeys(now);

  const active = mine.filter((booking) => ["ACCEPTED", "IN_PROGRESS", "DELIVERED"].includes(booking.status)).length;
  const requested = mine.filter((booking) => booking.status === "PENDING").length;
  const completedAll = mine.filter((booking) => booking.status === "COMPLETED").length;
  const todo = importerActions(mine).length;

  // This month vs last month, on the Kigali calendar.
  const spentIn = (month: string) =>
    mine.reduce((sum, booking) => sum + (booking.payment && PAID.includes(booking.payment.status) && inMonth(booking.payment.paidAt, month) ? booking.payment.amountRwf : 0), 0);
  const bookedIn = (month: string) => mine.filter((booking) => inMonth(booking.createdAt, month)).length;
  const deliveredIn = (month: string) =>
    mine.filter((booking) => booking.status === "COMPLETED" && inMonth(booking.payment?.balancePaidAt ?? booking.payment?.releasedAt ?? booking.expectedDeliveryDate, month)).length;
  const kmIn = (month: string) => mine.filter((booking) => inMonth(booking.pickupDate, month) && !["REJECTED", "CANCELLED"].includes(booking.status)).reduce((sum, booking) => sum + (booking.distanceKm ?? 0), 0);

  const next = useMemo(
    () =>
      [...mine]
        .filter((booking) => SPOTLIGHT_ORDER.includes(bookingStage(booking)))
        .sort((a, b) => SPOTLIGHT_ORDER.indexOf(bookingStage(a)) - SPOTLIGHT_ORDER.indexOf(bookingStage(b)) || a.pickupDate.localeCompare(b.pickupDate))[0],
    [mine],
  );
  const nextTruck = next ? trucks.find((truck) => truck.id === next.truckId) : undefined;
  const nextStage = next ? bookingStage(next) : null;

  // Trucks that already delivered for this importer, best rated first: one tap to book again.
  const trusted = useMemo(() => {
    const ids = [...new Set(mine.filter((booking) => booking.status === "COMPLETED").map((booking) => booking.truckId))];
    return ids
      .map((id) => {
        const truck = trucks.find((item) => item.id === id);
        const truckReviews = reviews.filter((review) => review.truckId === id);
        return {
          id,
          truck,
          trips: mine.filter((booking) => booking.truckId === id && booking.status === "COMPLETED").length,
          rating: truckReviews.length ? truckReviews.reduce((sum, review) => sum + review.rating, 0) / truckReviews.length : null,
        };
      })
      .filter((item) => item.truck)
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.trips - a.trips)
      .slice(0, 4);
  }, [mine, trucks, reviews]);

  // The corridors this importer uses most.
  const routes = useMemo(() => {
    const map = new Map<string, Booking[]>();
    for (const booking of mine.filter((item) => !["REJECTED", "CANCELLED"].includes(item.status))) {
      const key = `${booking.pickupCity || booking.pickupLocation} → ${booking.destinationCity || booking.destination}`;
      map.set(key, [...(map.get(key) ?? []), booking]);
    }
    return [...map]
      .map(([route, list]) => {
        const priced = list.filter((booking) => booking.agreedPriceRwf);
        return {
          route,
          trips: list.length,
          average: priced.length ? priced.reduce((sum, booking) => sum + booking.agreedPriceRwf!, 0) / priced.length : null,
          km: list.find((booking) => booking.distanceKm)?.distanceKm ?? null,
        };
      })
      .sort((a, b) => b.trips - a.trips)
      .slice(0, 4);
  }, [mine]);

  const live = mine.filter((booking) => ["PENDING", "ACCEPTED", "IN_PROGRESS", "DELIVERED"].includes(booking.status));
  const events = bookingEvents(live, (booking) => `/dashboard/importer/bookings/${booking.id}`, (booking) => `${booking.cargoType} · ${trucks.find((truck) => truck.id === booking.truckId)?.plateNumber ?? "Truck"}`);

  return (
    <RequireAuth role="IMPORTER">
      <DashboardShell role="IMPORTER">
        <div className="space-y-6">
          <Hero
            eyebrow="Importer workspace"
            title={`${hello}.`}
            subtitle={
              todo
                ? `You have ${todo} thing${todo === 1 ? "" : "s"} to do below. Deposits are due within an hour of the owner accepting.`
                : active
                  ? `${active} trip${active === 1 ? " is" : "s are"} moving. Everything is on track; we will tell you the moment something needs you.`
                  : "Find a verified truck, send a request and pay half once the owner accepts. The rest is paid when your cargo arrives."
            }
            actions={
              <>
                <HeroLink href="/trucks" primary>
                  <Icon name="search" className="h-4 w-4" /> Find a truck
                </HeroLink>
                <HeroLink href="/dashboard/importer/bookings">
                  <Icon name="calendar" className="h-4 w-4" /> My bookings
                  {requested ? <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-brand-dark">{requested}</span> : null}
                </HeroLink>
              </>
            }
            aside={
              <div className="space-y-3 sm:w-80">
                <TodayLine />
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { value: active, label: "in motion" },
                    { value: todo, label: "to do" },
                    { value: completedAll, label: "delivered" },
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
              { href: "/trucks", label: "Find a truck", hint: "Verified trucks, live prices", icon: "search" },
              { href: "/dashboard/importer/cargo-requests/new", label: "Post a cargo request", hint: "Let owners quote you", icon: "box" },
              { href: "/dashboard/tracking", label: "Track shipments", hint: active ? `${active} on the move` : "Live map", icon: "route", badge: active || undefined },
              { href: "/dashboard/wallet", label: "Wallet", hint: formatRwf(walletBalance), icon: "wallet" },
            ]}
          />

          {todo ? <ActionCenter bookings={mine} /> : null}

          {next && nextStage ? (
            <Spotlight
              eyebrow={nextStage === "ON_THE_ROAD" ? "On the road" : "Next up"}
              title={`${next.cargoType} to ${next.destinationCity || next.destination}`}
              booking={next}
              countdown={
                nextStage === "ON_THE_ROAD" || nextStage === "BALANCE_DUE"
                  ? <CountdownPill target={next.expectedDeliveryDate} label="Arrives" pastLabel="Due" />
                  : <CountdownPill target={next.pickupDate} label="Pickup" pastLabel="Pickup was" />
              }
              facts={[
                { label: "Pickup", value: formatShortDay(next.pickupDate) },
                { label: "Delivery", value: formatShortDay(next.expectedDeliveryDate) },
                { label: "Cargo", value: `${next.cargoType}${next.cargoWeight ? ` · ${next.cargoWeight} t` : ""}` },
                { label: "Price", value: next.agreedPriceRwf ? formatRwf(next.agreedPriceRwf) : "Pending" },
              ]}
              aside={
                nextTruck?.owner ? (
                  <ContactCard role={`Truck owner · ${nextTruck.plateNumber}`} name={nextTruck.owner.name} detail={`${nextTruck.truckType} · ${nextTruck.capacity} t`} phone={nextTruck.owner.phone} email={nextTruck.owner.email} />
                ) : null
              }
              actions={
                <>
                  <ActionLink href={`/dashboard/importer/bookings/${next.id}`} primary={NEXT_STEP[nextStage]?.primary ?? false}>
                    {NEXT_STEP[nextStage]?.label ?? "Open booking"} <span aria-hidden="true">→</span>
                  </ActionLink>
                  {nextStage === "ON_THE_ROAD" ? <ActionLink href="/dashboard/tracking"><Icon name="pin" className="h-4 w-4" /> Live map</ActionLink> : null}
                </>
              }
            />
          ) : null}

          <section aria-labelledby="month-heading">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="month-heading" className="font-display text-lg font-semibold text-navy">{months.currentName} so far</h2>
              <p className="text-xs text-muted">Compared with {months.previousName}</p>
            </div>
            <div className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MonthTile label="Paid" value={spentIn(months.current)} previous={spentIn(months.previous)} format={formatRwf} icon="card" previousName={months.previousName} higherIsBetter={false} href="/dashboard/importer/payments" />
              <MonthTile label="Bookings made" value={bookedIn(months.current)} previous={bookedIn(months.previous)} icon="calendar" unit="bookings" previousName={months.previousName} href="/dashboard/importer/bookings" />
              <MonthTile label="Deliveries completed" value={deliveredIn(months.current)} previous={deliveredIn(months.previous)} icon="check" unit="deliveries" previousName={months.previousName} />
              <MonthTile label="Distance booked" value={kmIn(months.current)} previous={kmIn(months.previous)} format={formatKm} icon="route" previousName={months.previousName} />
            </div>
          </section>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <ActiveTrips bookings={mine} trucks={trucks} />
            <Agenda events={events} emptyText="No pickups or deliveries in the next seven days. Book a truck when you are ready." />
          </div>

          <LapsedTrips bookings={lapsed} href={(booking) => `/dashboard/importer/bookings/${booking.id}`} who="the truck owner" />

          <Checklist
            storageKey={`ibanga-importer-setup-${currentUser?.id ?? "guest"}`}
            title="Get the most out of iBanga"
            items={[
              { label: "Add your phone number", hint: "Owners and drivers call you about pickups", done: Boolean(currentUser?.phone), href: "/dashboard/importer/profile" },
              { label: "Add your company", hint: "Shown on receipts and documents", done: Boolean(currentUser?.company), href: "/dashboard/importer/profile" },
              { label: "Add a profile photo", hint: "Helps owners recognise you", done: Boolean(currentUser?.photo), href: "/dashboard/importer/profile" },
              { label: "Send your first request", hint: "Pick a verified truck and your dates", done: allMine.length > 0, href: "/trucks" },
              { label: "Complete a delivery", hint: "Confirm receipt and pay the balance", done: completedAll > 0, href: "/dashboard/importer/bookings" },
              { label: "Review a truck", hint: "Your rating helps other importers", done: reviews.some((review) => review.authorId === currentUser?.id), href: "/dashboard/importer/bookings?status=COMPLETED" },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
            <Panel title="Book again" subtitle="Trucks that already delivered for you." action={<PanelLink href="/trucks">All trucks</PanelLink>}>
              {trusted.length === 0 ? (
                <EmptyNote title="No favourites yet" text="Trucks that complete a delivery for you appear here, ready to book again." />
              ) : (
                <ul className="space-y-2.5">
                  {trusted.map(({ id, truck, trips, rating }) => (
                    <li key={id}>
                      <Link href={`/trucks/${id}`} className="group flex items-center gap-3 rounded-xl border border-line bg-background/40 p-2.5 transition hover:border-brand/30 hover:bg-card hover:shadow-soft">
                        <TruckThumb photos={truck!.photos} alt={truck!.plateNumber} className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-navy group-hover:text-brand">{truck!.truckType} · {truck!.plateNumber}</span>
                          <span className="flex items-center gap-2 text-xs text-muted">
                            {rating !== null ? <Stars rating={rating} size="h-3 w-3" /> : null}
                            {formatInt(trips)} {trips === 1 ? "trip" : "trips"} with you
                          </span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-brand-soft px-2.5 py-1.5 text-xs font-semibold text-brand-dark">
                          <Icon name="repeat" className="h-3.5 w-3.5" /> Book
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel title="Your routes" subtitle="The corridors you ship on most.">
              {routes.length === 0 ? (
                <EmptyNote title="No routes yet" text="Your most used pickup → destination pairs will appear here." />
              ) : (
                <ul className="space-y-2.5">
                  {routes.map((route, index) => (
                    <li key={route.route} className="flex items-center gap-3 rounded-xl border border-line bg-background/40 p-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-sm font-bold text-white">{index + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-navy">{route.route}</span>
                        <span className="block text-xs text-muted">
                          {formatInt(route.trips)} {route.trips === 1 ? "trip" : "trips"}
                          {route.km ? ` · ${formatKm(route.km)}` : ""}
                          {route.average ? ` · avg ${formatRwf(route.average)}` : ""}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <RecentBookings bookings={mine} />
          </div>

          <HelpCard
            href="/dashboard/importer/support"
            tips={[
              "Pay the 50% deposit within one hour of the owner accepting, or the dates are released.",
              "Upload the cargo and tax documents early so the driver can leave on time.",
              "Your money stays in escrow until you confirm the cargo arrived.",
              "Something wrong on delivery? Report a problem before you confirm receipt.",
            ]}
          />
          <UnitsNote />
        </div>
      </DashboardShell>
    </RequireAuth>
  );
}
