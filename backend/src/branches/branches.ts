/**
 * Nabd — Multi-branch operations: locations, activation, per-branch stats.
 */
import {
  Body, ConflictException, Controller, Get, NotFoundException, Param, Patch, Post,
  UseGuards, UseInterceptors,
} from "@nestjs/common";
import { IsBoolean, IsString, Matches, MaxLength, MinLength } from "class-validator";
import { Role, Severity } from "@prisma/client";
import {
  AuditInterceptor, AuditService, CurrentUser, JwtPayload, PrismaService,
  Roles, RolesGuard,
} from "../common";
import { JwtAuthGuard } from "../auth/auth";

/* ================= DTOs ================= */

export class CreateBranchDto {
  @IsString() @MinLength(3) @MaxLength(80) name!: string;
  @IsString() @MinLength(2) city!: string;
  @IsString() @MinLength(3) manager!: string;
  @IsString() @Matches(/^0\d{8,9}$/) phone!: string;
  @IsString() @Matches(/^#[0-9a-fA-F]{6}$/) color!: string;
}

export class ToggleBranchDto {
  @IsBoolean() active!: boolean;
}

/* ================= service ================= */

export class BranchesService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  list() {
    return this.prisma.branch.findMany({ orderBy: { createdAt: "asc" } });
  }

  async create(dto: CreateBranchDto, actor: JwtPayload) {
    const exists = await this.prisma.branch.findUnique({ where: { name: dto.name } });
    if (exists) throw new ConflictException("يوجد فرع بهذا الاسم بالفعل");
    const b = await this.prisma.branch.create({ data: dto });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: "افتتاح فرع جديد", details: b.name, severity: Severity.INFO });
    return b;
  }

  async toggle(id: string, dto: ToggleBranchDto, actor: JwtPayload) {
    const b = await this.prisma.branch.findUnique({ where: { id } });
    if (!b) throw new NotFoundException("الفرع غير موجود");
    const updated = await this.prisma.branch.update({ where: { id }, data: { active: dto.active } });
    await this.audit.write({
      userId: actor.sub, actorName: actor.name,
      action: dto.active ? "تفعيل فرع" : "إيقاف فرع",
      details: b.name, severity: Severity.WARNING,
    });
    return { id: updated.id, active: updated.active };
  }

  async stats() {
    const branches = await this.prisma.branch.findMany();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const [patients, doctors, appts] = await Promise.all([
      this.prisma.patient.groupBy({ by: ["branchId"], _count: { _all: true } }),
      this.prisma.user.findMany({ where: { role: Role.DOCTOR }, select: { id: true, branchIds: true } }),
      this.prisma.appointment.groupBy({
        by: ["branchId"],
        where: { date: { gte: today, lt: tomorrow }, status: { not: "CANCELLED" } },
        _count: { _all: true },
      }),
    ]);

    const pMap = new Map(patients.map((p) => [p.branchId, p._count._all]));
    const aMap = new Map(appts.map((a) => [a.branchId, a._count._all]));

    return branches.map((b) => ({
      branchId: b.id,
      patients: pMap.get(b.id) ?? 0,
      doctors: doctors.filter((d) => (d.branchIds ?? []).includes(b.id)).length,
      todayAppts: aMap.get(b.id) ?? 0,
    }));
  }
}

/* ================= controller ================= */

@Controller("branches")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class BranchesController {
  constructor(private service: BranchesService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Get("stats")
  @Roles(Role.ADMIN)
  stats() {
    return this.service.stats();
  }

  @Post()
  @Roles(Role.ADMIN)
  create(@Body() dto: CreateBranchDto, @CurrentUser() user: JwtPayload) {
    return this.service.create(dto, user);
  }

  @Patch(":id/active")
  @Roles(Role.ADMIN)
  toggle(@Param("id") id: string, @Body() dto: ToggleBranchDto, @CurrentUser() user: JwtPayload) {
    return this.service.toggle(id, dto, user);
  }
}
