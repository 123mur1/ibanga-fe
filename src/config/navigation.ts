/**
 * Sidebar navigation for each authenticated experience. Every `href` must resolve to a real page
 * (checked by `npm run check:routes`). Admin items carry a `permission` so the menu can be
 * filtered per administrator role. Remember: hiding a link is presentation only, the backend must
 * enforce access.
 */
import type { Role } from "@/lib/types";
import type { Permission } from "@/types/ops";

export type NavIconName =
  | "grid"
  | "users"
  | "truck"
  | "calendar"
  | "alert"
  | "card"
  | "wallet"
  | "pin"
  | "search"
  | "inbox"
  | "history"
  | "refund"
  | "file"
  | "bell"
  | "lifebuoy"
  | "chart"
  | "shield"
  | "user"
  | "settings"
  | "clipboard"
  | "package"
  | "steering"
  | "receipt"
  | "scale"
  | "megaphone"
  | "scroll"
  | "key"
  | "umbrella"
  | "clock"
  | "ban"
  | "camera"
  | "sparkle"
  | "route";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIconName;
  /** Admin permission needed to see this item. */
  permission?: Permission;
  /** Admin item is visible when the user has any listed permission. */
  permissionAny?: Permission[];
  /** Opens a public page outside the dashboard. */
  external?: boolean;
  /** Shows a live unread count next to the label. */
  badge?: "unreadNotifications";
  /**
   * Related pages grouped under this one sidebar entry. The entry stays highlighted on any of
   * them and the dashboard shows these as tabs above the page.
   */
  tabs?: { href: string; label: string }[];
};

export type NavGroup = { label?: string; items: NavItem[] };

const importer = "/dashboard/importer";
const owner = "/dashboard/owner";
const admin = "/dashboard/admin";

export const NAVIGATION: Record<Role, NavGroup[]> = {
  IMPORTER: [
    {
      items: [
        { href: importer, label: "Overview", icon: "grid" },
        { href: `${importer}/trucks`, label: "Find trucks", icon: "search" },
        { href: `${importer}/bookings`, label: "My bookings", icon: "calendar" },
        { href: "/dashboard/tracking", label: "Live cargo", icon: "pin" },
        { href: `${importer}/payments`, label: "Payments", icon: "card" },
        { href: `${importer}/refunds`, label: "Refunds", icon: "refund" },
      ],
    },
  ],

  TRUCK_OWNER: [
    {
      items: [
        { href: owner, label: "Dashboard", icon: "grid" },
        {
          href: `${owner}/trucks`,
          label: "Trucks & drivers",
          icon: "truck",
          tabs: [
            { href: `${owner}/trucks`, label: "My trucks" },
            { href: `${owner}/drivers`, label: "Drivers" },
          ],
        },
        {
          href: `${owner}/bookings`,
          label: "Bookings & history",
          icon: "calendar",
          tabs: [
            { href: `${owner}/bookings`, label: "Bookings" },
            { href: `${owner}/history`, label: "History" },
          ],
        },
        { href: "/dashboard/tracking", label: "Live cargo", icon: "pin" },
        {
          href: `${owner}/payments`,
          label: "Payments & refunds",
          icon: "card",
          tabs: [
            { href: `${owner}/payments`, label: "Payments" },
            { href: `${owner}/refunds`, label: "Refunds" },
          ],
        },
      ],
    },
  ],

  DRIVER: [
    {
      items: [
        { href: "/dashboard/driver", label: "My trips", icon: "steering" },
        { href: "/dashboard/notifications", label: "Notifications", icon: "bell", badge: "unreadNotifications" },
        { href: "/dashboard/driver/profile", label: "My profile", icon: "user" },
      ],
    },
  ],

  ADMIN: [
    {
      items: [
        { href: admin, label: "Overview", icon: "grid" },
        { href: `${admin}/approvals`, label: "Approvals", icon: "shield", permissionAny: ["bookings", "drivers"] },
        { href: `${admin}/users`, label: "Users", icon: "users", permissionAny: ["users", "drivers"] },
        { href: `${admin}/trucks`, label: "Trucks", icon: "truck", permission: "trucks" },
        { href: `${admin}/bookings`, label: "Bookings", icon: "calendar", permission: "bookings" },
        { href: `${admin}/payments`, label: "Payments", icon: "card", permission: "payments" },
        { href: `${admin}/disputes`, label: "Disputes", icon: "scale", permission: "disputes" },
        { href: `${admin}/reports`, label: "Reports", icon: "chart", permission: "reports" },
      ],
    },
  ],
};

export function flattenNav(groups: NavGroup[]): NavItem[] {
  return groups.flatMap((group) => group.items);
}

export function profilePathFor(role: Role): string {
  return role === "TRUCK_OWNER" ? `${owner}/profile` : role === "ADMIN" ? `${admin}/profile` : role === "DRIVER" ? "/dashboard/driver/profile" : `${importer}/profile`;
}
