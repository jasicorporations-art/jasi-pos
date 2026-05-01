import { supabase } from "@/lib/supabase";

type AuditInput = {
  actorUserId: string;
  action: string;
  entityType: string;
  entityId?: string;
  companyId?: string | null;
  branchId?: string | null;
  metadata?: Record<string, unknown>;
};

export async function logAuditEvent(input: AuditInput): Promise<void> {
  const { error } = await supabase.from("audit_logs").insert({
    actor_user_id: input.actorUserId,
    action: input.action,
    entity_type: input.entityType,
    entity_id: input.entityId ?? null,
    company_id: input.companyId ?? null,
    branch_id: input.branchId ?? null,
    metadata: input.metadata ?? {}
  });

  if (error) {
    // Best effort: never break UX/POS flow due to audit log failures.
    console.warn("Audit log failed:", error.message);
  }
}
