"use client";

/**
 * Building blocks for the importer, truck owner and driver home pages. Cards, numbers and lists
 * only (no charts on these roles' pages).
 *
 * International conventions used throughout:
 * - Dates read "Fri 11 Dec 2026" (day-month-year, no ambiguous numeric dates), times are 24-hour.
 * - Every time is Kigali time and says so (Africa/Kigali, UTC+02:00).
 * - Money carries its ISO 4217 code (RWF), distances are km, weights are tonnes (t).
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { kigaliDay } from "@/features/admin-dashboard/metrics";
import { EmptyNote, Icon, Panel, RouteLine, useTicker, type IconName } from "@/features/importer-dashboard/kit";
import { bookingStage, STAGE_ORDER, type BookingStage } from "@/lib/booking-stage";
import type { Booking, Review } from "@/lib/types";

export const TZ = "Africa/Kigali";
const OFFSET_MS = 2 * 3_600_000;

const longDate = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ });
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ });
const shortDay = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const shortDayYear = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" });
const integer = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });

export const formatInt = (value: number) => integer.format(value);
export const formatRwf = (value: number) => `RWF ${integer.format(Math.round(value))}`;
export const formatKm = (value: number) => `${integer.format(Math.round(value))} km`;

/** "Fri 11 Dec" for a stored date or a YYYY-MM-DD key; the year is added outside the current year. */
export function formatShortDay(value: string) {
  const key = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : kigaliDay(value);
  if (!key) return value;
  const thisYear = (kigaliDay(Date.now()) ?? "").slice(0, 4);
  return (key.startsWith(thisYear) ? shortDay : shortDayYear).format(new Date(`${key}T00:00:00Z`));
}

/**
 * A booking whose dates have passed without the trip starting: still requested or accepted after
 * its expected delivery day. It is no longer "in motion" and must not be shown as the next trip.
 */
export function isLapsed(booking: Booking, now: number) {
  if (booking.status !== "PENDING" && booking.status !== "ACCEPTED") return false;
  const end = kigaliDay(booking.expectedDeliveryDate) ?? kigaliDay(booking.pickupDate);
  const today = kigaliDay(now);
  return Boolean(end && today && end < today);
}

// ---------------------------------------------------------------------------------------------
// Greeting and clock
// ---------------------------------------------------------------------------------------------

export function kigaliHour(now: number) {
  return new Date(now + OFFSET_MS).getUTCHours();
}

export function greeting(now: number): { text: string; icon: IconName } {
  const hour = kigaliHour(now);
  if (hour >= 5 && hour < 12) return { text: "Good morning", icon: "sun" };
  if (hour >= 12 && hour < 17) return { text: "Good afternoon", icon: "sun" };
  return { text: "Good evening", icon: "moon" };
}

/** "Friday, 11 December 2026 · 09:41 Kigali time (UTC+02:00)", ticking every 30 s. */
export function TodayLine() {
  const now = useTicker(30_000);
  const { icon } = greeting(now);
  return (
    <p className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/85 ring-1 ring-white/20">
      <Icon name={icon} className="h-3.5 w-3.5" />
      <span>{longDate.format(now)}</span>
      <span aria-hidden="true">·</span>
      <time className="tabular-nums" dateTime={new Date(now).toISOString()}>{clock.format(now)}</time>
      <span className="text-white/65">Kigali time (UTC+02:00)</span>
    </p>
  );
}

export function useGreeting(name: string | undefined, fallback = "there") {
  const now = useTicker(60_000);
  const first = (name ?? "").trim().split(/\s+/)[0] || fallback;
  return `${greeting(now).text}, ${first}`;
}

// ---------------------------------------------------------------------------------------------
// Months (Kigali calendar)
// ---------------------------------------------------------------------------------------------

/** YYYY-MM of this month and the month before, plus the previous month's name. */
export function monthKeys(now: number) {
  const today = kigaliDay(now)!;
  const [year, month] = today.split("-").map(Number);
  const previous = new Date(Date.UTC(year, month - 2, 1));
  return {
    current: today.slice(0, 7),
    previous: previous.toISOString().slice(0, 7),
    currentName: monthName.format(new Date(Date.UTC(year, month - 1, 1))),
    previousName: monthName.format(previous),
  };
}

export const inMonth = (value: string | null | undefined, month: string) => (kigaliDay(value) ?? "").startsWith(month);

// ---------------------------------------------------------------------------------------------
// Number tile comparing this month with last month (numbers, not a chart)
// ---------------------------------------------------------------------------------------------

export function MonthTile({
  label,
  value,
  previous,
  format = formatInt,
  icon,
  previousName,
  higherIsBetter = true,
  unit,
  href,
}: {
  label: string;
  value: number;
  previous: number;
  format?: (value: number) => string;
  icon: IconName;
  previousName: string;
  higherIsBetter?: boolean;
  /** Noun for the difference text, e.g. "trips". Money and km formats carry their own unit. */
  unit?: string;
  href?: string;
}) {
  const diff = value - previous;
  const good = diff !== 0 && (diff > 0) === higherIsBetter;
  const text =
    diff === 0
      ? `Same as ${previousName}`
      : `${format(Math.abs(diff))}${unit ? ` ${unit}` : ""} ${diff > 0 ? "more" : "less"} than ${previousName}`;
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted">{label}</p>
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand [&_svg]:h-4.5 [&_svg]:w-4.5">
          <Icon name={icon} />
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-navy">{format(value)}</p>
      <p className={`mt-auto pt-2 text-xs font-semibold ${diff === 0 ? "text-muted" : good ? "text-good" : "text-bad"}`}>
        <span aria-hidden="true">{diff === 0 ? "→ " : diff > 0 ? "▲ " : "▼ "}</span>
        {text}
      </p>
    </>
  );
  const className = "flex min-h-32 flex-col rounded-2xl border border-line bg-card p-4 shadow-soft transition duration-200 hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-card motion-reduce:hover:translate-y-0";
  return href ? <Link href={href} className={className}>{body}</Link> : <div className={className}>{body}</div>;
}

// ---------------------------------------------------------------------------------------------
// Journey stepper: every step named, so progress is readable without colour
// ---------------------------------------------------------------------------------------------

const STEP_SHORT: Partial<Record<BookingStage, string>> = {
  REQUESTED: "Requested",
  DEPOSIT_DUE: "Deposit",
  DOCUMENTS_DUE: "Documents",
  DOCUMENTS_IN_REVIEW: "Checked",
  READY_TO_START: "Ready",
  ON_THE_ROAD: "On the road",
  BALANCE_DUE: "Delivered",
  COMPLETED: "Completed",
};

export function JourneySteps({ booking }: { booking: Booking }) {
  const stage = bookingStage(booking);
  const index = STAGE_ORDER.indexOf(stage);
  if (index < 0) return null;
  return (
    <ol className="flex items-start" aria-label={`Journey: step ${index + 1} of ${STAGE_ORDER.length}, ${STEP_SHORT[stage] ?? stage}`}>
      {STAGE_ORDER.map((step, position) => {
        const done = position < index;
        const current = position === index;
        return (
          <li key={step} className="relative flex flex-1 flex-col items-center text-center" aria-current={current ? "step" : undefined}>
            {position > 0 ? (
              <span className={`absolute right-1/2 top-3.5 h-0.5 w-full -translate-y-1/2 ${position <= index ? "bg-brand" : "bg-line"}`} aria-hidden="true" />
            ) : null}
            <span
              className={`relative z-1 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ring-4 ring-card transition ${
                done ? "bg-brand text-white" : current ? "bg-accent text-white shadow-soft" : "bg-background text-muted ring-card"
              }`}
            >
              {done ? <Icon name="check" className="h-3.5 w-3.5" /> : position + 1}
              {current ? <span className="absolute inset-0 animate-ping rounded-full bg-accent/30 motion-reduce:hidden" aria-hidden="true" /> : null}
            </span>
            <span className={`mt-1.5 hidden text-[11px] leading-tight sm:block ${current ? "font-semibold text-navy" : done ? "text-brand-dark" : "text-muted"}`}>
              {STEP_SHORT[step] ?? step}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

// ---------------------------------------------------------------------------------------------
// Countdown to a date ("in 2 d 04 h")
// ---------------------------------------------------------------------------------------------

export function timeUntil(target: string, now: number): { text: string; past: boolean } {
  const diff = new Date(target).getTime() - now;
  const past = diff < 0;
  const minutes = Math.floor(Math.abs(diff) / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  const text = days > 0 ? `${days} d ${String(hours).padStart(2, "0")} h` : hours > 0 ? `${hours} h ${String(mins).padStart(2, "0")} min` : `${mins} min`;
  return { text, past };
}

export function CountdownPill({ target, label, pastLabel }: { target: string; label: string; pastLabel: string }) {
  const now = useTicker(30_000);
  const { text, past } = timeUntil(target, now);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${past ? "bg-warn-soft text-warn" : "bg-brand-soft text-brand-dark"}`}>
      <Icon name="clock" className="h-3.5 w-3.5" />
      {past ? `${pastLabel} ${text} ago` : `${label} in ${text}`}
    </span>
  );
}

// ---------------------------------------------------------------------------------------------
// "Next up" spotlight
// ---------------------------------------------------------------------------------------------

export function Spotlight({
  eyebrow,
  title,
  booking,
  countdown,
  facts,
  actions,
  aside,
}: {
  eyebrow: string;
  title: string;
  booking: Booking;
  countdown?: ReactNode;
  facts: { label: string; value: string }[];
  actions?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden rounded-3xl border border-brand/15 bg-linear-to-br from-brand-soft via-card to-card p-5 shadow-soft sm:p-6">
      <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-brand/5" aria-hidden="true" />
      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">{eyebrow}</p>
          <h2 className="mt-1 font-display text-xl font-semibold text-navy sm:text-2xl">{title}</h2>
        </div>
        {countdown}
      </div>
      <div className="relative mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="space-y-4">
          <RouteLine booking={booking} />
          {aside}
        </div>
        <div className="space-y-5">
          <JourneySteps booking={booking} />
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {facts.map((fact) => (
              <div key={fact.label} className="rounded-xl bg-card/80 px-3 py-2.5 ring-1 ring-line">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">{fact.label}</dt>
                <dd className="mt-0.5 truncate text-sm font-semibold tabular-nums text-navy" title={fact.value}>{fact.value}</dd>
              </div>
            ))}
          </dl>
          {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
        </div>
      </div>
    </section>
  );
}

export function ActionLink({ href, children, primary = false }: { href: string; children: ReactNode; primary?: boolean }) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
        primary ? "bg-brand text-white shadow-soft hover:bg-brand-dark" : "border border-line bg-card text-navy hover:border-brand/40 hover:text-brand"
      }`}
    >
      {children}
    </Link>
  );
}

// ---------------------------------------------------------------------------------------------
// Quick actions
// ---------------------------------------------------------------------------------------------

export function QuickActions({ items }: { items: { href: string; label: string; hint: string; icon: IconName; badge?: number }[] }) {
  return (
    <nav aria-label="Quick actions" className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((item) => (
        <Link
          key={item.href + item.label}
          href={item.href}
          className="group relative flex items-center gap-3 rounded-2xl border border-line bg-card p-3.5 shadow-soft transition duration-200 hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:hover:translate-y-0"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand transition group-hover:bg-brand group-hover:text-white">
            <Icon name={item.icon} />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-navy">{item.label}</span>
            <span className="block truncate text-xs text-muted">{item.hint}</span>
          </span>
          {item.badge ? (
            <span className="absolute right-2.5 top-2.5 min-w-5 rounded-full bg-brand px-1.5 text-center text-[11px] font-bold leading-5 text-white">{item.badge}</span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}

// ---------------------------------------------------------------------------------------------
// Agenda: the next days, grouped by day
// ---------------------------------------------------------------------------------------------

export type AgendaEvent = { id: string; date: string; kind: "pickup" | "delivery" | "deadline"; title: string; detail: string; href: string };

const KIND: Record<AgendaEvent["kind"], { icon: IconName; label: string; tone: string }> = {
  pickup: { icon: "flag", label: "Pickup", tone: "bg-brand-soft text-brand" },
  delivery: { icon: "pin", label: "Delivery", tone: "bg-accent-soft text-accent" },
  deadline: { icon: "clock", label: "Due", tone: "bg-warn-soft text-warn" },
};

export function Agenda({ events, days = 7, title = "Your next 7 days", subtitle, emptyText }: { events: AgendaEvent[]; days?: number; title?: string; subtitle?: string; emptyText: string }) {
  const now = useTicker(60_000);
  const today = kigaliDay(now)!;
  const last = new Date(new Date(`${today}T00:00:00Z`).getTime() + (days - 1) * 86_400_000).toISOString().slice(0, 10);
  const tomorrow = new Date(new Date(`${today}T00:00:00Z`).getTime() + 86_400_000).toISOString().slice(0, 10);
  const inWindow = events
    .map((event) => ({ ...event, day: kigaliDay(event.date) ?? "" }))
    .filter((event) => event.day >= today && event.day <= last)
    .sort((a, b) => a.day.localeCompare(b.day));
  const groups = [...new Set(inWindow.map((event) => event.day))];
  return (
    <Panel title={title} subtitle={subtitle ?? `${formatShortDay(today)} – ${formatShortDay(last)} · Kigali time`}>
      {groups.length === 0 ? (
        <EmptyNote title="A clear week" text={emptyText} />
      ) : (
        <ol className="space-y-4">
          {groups.map((day) => (
            <li key={day}>
              <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
                <span className={day === today ? "rounded-full bg-brand px-2 py-0.5 text-white" : ""}>
                  {day === today ? "Today" : day === tomorrow ? "Tomorrow" : formatShortDay(day)}
                </span>
                {day === today || day === tomorrow ? <span className="font-normal normal-case tracking-normal">{formatShortDay(day)}</span> : null}
              </p>
              <ul className="space-y-2">
                {inWindow.filter((event) => event.day === day).map((event) => (
                  <li key={event.id}>
                    <Link href={event.href} className="flex items-center gap-3 rounded-xl border border-line bg-background/40 px-3 py-2.5 transition hover:border-brand/30 hover:bg-card">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${KIND[event.kind].tone}`}>
                        <Icon name={KIND[event.kind].icon} className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-navy">
                          <span className="text-muted">{KIND[event.kind].label} · </span>
                          {event.title}
                        </span>
                        <span className="block truncate text-xs text-muted">{event.detail}</span>
                      </span>
                      <span aria-hidden="true" className="text-muted">→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

/** Pickup and delivery events for a list of bookings. */
export function bookingEvents(bookings: Booking[], href: (booking: Booking) => string, label: (booking: Booking) => string): AgendaEvent[] {
  return bookings.flatMap((booking) => [
    { id: `${booking.id}-p`, date: booking.pickupDate, kind: "pickup" as const, title: `${booking.pickupCity || booking.pickupLocation} → ${booking.destinationCity || booking.destination}`, detail: label(booking), href: href(booking) },
    { id: `${booking.id}-d`, date: booking.expectedDeliveryDate, kind: "delivery" as const, title: booking.destinationCity || booking.destination, detail: label(booking), href: href(booking) },
  ]);
}

// ---------------------------------------------------------------------------------------------
// Setup checklist with progress
// ---------------------------------------------------------------------------------------------

export function Checklist({ storageKey, title, items }: { storageKey: string; title: string; items: { label: string; hint: string; done: boolean; href: string }[] }) {
  const [hidden, setHidden] = useState(() => {
    try {
      return typeof window !== "undefined" && window.localStorage.getItem(storageKey) === "hidden";
    } catch {
      return false;
    }
  });
  const done = items.filter((item) => item.done).length;
  const complete = done === items.length;
  if (hidden) return null;
  const hide = () => {
    setHidden(true);
    try {
      window.localStorage.setItem(storageKey, "hidden");
    } catch {
      /* Storage unavailable: hide for this visit only. */
    }
  };
  return (
    <Panel
      title={complete ? "You are all set" : title}
      subtitle={complete ? "Every step is done. Nice work." : `${done} of ${items.length} done`}
      action={
        <button type="button" onClick={hide} className="text-sm font-semibold text-muted transition hover:text-navy">
          {complete ? "Hide" : "Hide for now"}
        </button>
      }
    >
      <div className="mb-4 h-2 overflow-hidden rounded-full bg-background" role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done} aria-label={`${done} of ${items.length} steps done`}>
        <div className="h-full rounded-full bg-linear-to-r from-brand to-accent transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${(done / items.length) * 100}%` }} />
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.label}>
            <Link
              href={item.href}
              className={`flex items-start gap-3 rounded-xl border px-3 py-2.5 transition ${item.done ? "border-transparent bg-background/50" : "border-line bg-card hover:border-brand/30 hover:shadow-soft"}`}
            >
              <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${item.done ? "bg-good text-white" : "border-2 border-line text-transparent"}`}>
                <Icon name="check" className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0">
                <span className={`block text-sm font-semibold ${item.done ? "text-muted line-through decoration-muted/40" : "text-navy"}`}>{item.label}</span>
                <span className="block text-xs text-muted">{item.done ? "Done" : item.hint}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

// ---------------------------------------------------------------------------------------------
// Ratings and reviews
// ---------------------------------------------------------------------------------------------

export function Stars({ rating, size = "h-4 w-4" }: { rating: number; size?: string }) {
  const rounded = Math.round(rating * 2) / 2;
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${rating.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <span key={star} className="relative inline-block">
          <svg className={`${size} text-line`} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9z" /></svg>
          {rounded >= star - 0.5 ? (
            <span className="absolute inset-0 overflow-hidden" style={{ width: rounded >= star ? "100%" : "50%" }}>
              <svg className={`${size} text-warn`} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9z" /></svg>
            </span>
          ) : null}
        </span>
      ))}
    </span>
  );
}

export function ReviewList({ reviews, empty }: { reviews: Review[]; empty: string }) {
  if (!reviews.length) return <EmptyNote title="No reviews yet" text={empty} />;
  return (
    <ul className="space-y-3">
      {reviews.map((review) => (
        <li key={review.id} className="rounded-xl border border-line bg-background/40 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-semibold text-navy">{review.authorName}</p>
            <Stars rating={review.rating} size="h-3.5 w-3.5" />
          </div>
          {review.comment ? <p className="mt-1 line-clamp-2 text-sm text-muted">“{review.comment}”</p> : null}
          <p className="mt-1 text-[11px] text-muted">{formatShortDay(review.createdAt)}</p>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------------------------
// Contact card and help
// ---------------------------------------------------------------------------------------------

export function ContactCard({ role, name, detail, phone, email }: { role: string; name: string; detail?: string; phone?: string | null; email?: string | null }) {
  const initials = name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl bg-card/80 p-3 ring-1 ring-line">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white" aria-hidden="true">{initials || "?"}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{role}</p>
        <p className="truncate font-semibold text-navy">{name}</p>
        {detail ? <p className="truncate text-xs text-muted">{detail}</p> : null}
      </div>
      <div className="flex gap-2">
        {phone ? (
          <a href={`tel:${phone.replace(/\s+/g, "")}`} aria-label={`Call ${name}`} className="flex h-9 w-9 items-center justify-center rounded-lg bg-good-soft text-good transition hover:bg-good hover:text-white">
            <Icon name="phone" className="h-4 w-4" />
          </a>
        ) : null}
        {email ? (
          <a href={`mailto:${email}`} aria-label={`Email ${name}`} className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand transition hover:bg-brand hover:text-white">
            <Icon name="mail" className="h-4 w-4" />
          </a>
        ) : null}
      </div>
    </div>
  );
}

export function HelpCard({ href, tips }: { href: string; tips: string[] }) {
  return (
    <section className="rounded-2xl border border-line bg-linear-to-br from-navy to-navy-soft p-5 text-white shadow-soft sm:p-6">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20"><Icon name="help" /></span>
        <div>
          <h2 className="font-display text-lg font-semibold">Good to know</h2>
          <p className="text-sm text-white/70">Quick tips for smooth trips</p>
        </div>
      </div>
      <ul className="mt-4 space-y-2.5">
        {tips.map((tip) => (
          <li key={tip} className="flex gap-2.5 text-sm leading-6 text-white/85">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
            {tip}
          </li>
        ))}
      </ul>
      <Link href={href} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-navy transition hover:bg-brand-soft">
        <Icon name="help" className="h-4 w-4" /> Contact support
      </Link>
    </section>
  );
}

/** Footnote stating the units every figure on the page uses. */
export function UnitsNote() {
  return (
    <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pt-2 text-center text-xs text-muted">
      <span>Times: Kigali (UTC+02:00), 24-hour</span>
      <span aria-hidden="true">·</span>
      <span>Money: Rwandan franc (RWF)</span>
      <span aria-hidden="true">·</span>
      <span>Distance: km · Weight: tonnes (t)</span>
    </p>
  );
}

// ---------------------------------------------------------------------------------------------
// Lapsed bookings: dates passed, trip never started
// ---------------------------------------------------------------------------------------------

const LAPSED_STATE: Record<string, string> = {
  REQUESTED: "Request never answered",
  DEPOSIT_DUE: "Deposit never paid",
  DOCUMENTS_DUE: "Documents never uploaded",
  DOCUMENTS_IN_REVIEW: "Documents never approved",
  READY_TO_START: "Trip never started",
};

export function LapsedTrips({ bookings, href, who }: { bookings: Booking[]; href: (booking: Booking) => string; who: string }) {
  if (!bookings.length) return null;
  return (
    <Panel
      title="Trips that never started"
      subtitle={`The dates of ${bookings.length === 1 ? "this booking" : "these bookings"} have passed without the trip starting. Open ${bookings.length === 1 ? "it" : "each one"} to cancel or agree new dates with ${who}.`}
    >
      <ul className="divide-y divide-line">
        {bookings.map((booking) => (
          <li key={booking.id}>
            <Link href={href(booking)} className="flex flex-wrap items-center justify-between gap-3 rounded-lg px-2 py-3 transition hover:bg-background">
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-navy">
                  {booking.pickupCity || booking.pickupLocation} → {booking.destinationCity || booking.destination}
                </span>
                <span className="block text-xs text-muted">
                  {booking.cargoType} · {formatShortDay(booking.pickupDate)} – {formatShortDay(booking.expectedDeliveryDate)}
                </span>
              </span>
              <span className="flex items-center gap-3">
                <span className="rounded-full bg-background px-2.5 py-1 text-xs font-semibold text-muted ring-1 ring-line">
                  {LAPSED_STATE[bookingStage(booking)] ?? "Expired"}
                </span>
                <span className="text-sm font-semibold text-brand">Review <span aria-hidden="true">→</span></span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
