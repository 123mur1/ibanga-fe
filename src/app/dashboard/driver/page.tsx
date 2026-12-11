"use client";

import Link from "next/link";
import { RoleShell } from "@/components/common/role-shell";
import { TruckThumb } from "@/components/photos";
import { useNow } from "@/features/admin-platform/use-now";
import { DriverVerification } from "@/features/documents/driver-verification";
import { CurrentTrip } from "@/features/driver/current-trip";
import { TripHistory, UpcomingTrips } from "@/features/driver/trip-lists";
import { EmptyNote, Hero, Icon, NumberTile } from "@/features/importer-dashboard/kit";
import {
  Agenda,
  bookingEvents,
  ContactCard,
  CountdownPill,
  formatInt,
  formatKm,
  formatShortDay,
  HelpCard,
  inMonth,
  isLapsed,
  monthKeys,
  MonthTile,
  QuickActions,
  Stars,
  TodayLine,
  UnitsNote,
  useGreeting,
} from "@/features/role-home/home-kit";
import { PreTripChecklist } from "@/features/role-home/pre-trip-checklist";
import { useActor } from "@/hooks/use-actor";
import { useOps } from "@/hooks/use-ops";
import { useIbanga } from "@/lib/store";
import type { Booking } from "@/lib/types";

const byPickup = (a: Booking, b: Booking) => a.pickupDate.localeCompare(b.pickupDate);
const DRIVEN = ["IN_PROGRESS", "DELIVERED", "COMPLETED"];

export default function DriverDashboardPage() {
  const actor = useActor();
  const { trucks, users, bookings } = useIbanga();
  const ops = useOps();
  const now = useNow();
  const hello = useGreeting(actor?.name, "driver");
  const months = monthKeys(now);
  const driver = ops.drivers.find((item) => item.userId === actor?.id);
  const approved = driver?.verification === "APPROVED";
  // The API returns the trips of every truck the owner has put this driver on (usual truck and
  // assignments), and none until an administrator approves the driver.
  const allTrips = bookings;
  // A booking whose dates passed without the trip starting is not the driver's next trip.
  const lapsed = allTrips.filter((booking) => isLapsed(booking, now));
  const trips = allTrips.filter((booking) => !isLapsed(booking, now));

  const onRoad = trips.filter((booking) => booking.status === "IN_PROGRESS").sort(byPickup);
  const confirmed = trips.filter((booking) => booking.status === "ACCEPTED").sort(byPickup);
  const delivered = trips.filter((booking) => booking.status === "DELIVERED").sort(byPickup);
  const current = onRoad[0] ?? confirmed[0] ?? delivered[0];
  // The truck card follows the trip: the owner may put the driver on any of their trucks.
  const truck = trucks.find((item) => item.id === (current?.truckId ?? driver?.assignedTruckId));
  const owner = users.find((item) => item.id === (truck?.ownerId ?? driver?.ownerId));
  const otherTrucks = new Set(trips.filter((booking) => booking.truckId !== truck?.id && booking.status !== "COMPLETED" && booking.status !== "CANCELLED" && booking.status !== "REJECTED").map((booking) => booking.truckId)).size;
  const upcoming = trips
    .filter((booking) => (booking.status === "ACCEPTED" || booking.status === "PENDING") && booking.id !== current?.id)
    .sort(byPickup);
  const history = trips
    .filter((booking) => ["COMPLETED", "CANCELLED", "REJECTED", "DISPUTED"].includes(booking.status) || (booking.status === "DELIVERED" && booking.id !== current?.id))
    .sort((a, b) => b.pickupDate.localeCompare(a.pickupDate));
  const completed = trips.filter((booking) => booking.status === "COMPLETED").length;
  const importer = current ? users.find((user) => user.id === current.importerId) : undefined;

  const tripsIn = (month: string) => trips.filter((booking) => DRIVEN.includes(booking.status) && inMonth(booking.pickupDate, month)).length;
  const kmIn = (month: string) => trips.filter((booking) => DRIVEN.includes(booking.status) && inMonth(booking.pickupDate, month)).reduce((sum, booking) => sum + (booking.distanceKm ?? 0), 0);

  const licenceDays = driver?.licenceExpiry ? Math.floor((new Date(driver.licenceExpiry).getTime() - now) / 86_400_000) : null;
  const events = bookingEvents(
    trips.filter((booking) => ["ACCEPTED", "IN_PROGRESS", "DELIVERED"].includes(booking.status)),
    () => "/dashboard/driver#current-trip",
    (booking) => `${booking.cargoType}${booking.cargoWeight ? ` · ${booking.cargoWeight} t` : ""}`,
  );

  return (
    <RoleShell role="DRIVER">
      <div className="space-y-6">
        <Hero
          eyebrow="Driver workspace"
          title={`${hello}.`}
          subtitle={
            driver && !approved
              ? "Welcome to iBanga. Your trips appear here as soon as iBanga approves your driver profile."
              : onRoad.length
              ? "You are on the road. Share your location and send an update if anything changes. Drive safe."
              : current
                ? "Your next trip is below. Do your walk-around check, then start once the deposit and documents are in."
                : "No trip right now. Your truck owner's accepted bookings will appear here."
          }
          aside={
            <div className="space-y-3 sm:w-80">
              <TodayLine />
              {truck ? (
                <div className="flex items-center gap-3 rounded-2xl bg-white/10 p-3 ring-1 ring-white/20 backdrop-blur">
                  <TruckThumb photos={truck.photos} alt={truck.plateNumber} className="h-14 w-14 rounded-xl object-cover" />
                  <div className="min-w-0">
                    <p className="font-semibold">{truck.plateNumber}</p>
                    <p className="truncate text-xs text-white/75">{truck.truckType} · {truck.capacity} t · {truck.currentLocation}</p>
                    {otherTrucks ? <p className="text-xs text-white/75">+ trips on {otherTrucks} other {otherTrucks === 1 ? "truck" : "trucks"}</p> : null}
                  </div>
                </div>
              ) : null}
            </div>
          }
        />

        <QuickActions
          items={[
            { href: "/dashboard/driver#current-trip", label: current ? "Current trip" : "No trip yet", hint: current ? `${current.pickupCity || current.pickupLocation} → ${current.destinationCity || current.destination}` : "Waiting for a booking", icon: "steering" },
            { href: "/dashboard/tracking", label: "Live map", hint: "Where your trip is", icon: "pin" },
            { href: "/dashboard/notifications", label: "Messages", hint: "Updates from your owner", icon: "inbox" },
            { href: "/dashboard/driver/profile", label: "My profile", hint: "Licence and documents", icon: "user" },
          ]}
        />

        {licenceDays !== null && licenceDays <= 30 ? (
          <div role="alert" className={`flex items-start gap-3 rounded-2xl border p-4 ${licenceDays < 0 ? "border-bad/30 bg-bad-soft" : "border-warn/30 bg-warn-soft"}`}>
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${licenceDays < 0 ? "bg-bad" : "bg-warn"}`}><Icon name="alert" /></span>
            <div>
              <p className="font-semibold text-navy">{licenceDays < 0 ? "Your driving licence has expired" : `Your driving licence expires in ${licenceDays} ${licenceDays === 1 ? "day" : "days"}`}</p>
              <p className="text-sm text-muted">Expiry date {formatShortDay(driver!.licenceExpiry)}. Renew it and upload the new licence on your profile so you can keep driving.</p>
            </div>
          </div>
        ) : null}

        {driver && !approved ? (
          <div role="status" className={`flex items-start gap-3 rounded-2xl border p-4 ${driver.verification === "REJECTED" ? "border-bad/30 bg-bad-soft" : "border-brand/20 bg-brand-soft"}`}>
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${driver.verification === "REJECTED" ? "bg-bad" : "bg-brand"}`}><Icon name="shield" /></span>
            <div className="space-y-1">
              <p className="font-semibold text-navy">
                {driver.verification === "REJECTED"
                  ? "iBanga could not approve your driver profile yet"
                  : driver.verification === "PENDING"
                    ? "iBanga is checking your driver profile"
                    : "Your driver profile needs approval"}
              </p>
              <p className="text-sm text-muted">
                {driver.verification === "REJECTED"
                  ? `${driver.verificationNote ? `${driver.verificationNote} ` : ""}Update your documents on your profile and iBanga will check them again.`
                  : driver.verification === "PENDING"
                    ? "Your documents are with iBanga. Once you are approved, your truck owner can assign you to any of their trucks and the trips appear here."
                    : "Upload your driving licence on your profile. iBanga checks it, then your truck owner can assign you to trips."}
              </p>
              <Link href="/dashboard/driver/profile" className="inline-flex text-sm font-semibold text-brand hover:text-brand-dark">Go to my profile →</Link>
            </div>
          </div>
        ) : null}

        <div id="current-trip" className="scroll-mt-24 space-y-4">
          {!driver ? (
            <EmptyNote title="Your driver profile is not linked yet" text="Ask your truck owner to add you as a driver and assign you a truck. Your trips will then appear here." />
          ) : !approved ? null : current ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-navy">{onRoad.length ? "On the road now" : "Your next trip"}</h2>
                {current.status === "IN_PROGRESS" ? (
                  <CountdownPill target={current.expectedDeliveryDate} label="Delivery due" pastLabel="Delivery was due" />
                ) : current.status === "ACCEPTED" ? (
                  <CountdownPill target={current.pickupDate} label="Pickup" pastLabel="Pickup was" />
                ) : null}
              </div>
              <CurrentTrip booking={current} importerName={importer?.company || importer?.name} />
              <div className="grid gap-3 md:grid-cols-2">
                {owner ? <ContactCard role="Your truck owner" name={owner.company || owner.name} detail={owner.company ? owner.name : owner.location} phone={owner.phone} email={owner.email} /> : null}
                {importer ? <ContactCard role="Importer" name={importer.company || importer.name} detail={`${current.cargoType} · ${current.destinationCity || current.destination}`} phone={importer.phone} /> : null}
              </div>
              {current.status === "ACCEPTED" ? <PreTripChecklist bookingId={current.id} /> : null}
            </>
          ) : (
            <EmptyNote title="No current trip" text="When your truck owner accepts a booking for your truck, it appears here with everything you need on the road." />
          )}
        </div>

        {lapsed.length ? (
          <p className="rounded-xl border border-line bg-card px-4 py-3 text-sm text-muted">
            {lapsed.length} {lapsed.length === 1 ? "booking has" : "bookings have"} passed {lapsed.length === 1 ? "its" : "their"} dates without starting, so {lapsed.length === 1 ? "it is" : "they are"} not shown as upcoming. Your truck owner will cancel or reschedule {lapsed.length === 1 ? "it" : "them"}.
          </p>
        ) : null}

        <section aria-labelledby="month-heading">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="month-heading" className="font-display text-lg font-semibold text-navy">Your driving record</h2>
            <p className="text-xs text-muted">{months.currentName} compared with {months.previousName}</p>
          </div>
          <div className="stagger grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MonthTile label={`Trips in ${months.currentName}`} value={tripsIn(months.current)} previous={tripsIn(months.previous)} icon="steering" unit="trips" previousName={months.previousName} />
            <MonthTile label={`Distance in ${months.currentName}`} value={kmIn(months.current)} previous={kmIn(months.previous)} format={formatKm} icon="route" previousName={months.previousName} />
            <NumberTile
              label="On-time deliveries"
              value={driver && driver.tripsCompleted ? `${driver.onTimeRate.toFixed(0)}%` : "—"}
              hint={driver ? `${formatInt(Math.max(driver.tripsCompleted, completed))} trips completed in total` : "No trips yet"}
              tone="good"
              icon={<Icon name="clock" />}
            />
            <div className="flex items-start gap-3 rounded-2xl border border-line bg-card p-4 shadow-soft">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warn-soft text-warn"><Icon name="star" /></span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-muted">Your rating</p>
                {driver && driver.rating ? (
                  <>
                    <p className="mt-0.5 text-xl font-semibold tabular-nums text-navy sm:text-2xl">{driver.rating.toFixed(1)} <span className="text-sm font-medium text-muted">/ 5</span></p>
                    <Stars rating={driver.rating} size="h-3.5 w-3.5" />
                  </>
                ) : (
                  <p className="mt-0.5 text-sm text-muted">Ratings appear after your first deliveries.</p>
                )}
              </div>
            </div>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-3">
          <Agenda events={events} emptyText="Nothing on your calendar this week. Enjoy the rest." />
          <UpcomingTrips bookings={upcoming} />
          <TripHistory bookings={history} />
        </div>

        <DriverVerification />

        <HelpCard
          href="/contact"
          tips={[
            "Share your location while driving so the importer and owner can follow the trip.",
            "Running late? Send a trip update straight away: the importer is told automatically.",
            "Take clear photos of the cargo and signed papers when you deliver.",
            "Rest every few hours. iBanga records rest stops so nobody worries.",
          ]}
        />
        <UnitsNote />
      </div>
    </RoleShell>
  );
}
