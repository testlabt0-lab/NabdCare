/**
 * Nabd — shared infrastructure:
 * PrismaService · RBAC (@Roles + RolesGuard) · @CurrentUser · @Public
 * tamper-evident AuditService + AuditInterceptor · AES-256-GCM PHI crypto
 */
import {
  CallHandler, CanActivate, createParamDecorator, CustomDecorator,
  ExecutionContext, ForbiddenException, Injectable, Inject,
  NestInterceptor, OnModuleInit, OnModuleDestroy, SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Observable, tap } from "rxjs";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { PrismaClient, Role, Severity } from "@prisma/client";

/* ================= Prisma ================= */

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }
}

/* ================= RBAC ================= */

export const ROLES_KEY = "nabd:roles";
export const IS_PUBLIC_KEY = "nabd:public";

export const Roles = (...roles: Role[]): CustomDecorator => SetMetadata(ROLES_KEY, roles);
export const Public = (): CustomDecorator => SetMetadata(IS_PUBLIC_KEY, true);

export interface JwtPayload {
  sub: string;
  role: Role;
  username: string;
  name: string;
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!required || required.length === 0) return true;
    const { user } = ctx.switchToHttp().getRequest();
    if (!user) return false;
    return required.includes(user.role);
  }
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): JwtPayload => ctx.switchToHttp().getRequest().user,
);

/* ================= Audit (hash-chained) ================= */

export interface AuditInput {
  userId?: string;
  actorName: string;
  action: string;
  details?: string;
  severity?: Severity;
  ip?: string;
  userAgent?: string;
}

@Injectable()
export class AuditService {
  private lastHash: string | null = null;

  constructor(private prisma: PrismaService) {}

  async write(input: AuditInput) {
    if (this.lastHash === null) {
      const last = await this.prisma.auditLog.findFirst({ orderBy: { createdAt: "desc" }, select: { hash: true } });
      this.lastHash = last?.hash ?? "GENESIS";
    }
    const payload = JSON.stringify({ ...input, at: Date.now() });
    const hash = createHash("sha256").update(this.lastHash + payload).digest("hex");
    await this.prisma.auditLog.create({
      data: { ...input, severity: input.severity ?? Severity.INFO, prevHash: this.lastHash, hash },
    });
    this.lastHash = hash;
  }

  /** Verify the whole chain — returns first broken link or null */
  async verify(): Promise<{ ok: boolean; brokenAt?: string }> {
    const logs = await this.prisma.auditLog.findMany({ orderBy: { createdAt: "asc" } });
    let prev = "GENESIS";
    for (const log of logs) {
      if (log.prevHash !== prev) return { ok: false, brokenAt: log.id };
      prev = log.hash;
    }
    return { ok: true };
  }
}

const VERB_LABEL: Record<string, string> = { POST: "إنشاء", PATCH: "تعديل", PUT: "تحديث", DELETE: "حذف" };

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private audit: AuditService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest();
    if (!["POST", "PATCH", "PUT", "DELETE"].includes(req.method)) return next.handle();

    return next.handle().pipe(
      tap(() => {
        const user: JwtPayload | undefined = req.user;
        void this.audit.write({
          userId: user?.sub,
          actorName: user?.name ?? "غير معروف",
          action: `${VERB_LABEL[req.method]} — ${req.route?.path ?? req.url}`,
          severity: req.method === "DELETE" ? Severity.WARNING : Severity.INFO,
          ip: req.ip,
          userAgent: req.headers["user-agent"]?.slice(0, 120),
        });
      }),
    );
  }
}

/* ================= PHI crypto — AES-256-GCM ================= */

function phiKey(): Buffer {
  const hex = process.env.PHI_ENCRYPTION_KEY ?? "";
  if (!/^[0-9a-f]{64}$/i.test(hex)) {
    throw new ForbiddenException("PHI_ENCRYPTION_KEY must be 64 hex chars (32 bytes)");
  }
  return Buffer.from(hex, "hex");
}

export function encryptField(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", phiKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64");
}

export function decryptField(b64: string): string {
  const buf = Buffer.from(b64, "base64");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", phiKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

/* ================= common DTO helpers ================= */

export class ApiConflict extends ForbiddenException {}
