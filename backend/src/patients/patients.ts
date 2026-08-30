/**
 * Nabd — Patients: scoped reads (RBAC), PHI-encrypted nationalId, audited writes.
 */
import {
  Body, Controller, Delete, ForbiddenException, Get, NotFoundException,
  Param, Patch, Post, UseGuards, UseInterceptors,
} from "@nestjs/common";
import {
  ArrayNotEmpty, IsArray, IsDateString, IsEnum, IsOptional, IsString,
  Matches, MaxLength, MinLength,
} from "class-validator";
import { PartialType } from "@nestjs/mapped-types";
import { Gender, Role, Severity } from "@prisma/client";
import {
  AuditInterceptor, AuditService, CurrentUser, JwtPayload, PrismaService,
  Roles, RolesGuard, decryptField, encryptField,
} from "../common";
import { JwtAuthGuard } from "../auth/auth";

/* ================= DTOs ================= */

export class CreatePatientDto {
  @IsString() @MinLength(3) @MaxLength(80) name!: string;
  @IsOptional() @IsString() @Matches(/^\d{10}$/, { message: "رقم الهوية يجب أن يكون ١٠ أرقام" }) nationalId?: string;
  @IsEnum(Gender) gender!: Gender;
  @IsDateString() birthDate!: string;
  @IsString() @Matches(/^05\d{8}$/, { message: "جوال بصيغة 05xxxxxxxx" }) phone!: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() bloodType?: string;
  @IsOptional() @IsString() insurance?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) chronic?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) allergies?: string[];
  @IsOptional() @IsString() @MaxLength(600) notes?: string;
  @IsOptional() @IsString() userId?: string;
}

export class UpdatePatientDto extends PartialType(CreatePatientDto) {}

/* ================= service ================= */

export class PatientsService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  private out(p: any) {
    let nationalId: string | undefined;
    try { if (p.encryptedNationalId) nationalId = decryptField(p.encryptedNationalId); } catch { nationalId = undefined; }
    const { encryptedNationalId, ...rest } = p;
    return { ...rest, nationalId };
  }

  async list(user: JwtPayload) {
    if (user.role === Role.PATIENT) {
      const mine = await this.prisma.patient.findUnique({ where: { userId: user.sub } });
      return mine ? [this.out(mine)] : [];
    }
    const all = await this.prisma.patient.findMany({ orderBy: { createdAt: "desc" } });
    return all.map((p) => this.out(p));
  }

  async findOne(id: string, user: JwtPayload) {
    const p = await this.prisma.patient.findUnique({ where: { id } });
    if (!p) throw new NotFoundException("المريض غير موجود");
    if (user.role === Role.PATIENT && p.userId !== user.sub) {
      await this.audit.write({ userId: user.sub, actorName: user.name, action: "محاولة اطلاع مرفوضة", details: `ملف المريض ${id}`, severity: Severity.WARNING });
      throw new ForbiddenException("لا تملك صلاحية الاطلاع على هذا الملف");
    }
    return this.out(p);
  }

  async create(dto: CreatePatientDto, actor: JwtPayload) {
    const { nationalId, birthDate, ...rest } = dto;
    const p = await this.prisma.patient.create({
      data: {
        ...rest,
        birthDate: new Date(birthDate),
        encryptedNationalId: nationalId ? encryptField(nationalId) : undefined,
      },
    });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: "تسجيل مريض جديد", details: p.name, severity: Severity.INFO });
    return this.out(p);
  }

  async update(id: string, dto: UpdatePatientDto, actor: JwtPayload) {
    const existing = await this.prisma.patient.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("المريض غير موجود");
    const { nationalId, birthDate, ...rest } = dto;
    const p = await this.prisma.patient.update({
      where: { id },
      data: {
        ...rest,
        birthDate: birthDate ? new Date(birthDate) : undefined,
        encryptedNationalId: nationalId ? encryptField(nationalId) : existing.encryptedNationalId,
      },
    });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: "تعديل ملف مريض", details: p.name, severity: Severity.INFO });
    return this.out(p);
  }

  async remove(id: string, actor: JwtPayload) {
    const p = await this.prisma.patient.findUnique({ where: { id } });
    if (!p) throw new NotFoundException("المريض غير موجود");
    await this.prisma.patient.delete({ where: { id } });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: "حذف سجل مريض", details: p.name, severity: Severity.WARNING });
    return { ok: true };
  }
}

/* ================= controller ================= */

@Controller("patients")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class PatientsController {
  constructor(private service: PatientsService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.service.list(user);
  }

  @Get(":id")
  one(@Param("id") id: string, @CurrentUser() user: JwtPayload) {
    return this.service.findOne(id, user);
  }

  @Post()
  @Roles(Role.ADMIN, Role.DOCTOR)
  create(@Body() dto: CreatePatientDto, @CurrentUser() user: JwtPayload) {
    return this.service.create(dto, user);
  }

  @Patch(":id")
  @Roles(Role.ADMIN, Role.DOCTOR)
  update(@Param("id") id: string, @Body() dto: UpdatePatientDto, @CurrentUser() user: JwtPayload) {
    return this.service.update(id, dto, user);
  }

  @Delete(":id")
  @Roles(Role.ADMIN)
  remove(@Param("id") id: string, @CurrentUser() user: JwtPayload) {
    return this.service.remove(id, user);
  }
}
