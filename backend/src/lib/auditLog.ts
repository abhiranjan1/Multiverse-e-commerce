import { prisma } from "./prisma";

export interface AuditParams {
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  meta?: Record<string, unknown>;
}

/**
 * Records an admin/vendor action with business impact. Fire-and-forget by
 * convention at call sites (`.catch(() => {})`) — an audit-log write
 * failing should never block or roll back the action it's recording.
 */
export async function audit(params: AuditParams) {
  return prisma.auditLog.create({
    data: {
      actorId: params.actorId,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      metaJson: params.meta ? JSON.stringify(params.meta) : null,
    },
  });
}
