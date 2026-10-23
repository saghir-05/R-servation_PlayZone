import type { Prisma, PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";

type DbLike = PrismaClient | Prisma.TransactionClient;

export type AuditInput = {
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
  ip?: string | null;
  userAgent?: string | null;
};

/**
 * Audit entries are written inside the same transaction as the mutation they
 * describe, so a failed operation never produces a misleading log.
 */
export async function writeAudit(tx: DbLike, input: AuditInput): Promise<void>;
export async function writeAudit(input: AuditInput): Promise<void>;
export async function writeAudit(
  txOrInput: DbLike | AuditInput,
  maybeInput?: AuditInput,
): Promise<void> {
  const tx = (maybeInput ? txOrInput : db) as DbLike;
  const input = (maybeInput ?? txOrInput) as AuditInput;

  await tx.auditLog.create({
    data: {
      actorId: input.actorId ?? null,
      actorEmail: input.actorEmail ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
    },
  });
}

export function auditMetadata(
  details: Record<string, unknown>,
): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(details)) as Prisma.InputJsonValue;
}
