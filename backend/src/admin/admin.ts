/**
 * Nabd — Administration: staff accounts, security settings, tamper-evident
 * audit trail (chain verification), notifications, staff directory, DB stats,
 * and full export.
 */
import {
  Body, BadRequestException, Controller, Get,
  Param, Patch, Post, Query, UseGuards, UseInterceptors,
} from "@nestjs/common";
import { IsBoolean, IsInt, Max, Min } from "class-validator";
import * as argon2 from "argon2";
import { randomBytes } from "crypto";
import { Role, Severity } from "@prisma/client";
import {
  AuditInterceptor, AuditService, CurrentUser, JwtPayload, PrismaService,
  Roles, RolesGuard,
} from "../common";
import { JwtAuthGuard } from "../auth/auth";

/* ================= DTOs ================= */

export class ToggleActiveDto {
  @IsBoolean() active!: boolean;
}

export class SettingsDto {
  @IsInt() @Min(5) @Max(240) sessionTimeoutMin!: number;
  @IsBoolean() require2FA!: boolean;
  @IsBoolean() strongPassword!: boolean;
  @IsBoolean() autoLock!: boolean;
}

/* ================= staff directory (any authenticated user) ================= */

@Controller("staff")
@UseGuards(JwtAuthGuard)
export class StaffController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async list() {
    const users = await this.prisma.user.findMany({
      select: { id: true, name: true, role: true, specialty: true, color: true, active: true },
    });
    return users.map((u) => ({ ...u, role: u.role.toLowerCase() }));
  }
}

/* ================= staff accounts (admin) ================= */

@Controller("admin/users")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
@Roles(Role.ADMIN)
export class UsersController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  @Get()
  async list() {
    const users = await this.prisma.user.findMany({
      include: { patient: { select: { id: true } } },
      orderBy: { createdAt: "asc" },
    });
    return users.map(({ passwordHash, twoFASecret, patient, ...u }) => ({ ...u, patientId: patient?.id }));
  }

  @Patch(":id/active")
  async toggle(@Param("id") id: string, @Body() dto: ToggleActiveDto, @CurrentUser() actor: JwtPayload) {
    if (id === actor.sub) throw new BadRequestException("لا يمكنك إيقاف حسابك الحالي");
    const user = await this.prisma.user.update({ where: { id }, data: { active: dto.active } });
    await this.audit.write({
      userId: actor.sub, actorName: actor.name,
      action: dto.active ? "تفعيل حساب" : "إيقاف حساب",
      details: user.name, severity: Severity.WARNING,
    });
    return { id: user.id, active: user.active };
  }

  /** One-time temp password, argon2id-hashed immediately, audited as critical event */
  @Post(":id/reset-password")
  async reset(@Param("id") id: string, @CurrentUser() actor: JwtPayload) {
    const temp = randomBytes(9).toString("base64url");
    await this.prisma.user.update({
      where: { id },
      data: { passwordHash: await argon2.hash(temp, { type: argon2.argon2id }), failedLogins: 0, lockedUntil: null },
    });
    await this.prisma.refreshToken.updateMany({ where: { userId: id }, data: { revokedAt: new Date() } });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: "إعادة تعيين كلمة مرور", severity: Severity.CRITICAL });
    return { tempPassword: temp }; // displayed once in the admin UI, then discarded
  }
}

/* ================= security settings ================= */

@Controller("admin/settings")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
@Roles(Role.ADMIN)
export class SettingsController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  @Get()
  async get() {
    const row = await this.prisma.setting.findUnique({ where: { key: "security" } });
    return (row?.value as object) ?? { sessionTimeoutMin: 30, require2FA: false, strongPassword: true, autoLock: true };
  }

  @Patch()
  async save(@Body() dto: SettingsDto, @CurrentUser() actor: JwtPayload) {
    await this.prisma.setting.upsert({
      where: { key: "security" },
      update: { value: dto as any },
      create: { key: "security", value: dto as any },
    });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: "تعديل سياسات الأمان", severity: Severity.WARNING });
    return dto;
  }
}

/* ================= DB stats ================= */

@Controller("admin/stats")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class StatsController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async stats() {
    const [patients, appointments, records, prescriptions, messages, auditLogs] = await Promise.all([
      this.prisma.patient.count(), this.prisma.appointment.count(), this.prisma.medicalRecord.count(),
      this.prisma.prescription.count(), this.prisma.message.count(), this.prisma.auditLog.count(),
    ]);
    return [
      { table: "المرضى", count: patients },
      { table: "المواعيد", count: appointments },
      { table: "السجلات الطبية", count: records },
      { table: "الوصفات", count: prescriptions },
      { table: "الرسائل", count: messages },
      { table: "سجل التدقيق", count: auditLogs },
    ];
  }
}

/* ================= audit trail ================= */

@Controller("audit")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.DOCTOR)
export class AuditController {
  constructor(private prisma: PrismaService, private auditSvc: AuditService) {}

  @Get()
  async list(
    @Query("severity") severity?: string,
    @Query("q") q?: string,
    @Query("limit") limit?: string,
  ) {
    const where: any = {};
    if (severity && Object.values(Severity).includes(severity as Severity)) where.severity = severity;
    if (q) where.OR = [{ action: { contains: q } }, { details: { contains: q } }, { actorName: { contains: q } }];
    return this.prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: Math.min(Number(limit) || 60, 200) });
  }

  /** Hash-chain integrity check — any tampering breaks the chain */
  @Get("verify")
  verify() {
    return this.auditSvc.verify();
  }
}

/* ================= notifications (all roles) ================= */

@Controller("notifications")
@UseGuards(JwtAuthGuard, RolesGuard)
export class NotificationsController {
  constructor(private prisma: PrismaService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.prisma.notification.findMany({ where: { userId: user.sub }, orderBy: { createdAt: "desc" }, take: 30 });
  }

  @Patch("read")
  async markRead(@CurrentUser() user: JwtPayload) {
    await this.prisma.notification.updateMany({ where: { userId: user.sub, read: false }, data: { read: true } });
    return { ok: true };
  }
}

/* ================= export / backup ================= */

@Controller("admin/export")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class ExportController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  @Get()
  async export(@CurrentUser() actor: JwtPayload) {
    const [users, patients, appointments, records, prescriptions, conversations, messages, auditLogs, settings] =
      await Promise.all([
        this.prisma.user.findMany(), this.prisma.patient.findMany(), this.prisma.appointment.findMany(),
        this.prisma.medicalRecord.findMany(), this.prisma.prescription.findMany({ include: { items: true } }),
        this.prisma.conversation.findMany(), this.prisma.message.findMany(),
        this.prisma.auditLog.findMany(), this.prisma.setting.findMany(),
      ]);
    const payload = {
      exportedAt: new Date().toISOString(), exportedBy: actor.name,
      users: users.map(({ passwordHash, twoFASecret, ...u }) => u),
      patients, appointments, records, prescriptions, conversations, messages, auditLogs, settings,
    };
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: "تصدير بيانات", details: "نسخة احتياطية كاملة", severity: Severity.WARNING });
    return payload;
  }
}
