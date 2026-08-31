/**
 * Nabd — Clinical case board: open cases, priorities, assignment, resolution.
 */
import {
  Body, Controller, Get, NotFoundException, Param, Patch, Post,
  UseGuards, UseInterceptors,
} from "@nestjs/common";
import { IsIn, IsOptional as Opt, IsString, MaxLength, MinLength } from "class-validator";
import { Role, Severity } from "@prisma/client";
import {
  AuditInterceptor, AuditService, CurrentUser, JwtPayload, PrismaService,
  Roles, RolesGuard,
} from "../common";
import { JwtAuthGuard } from "../auth/auth";

/* ================= DTOs ================= */

export class CreateCaseDto {
  @IsString() patientId!: string;
  @IsString() @MinLength(3) @MaxLength(120) title!: string;
  @IsString() @MinLength(10) @MaxLength(900) summary!: string;
  @IsIn(["routine", "urgent", "critical"]) priority!: "routine" | "urgent" | "critical";
  @Opt() @IsString() doctorId?: string;
}

export class CaseStatusDto {
  @IsIn(["open", "in-progress", "resolved"]) status!: "open" | "in-progress" | "resolved";
}

export class AssignDto {
  @IsString() doctorId!: string;
}

/* ================= service ================= */

const RANK: Record<string, number> = { critical: 0, urgent: 1, routine: 2 };

export class CasesService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  async list(user: JwtPayload) {
    let where: { patientId?: string } = {};
    if (user.role === Role.PATIENT) {
      const me = await this.prisma.patient.findUnique({ where: { userId: user.sub }, select: { id: true } });
      if (!me) return [];
      where = { patientId: me.id };
    }
    const cases = await this.prisma.medicalCase.findMany({ where, orderBy: { updatedAt: "desc" } });
    return cases.sort((a, b) => (RANK[a.priority] ?? 9) - (RANK[b.priority] ?? 9));
  }

  async create(dto: CreateCaseDto, actor: JwtPayload) {
    const p = await this.prisma.patient.findUnique({ where: { id: dto.patientId }, select: { id: true, name: true, userId: true } });
    if (!p) throw new NotFoundException("المريض غير موجود");
    const c = await this.prisma.medicalCase.create({
      data: {
        patientId: dto.patientId, title: dto.title, summary: dto.summary,
        priority: dto.priority, doctorId: dto.doctorId, createdBy: actor.sub,
      },
    });
    await this.audit.write({
      userId: actor.sub, actorName: actor.name, action: "فتح حالة سريرية",
      details: `${p.name} — ${c.title}`, severity: dto.priority === "critical" ? Severity.CRITICAL : Severity.INFO,
    });
    if (c.doctorId && c.doctorId !== actor.sub) {
      await this.prisma.notification.create({
        data: { userId: c.doctorId, kind: "system", text: `كُلّفت بحالة جديدة: ${p.name} — ${c.title}` },
      });
    }
    return c;
  }

  async setStatus(id: string, dto: CaseStatusDto, actor: JwtPayload) {
    const c = await this.prisma.medicalCase.findUnique({ where: { id } });
    if (!c) throw new NotFoundException("الحالة غير موجودة");
    const updated = await this.prisma.medicalCase.update({
      where: { id },
      data: { status: dto.status, resolvedAt: dto.status === "resolved" ? new Date() : null },
    });
    const label = dto.status === "resolved" ? "إغلاق حالة" : dto.status === "in-progress" ? "بدء متابعة حالة" : "إعادة فتح حالة";
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: label, details: c.title, severity: Severity.INFO });
    const p = await this.prisma.patient.findUnique({ where: { id: c.patientId }, select: { userId: true } });
    if (p?.userId) {
      await this.prisma.notification.create({
        data: {
          userId: p.userId, kind: "system",
          text: dto.status === "resolved" ? `أُغلقت حالتك: ${c.title}` : `تُتابع حالتك: ${c.title}`,
        },
      });
    }
    return { ok: true };
  }

  async assign(id: string, dto: AssignDto, actor: JwtPayload) {
    const c = await this.prisma.medicalCase.findUnique({ where: { id } });
    if (!c) throw new NotFoundException("الحالة غير موجودة");
    const doc = await this.prisma.user.findUnique({ where: { id: dto.doctorId }, select: { id: true, name: true } });
    if (!doc) throw new NotFoundException("الطبيب غير موجود");
    await this.prisma.medicalCase.update({ where: { id }, data: { doctorId: dto.doctorId } });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: "تكليف طبيب بحالة", details: `${doc.name} — ${c.title}`, severity: Severity.INFO });
    await this.prisma.notification.create({ data: { userId: doc.id, kind: "system", text: `كُلّفت بحالة: ${c.title}` } });
    return { ok: true };
  }
}

/* ================= controller ================= */

@Controller("cases")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class CasesController {
  constructor(private service: CasesService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.service.list(user);
  }

  @Post()
  @Roles(Role.DOCTOR, Role.ADMIN)
  create(@Body() dto: CreateCaseDto, @CurrentUser() user: JwtPayload) {
    return this.service.create(dto, user);
  }

  @Patch(":id/status")
  @Roles(Role.DOCTOR, Role.ADMIN)
  status(@Param("id") id: string, @Body() dto: CaseStatusDto, @CurrentUser() user: JwtPayload) {
    return this.service.setStatus(id, dto, user);
  }

  @Patch(":id/assign")
  @Roles(Role.DOCTOR, Role.ADMIN)
  assign(@Param("id") id: string, @Body() dto: AssignDto, @CurrentUser() user: JwtPayload) {
    return this.service.assign(id, dto, user);
  }
}
