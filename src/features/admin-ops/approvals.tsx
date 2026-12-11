"use client";

import Link from "next/link";
import { useState } from "react";
import { Section } from "@/components/common/layout-blocks";
import { StatusBadge } from "@/components/common/status-badge";
import { StatCard } from "@/components/ui";
import { useNow } from "@/features/admin-platform/use-now";
import { BookingDocumentsPanel } from "@/features/importer-dashboard/booking-documents-panel";
import { Icon } from "@/features/importer-dashboard/kit";
import { useAction } from "@/hooks/use-action";
import { useActor } from "@/hooks/use-actor";
import { useOps } from "@/hooks/use-ops";
import { pendingDocuments } from "@/lib/booking-stage";
import { formatDate } from "@/lib/format";
import { useIbanga } from "@/lib/store";
import type { Booking } from "@/lib/types";
import { services } from "@/services";
import type { Driver } from "@/types/ops";
import { ExpiryBadge } from "./document-list";
import { TextLink, useAdminLookups, useAdminPermission } from "./use-admin";

const ADMIN = "/dashboard/admin";
const DAY = 86_400_000;

/** Approve or reject a driver. Only approved drivers can be assigned to trucks and run trips. */
export function DriverApprovalActions({ driver, compact = false }: { driver: Driver; compact?: boolean }) {
  const actor = useActor();
  const ops = useOps();
  const { run, busy } = useAction();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const approved = driver.verification === "APPROVED";
  const hasLicence = ops.documents.some(
    (doc) => doc.subjectKind === "DRIVER" && doc.subjectId === driver.id && doc.type === "DRIVER_LICENCE" && doc.status !== "REJECTED",
  );

  const decide = async (approve: boolean) => {
    if (!actor) return;
    const saved = await run(() => services.drivers.setVerification(actor, driver.id, approve ? { approve } : { approve, reason: reason.trim() }), {
      success: approve ? `${driver.name} is approved. The owner can now assign them to any of their trucks.` : `${driver.name} is not approved. The owner and driver were told why.`,
    });
    if (saved) {
      setRejecting(false);
      setReason("");
    }
  };

  return (
    <div className={compact ? "space-y-2" : "space-y-3"}>
      {!compact ? (
        <p className="text-sm text-muted">
          {approved
            ? "This driver is approved: the owner can assign them to any of their trucks, and they see and run the trips of those trucks."
            : "Until you approve this driver, the owner cannot assign them and they see no trips. Check the licence and identity before approving."}
        </p>
      ) : null}
      {driver.verification === "REJECTED" && driver.verificationNote ? (
        <p className="text-xs text-bad">Last decision: not approved. {driver.verificationNote}</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {!approved ? (
          <button
            type="button"
            disabled={busy || !hasLicence}
            onClick={() => void decide(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-good px-3 text-sm font-semibold text-white transition hover:bg-good/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="check" className="h-4 w-4" /> Approve driver
          </button>
        ) : null}
        <button
          type="button"
          disabled={busy}
          onClick={() => setRejecting((open) => !open)}
          aria-expanded={rejecting}
          className="inline-flex h-9 items-center rounded-lg border border-line bg-white px-3 text-sm font-semibold text-bad transition hover:border-bad/40 disabled:opacity-50"
        >
          {approved ? "Withdraw approval" : "Reject"}
        </button>
        {!hasLicence && !approved ? <span className="text-xs text-warn">No driving licence on file yet: approval opens once one is uploaded.</span> : null}
      </div>
      {rejecting ? (
        <div className="space-y-2 rounded-xl border border-line bg-background p-3">
          <label className="block text-sm font-medium text-navy">
            Reason, shown to the owner and the driver
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={2}
              maxLength={500}
              placeholder="For example: the licence photo is unreadable, please upload a clear scan."
              className="mt-1.5 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy || reason.trim().length < 5}
              onClick={() => void decide(false)}
              className="inline-flex h-9 items-center rounded-lg bg-bad px-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {approved ? "Withdraw approval" : "Reject driver"}
            </button>
            <button type="button" onClick={() => setRejecting(false)} className="inline-flex h-9 items-center rounded-lg border border-line bg-white px-3 text-sm font-semibold text-navy">
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function pickupHint(booking: Booking, now: number) {
  const days = Math.floor((new Date(booking.pickupDate).getTime() - now) / DAY);
  if (days < 0) return { text: `Pickup was ${formatDate(booking.pickupDate)}`, urgent: true };
  if (days === 0) return { text: "Pickup today", urgent: true };
  if (days === 1) return { text: "Pickup tomorrow", urgent: true };
  return { text: `Pickup ${formatDate(booking.pickupDate)} · in ${days} days`, urgent: false };
}

function DocumentQueue({ bookings }: { bookings: Booking[] }) {
  const { userName, truckLabel } = useAdminLookups();
  const now = useNow();
  if (!bookings.length) {
    return (
      <p className="flex items-center gap-2 rounded-xl border border-good/25 bg-good-soft/60 px-4 py-3 text-sm text-good">
        <Icon name="check" className="h-4 w-4" /> No booking documents are waiting. Every uploaded document has been checked.
      </p>
    );
  }
  return (
    <ul className="space-y-4">
      {bookings.map((booking) => {
        const hint = pickupHint(booking, now);
        return (
          <li key={booking.id} className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-semibold text-navy">
                {booking.pickupCity || booking.pickupLocation} → {booking.destinationCity || booking.destination}
                <span className="font-normal text-muted"> · {booking.cargoType}{booking.cargoWeight ? `, ${booking.cargoWeight} t` : ""}</span>
              </p>
              <span className={`inline-flex items-center gap-1 text-xs font-semibold ${hint.urgent ? "text-warn" : "text-muted"}`}>
                <Icon name="clock" className="h-3.5 w-3.5" /> {hint.text}
              </span>
            </div>
            <p className="text-xs text-muted">
              Importer {userName(booking.importerId)} · truck {truckLabel(booking.truckId)} ·{" "}
              <TextLink href={`${ADMIN}/bookings/${booking.id}`}>Open booking</TextLink>
            </p>
            <BookingDocumentsPanel booking={booking} role="ADMIN" />
          </li>
        );
      })}
    </ul>
  );
}

const VERIFICATION_ORDER: Record<string, number> = { PENDING: 0, NOT_SUBMITTED: 1, EXPIRED: 2, REJECTED: 3 };

function DriverQueue({ drivers }: { drivers: Driver[] }) {
  const { userName } = useAdminLookups();
  const ops = useOps();
  if (!drivers.length) {
    return (
      <p className="flex items-center gap-2 rounded-xl border border-good/25 bg-good-soft/60 px-4 py-3 text-sm text-good">
        <Icon name="check" className="h-4 w-4" /> Every registered driver is approved.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line">
      {drivers.map((driver) => {
        const docs = ops.documents.filter((doc) => doc.subjectKind === "DRIVER" && doc.subjectId === driver.id);
        return (
          <li key={driver.id} className="grid gap-3 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <div className="min-w-0 space-y-1">
              <p className="flex flex-wrap items-center gap-2 font-semibold text-navy">
                <Link href={`${ADMIN}/drivers/${driver.id}`} className="hover:text-brand">{driver.name}</Link>
                <span className="text-xs font-normal text-muted">{driver.ref}</span>
                <StatusBadge family="verification" status={driver.verification} />
              </p>
              <p className="text-sm text-muted">Works for {userName(driver.ownerId)} · {driver.phone}</p>
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
                Licence {driver.licenceNumber} · category {driver.licenceCategory} · expires {formatDate(driver.licenceExpiry)}
                <ExpiryBadge expiryDate={driver.licenceExpiry} />
              </p>
              <p className="text-xs text-muted">
                {docs.length ? `${docs.length} ${docs.length === 1 ? "document" : "documents"} on file` : "No documents on file"} ·{" "}
                <TextLink href={`${ADMIN}/drivers/${driver.id}`}>Review profile and documents</TextLink>
              </p>
            </div>
            <DriverApprovalActions driver={driver} compact />
          </li>
        );
      })}
    </ul>
  );
}

/** One place for what needs an administrator's approval: booking documents and drivers. */
export function ApprovalsView() {
  const { bookings } = useIbanga();
  const ops = useOps();
  const now = useNow();
  const canDocuments = useAdminPermission("bookings");
  const canDrivers = useAdminPermission("drivers");

  const waitingBookings = bookings
    .filter((booking) => booking.status === "ACCEPTED" && pendingDocuments(booking).length > 0)
    .sort((a, b) => a.pickupDate.localeCompare(b.pickupDate));
  const waitingDocuments = waitingBookings.reduce((sum, booking) => sum + pendingDocuments(booking).length, 0);
  const soon = waitingBookings.filter((booking) => new Date(booking.pickupDate).getTime() - now < 2 * DAY).length;
  const drivers = ops.drivers
    .filter((driver) => driver.verification !== "APPROVED")
    .sort((a, b) => (VERIFICATION_ORDER[a.verification] ?? 9) - (VERIFICATION_ORDER[b.verification] ?? 9) || a.name.localeCompare(b.name));
  const driversRequested = drivers.filter((driver) => driver.verification === "PENDING").length;

  return (
    <div className="mt-6 space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Documents to check" value={waitingDocuments} hint={`On ${waitingBookings.length} ${waitingBookings.length === 1 ? "booking" : "bookings"}`} accent={waitingDocuments ? "warn" : undefined} />
        <StatCard label="Pickups within 48 h" value={soon} hint="Trips blocked until you decide" accent={soon ? "warn" : undefined} />
        <StatCard label="Drivers asking for approval" value={driversRequested} hint="Documents submitted" accent={driversRequested ? "warn" : undefined} />
        <StatCard label="Drivers not approved" value={drivers.length} hint="Cannot be assigned or run trips" />
      </div>

      {canDocuments ? (
        <Section title="Booking documents" description="Cargo and tax documents uploaded by importers. Trips cannot start until both are approved. Earliest pickup first.">
          <DocumentQueue bookings={waitingBookings} />
        </Section>
      ) : null}

      {canDrivers ? (
        <Section title="Drivers" description="Approve a driver once their licence and identity are checked. Owners can then assign them to any of their trucks.">
          <DriverQueue drivers={drivers} />
        </Section>
      ) : null}
    </div>
  );
}
