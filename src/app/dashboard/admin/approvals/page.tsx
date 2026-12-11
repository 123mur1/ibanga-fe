"use client";

import { RoleShell } from "@/components/common/role-shell";
import { PageHeader } from "@/components/ui";
import { ApprovalsView } from "@/features/admin-ops/approvals";

export default function AdminApprovalsPage() {
  return (
    <RoleShell role="ADMIN">
      <PageHeader
        eyebrow="Trust and safety"
        title="Approvals"
        subtitle="Booking documents and drivers waiting for your decision. Trips start only after the cargo and tax documents are approved, and only approved drivers can be assigned."
      />
      <ApprovalsView />
    </RoleShell>
  );
}
