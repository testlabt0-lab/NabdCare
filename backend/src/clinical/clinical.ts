/**
 * Nabd — Clinical: medical records + prescriptions.
 * Access: patients read only their own; doctors write for any patient.
 */
import {
  Body, Controller, ForbiddenException, Get, NotFoundException, Param,
  Patch, Post, Query, UseGuards, UseInterceptors,
} from "@nestjs/common";
import {
  ArrayMinSize, IsArray, IsDateString, IsInt, IsNumber, IsOptional,
  IsString, MaxLength, MinLength, ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";
import { Role, RxStatus, Severity } from "@prisma/client";
import {
  AuditInterceptor, AuditService, CurrentUser, JwtPayload, PrismaService,
  Roles, RolesGuard,
} from "../common";
import { JwtAuthGuard } from "../auth/auth";

/* ================= DTOs ================= */

export class CreateRecordDto {
  @IsString() patientId!: string;
  @IsDateString() date!: string;
  @IsString() @MinLength(2) type!: string;
  @IsOptional() @IsString() symptoms?: string;
  @IsString() @MinLength(2) diagnosis!: string;
  @IsOptional() @IsString() @MaxLength(600) notes?: string;
  @IsOptional() @IsString() bp?: string;
  @IsOptional() @IsInt() hr?: number;
  @IsOptional() @IsNumber() temp?: number;
  @IsOptional() @IsNumber() weight?: number;
}

export class RxItemDto {
  @IsString() @MinLength(2) name!: string;
  @IsString() dose!: string;
  @IsString() frequency!: string;
  @IsString() duration!: string;
}

export class CreatePrescriptionDto {
  @IsString() patientId!: string;
  @IsString() @MinLength(2) diagnosis!: string;
  @IsOptional() @IsString() @MaxLength(600) notes?: string;
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true })
  @Type(() => RxItemDto) items!: RxItemDto[];
}

/* ================= services ================= */

export class RecordsService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  async list(user: JwtPayload, patientId?: string) {
    if (user.role === Role.PATIENT) {
      const me = await this.prisma.patient.findUnique({ where: { userId: user.sub }, select: { id: true } });
      if (!me) return [];
      return this.prisma.medicalRecord.findMany({ where: { patientId: me.id }, orderBy: { date: "desc" } });
    }
    return this.prisma.medicalRecord.findMany({
      where: patientId ? { patientId } : undefined,
      orderBy: { date: "desc" },
    });
  }

  async create(dto: CreateRecordDto, actor: JwtPayload) {
    const r = await this.prisma.medicalRecord.create({
      data: {
        patientId: dto.patientId, doctorId: actor.sub, date: new Date(dto.date),
        type: dto.type, symptoms: dto.symptoms, diagnosis: dto.diagnosis, notes: dto.notes,
        bp: dto.bp ?? "120/80", hr: dto.hr ?? 72, temp: dto.temp ?? 36.6, weight: dto.weight ?? 70,
      },
    });
    const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId }, select: { userId: true, name: true } });
    if (patient?.userId) {
      await this.prisma.notification.create({ data: { userId: patient.userId, kind: "system", text: "أُضيف سجل طبي جديد إلى ملفك" } });
    }
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: "إضافة سجل طبي", details: `${patient?.name ?? dto.patientId} — ${dto.diagnosis}`, severity: Severity.INFO });
    return r;
  }
}

export class PrescriptionsService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  async list(user: JwtPayload, patientId?: string) {
    if (user.role === Role.PATIENT) {
      const me = await this.prisma.patient.findUnique({ where: { userId: user.sub }, select: { id: true } });
      if (!me) return [];
      return this.prisma.prescription.findMany({ where: { patientId: me.id }, include: { items: true }, orderBy: { createdAt: "desc" } });
    }
    return this.prisma.prescription.findMany({
      where: patientId ? { patientId } : undefined,
      include: { items: true },
      orderBy: { createdAt: "desc" },
    });
  }

  async create(dto: CreatePrescriptionDto, actor: JwtPayload) {
    const rx = await this.prisma.prescription.create({
      data: {
        patientId: dto.patientId, doctorId: actor.sub,
        diagnosis: dto.diagnosis, notes: dto.notes,
        items: { create: dto.items },
      },
      include: { items: true },
    });
    const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId }, select: { userId: true } });
    if (patient?.userId) {
      await this.prisma.notification.create({ data: { userId: patient.userId, kind: "rx", text: `وصفة جديدة متاحة: ${dto.diagnosis}` } });
    }
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: "إصدار وصفة", details: dto.diagnosis, severity: Severity.INFO });
    return rx;
  }

  async setStatus(id: string, status: RxStatus, actor: JwtPayload) {
    const rx = await this.prisma.prescription.findUnique({ where: { id } });
    if (!rx) throw new NotFoundException("الوصفة غير موجودة");
    if (actor.role === Role.DOCTOR && rx.doctorId !== actor.sub) throw new ForbiddenException("هذه الوصفة لطبيب آخر");
    const updated = await this.prisma.prescription.update({ where: { id }, data: { status } });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: `تغيير حالة وصفة إلى ${status}`, severity: Severity.WARNING });
    return updated;
  }
}

/* ================= controllers ================= */

@Controller("records")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class RecordsController {
  constructor(private service: RecordsService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload, @Query("patientId") patientId?: string) {
    return this.service.list(user, patientId);
  }

  @Post()
  @Roles(Role.DOCTOR)
  create(@Body() dto: CreateRecordDto, @CurrentUser() user: JwtPayload) {
    return this.service.create(dto, user);
  }
}

@Controller("prescriptions")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class PrescriptionsController {
  constructor(private service: PrescriptionsService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload, @Query("patientId") patientId?: string) {
    return this.service.list(user, patientId);
  }

  @Post()
  @Roles(Role.DOCTOR)
  create(@Body() dto: CreatePrescriptionDto, @CurrentUser() user: JwtPayload) {
    return this.service.create(dto, user);
  }

  @Patch(":id/status")
  @Roles(Role.DOCTOR, Role.ADMIN)
  status(@Param("id") id: string, @Body("status") status: RxStatus, @CurrentUser() user: JwtPayload) {
    if (!Object.values(RxStatus).includes(status)) throw new NotFoundException("حالة غير معروفة");
    return this.service.setStatus(id, status, user);
  }
}

/* ================= drug interactions (DB-backed knowledge base) ================= */

const ALLERGY_ALIASES: Record<string, string> = {
  "بنسلين": "بنسلين", "البنسلين": "بنسلين",
  "أسبرين": "أسبرين", "الأسبرين": "أسبرين",
  "مسكنات": "أسبرين", "مضادات الالتهاب غير الستيرويدية": "أسبرين",
};

const norm = (s: string) => s.trim().replace(/[\u064B-\u0652]/g, "");

export class InteractionsService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  async catalog() {
    return this.prisma.drug.findMany({ orderBy: { name: "asc" } });
  }

  async check(drugsRaw: string, allergiesRaw: string, actor: JwtPayload) {
    const drugs = (drugsRaw ?? "").split("|").map(norm).filter(Boolean);
    const allergies = (allergiesRaw ?? "").split("|").map(norm).filter(Boolean);
    const [drugRows, pairs] = await Promise.all([
      this.prisma.drug.findMany(),
      this.prisma.drugInteraction.findMany(),
    ]);

    const match = (input: string) =>
      drugRows.find((d) => norm(d.name).includes(input) || input.includes(norm(d.name))) ?? null;

    const hits: any[] = [];
    const allergyHits: any[] = [];

    for (let i = 0; i < drugs.length; i++) {
      const di = match(drugs[i]);
      if (di?.allergyClass) {
        for (const al of allergies) {
          const cls = ALLERGY_ALIASES[al];
          if (cls && cls === di.allergyClass) {
            allergyHits.push({
              kind: "allergy", drugA: di.name, drugB: `حساسية ${al}`, severity: "severe",
              mechanism: `المريض لديه حساسية مسجلة من «${al}» والدواء من عائلة ${di.allergyClass}`,
              recommendation: "ممنوع الصرف — اختر بديلًا من عائلة أخرى ووثّق التنبيه",
            });
          }
        }
      }
      for (let j = i + 1; j < drugs.length; j++) {
        const dj = match(drugs[j]);
        if (!di || !dj) continue;
        const p = pairs.find((x) =>
          ((x.drugA.includes(di.name) || di.name.includes(x.drugA)) && (x.drugB.includes(dj.name) || dj.name.includes(x.drugB))) ||
          ((x.drugA.includes(dj.name) || dj.name.includes(x.drugA)) && (x.drugB.includes(di.name) || di.name.includes(x.drugB))),
        );
        if (p) {
          hits.push({
            kind: "pair", drugA: di.name, drugB: dj.name,
            severity: p.severity.toLowerCase(),
            mechanism: p.mechanism, recommendation: p.recommendation,
          });
        }
      }
    }

    const rank: Record<string, number> = { severe: 0, moderate: 1, mild: 2 };
    hits.sort((a, b) => rank[a.severity] - rank[b.severity]);

    if (hits.length + allergyHits.length > 0) {
      const severe = allergyHits.length > 0 || hits.some((h) => h.severity === "severe");
      await this.audit.write({
        userId: actor.sub, actorName: actor.name, action: "فحص تفاعلات دوائية",
        details: `${drugs.join("، ")} ← ${hits.length} تفاعل و${allergyHits.length} تنبيه حساسية`,
        severity: severe ? Severity.CRITICAL : Severity.WARNING,
      });
    }
    return { hits, allergyHits, drugsChecked: drugs, checkedAt: new Date().toISOString() };
  }
}

@Controller("interactions")
@UseGuards(JwtAuthGuard)
export class InteractionsController {
  constructor(private service: InteractionsService) {}

  @Get("catalog")
  catalog() {
    return this.service.catalog();
  }

  @Get("check")
  check(
    @Query("drugs") drugs: string,
    @Query("allergies") allergies: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.service.check(drugs, allergies, user);
  }
}
