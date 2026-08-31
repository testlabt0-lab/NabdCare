/**
 * Nabd — Health states: the patient's live clinical trajectory.
 * Each entry is an assessment by a clinician; critical/deteriorating
 * entries fan out alerts to the care team.
 */
import {
  Body, Controller, ForbiddenException, Get, NotFoundException, Param, Post,
  Query, UseGuards, UseInterceptors,
} from "@nestjs/common";
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { Role, Severity } from "@prisma/client";
import {
  AuditInterceptor, AuditService, CurrentUser, JwtPayload, PrismaService,
  Roles, RolesGuard,
} from "../common";
import { JwtAuthGuard } from "../auth/auth";

/* ================= DTOs ================= */

export class AddHealthStateDto {
  @IsIn(["stable", "improving", "deteriorating", "critical"]) status!: "stable" | "improving" | "deteriorating" | "critical";
  @IsString() @MinLength(3) @MaxLength(120) label!: string;
  @IsOptional() @IsString() @MaxLength(400) note?: string;
}

/* ================= service ================= */

export class HealthStatesService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  async list(user: JwtPayload, patientId?: string) {
    let pid = patientId;
    if (user.role === Role.PATIENT) {
      const me = await this.prisma.patient.findUnique({ where: { userId: user.sub }, select: { id: true } });
      pid = me?.id;
      if (!pid) return [];
    }
    return this.prisma.healthState.findMany({
      where: pid ? { patientId: pid } : undefined,
      orderBy: { at: "desc" },
    });
  }

  async add(patientId: string, dto: AddHealthStateDto, actor: JwtPayload) {
    const p = await this.prisma.patient.findUnique({ where: { id: patientId } });
    if (!p) throw new NotFoundException("المريض غير موجود");
    if (actor.role === Role.PATIENT) throw new ForbiddenException("تحديث الحالة صلاحية سريرية");

    const hs = await this.prisma.healthState.create({
      data: { patientId, status: dto.status, label: dto.label, note: dto.note, byUserId: actor.sub },
    });

    await this.audit.write({
      userId: actor.sub, actorName: actor.name, action: "تحديث الحالة الصحية",
      details: `${p.name} — ${dto.label}`,
      severity: dto.status === "critical" ? Severity.CRITICAL : dto.status === "deteriorating" ? Severity.WARNING : Severity.INFO,
    });

    if (dto.status === "critical" || dto.status === "deteriorating") {
      const doctors = await this.prisma.user.findMany({
        where: { role: Role.DOCTOR, active: true, id: { not: actor.sub } },
        select: { id: true },
      });
      if (doctors.length) {
        await this.prisma.notification.createMany({
          data: doctors.map((d) => ({
            userId: d.id, kind: "system",
            text: `${dto.status === "critical" ? "حالة حرجة" : "تدهور حالة"}: ${p.name} — ${dto.label}`,
          })),
        });
      }
    }
    if (p.userId) {
      await this.prisma.notification.create({
        data: { userId: p.userId, kind: "system", text: `حُدّثت حالتك الصحية: ${dto.label}` },
      });
    }
    return hs;
  }
}

/* ================= controller ================= */

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class HealthStatesController {
  constructor(private service: HealthStatesService) {}

  @Get("health-states")
  list(@CurrentUser() user: JwtPayload, @Query("patientId") patientId?: string) {
    return this.service.list(user, patientId);
  }

  @Post("patients/:id/health")
  @Roles(Role.DOCTOR, Role.ADMIN)
  add(@Param("id") id: string, @Body() dto: AddHealthStateDto, @CurrentUser() user: JwtPayload) {
    return this.service.add(id, dto, user);
  }
}
