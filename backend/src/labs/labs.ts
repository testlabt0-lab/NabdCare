/**
 * Nabd — Laboratory: orders, specimen collection, result entry with automatic
 * reference-range flagging, patient/doctor notification, and audit trail.
 */
import {
  BadRequestException, Body, Controller, Get, NotFoundException, Param, Post,
  Query, UseGuards, UseInterceptors,
} from "@nestjs/common";
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { LabOrderStatus, Role, Severity } from "@prisma/client";
import {
  AuditInterceptor, AuditService, CurrentUser, JwtPayload, PrismaService,
  Roles, RolesGuard,
} from "../common";
import { JwtAuthGuard } from "../auth/auth";

/* ================= panel catalog (mirrors frontend labs.ts) ================= */

interface AnalyteDef { name: string; nameEn: string; unit: string; refLow: number | null; refHigh: number | null }
interface PanelDef { panel: string; panelEn: string; analytes: AnalyteDef[] }

const LAB_PANELS: PanelDef[] = [
  { panel: "صورة الدم الكاملة (CBC)", panelEn: "Complete Blood Count", analytes: [
    { name: "الهيموغلوبين", nameEn: "Hemoglobin", unit: "غ/دل", refLow: 12, refHigh: 16 },
    { name: "كريات الدم الحمراء", nameEn: "RBC", unit: "×10¹²/ل", refLow: 4.2, refHigh: 5.9 },
    { name: "كريات الدم البيضاء", nameEn: "WBC", unit: "×10⁹/ل", refLow: 4, refHigh: 11 },
    { name: "الصفائح الدموية", nameEn: "Platelets", unit: "×10⁹/ل", refLow: 150, refHigh: 450 },
    { name: "الهيماتوكريت", nameEn: "Hematocrit", unit: "٪", refLow: 36, refHigh: 50 },
    { name: "متوسط حجم الكرية", nameEn: "MCV", unit: "فيمtolتر", refLow: 80, refHigh: 100 },
  ]},
  { panel: "ملف الدهون (Lipid Panel)", panelEn: "Lipid Panel", analytes: [
    { name: "الكوليسترول الكلي", nameEn: "Total Cholesterol", unit: "مغ/دل", refLow: null, refHigh: 200 },
    { name: "الكوليسترول الضار", nameEn: "LDL", unit: "مغ/دل", refLow: null, refHigh: 130 },
    { name: "الكوليسترول النافع", nameEn: "HDL", unit: "مغ/دل", refLow: 40, refHigh: null },
    { name: "الدهون الثلاثية", nameEn: "Triglycerides", unit: "مغ/دل", refLow: null, refHigh: 150 },
  ]},
  { panel: "الهيموغلوبين السكري (HbA1c)", panelEn: "Glycated Hemoglobin", analytes: [
    { name: "الهيموغلوبين السكري", nameEn: "HbA1c", unit: "٪", refLow: 4, refHigh: 5.7 },
  ]},
  { panel: "وظائف الغدة الدرقية (Thyroid)", panelEn: "Thyroid Function", analytes: [
    { name: "الهرمون المنبه للدرق", nameEn: "TSH", unit: "م.د/ل", refLow: 0.4, refHigh: 4 },
    { name: "الثايروكسين الحر", nameEn: "Free T4", unit: "نانوغ/دل", refLow: 0.8, refHigh: 1.8 },
  ]},
  { panel: "وظائف الكلى (Renal)", panelEn: "Renal Function", analytes: [
    { name: "الكرياتينين", nameEn: "Creatinine", unit: "مغ/دل", refLow: 0.6, refHigh: 1.3 },
    { name: "اليوريا", nameEn: "Urea", unit: "مغ/دل", refLow: 15, refHigh: 45 },
    { name: "معدل الترشيح الكبيبي", nameEn: "eGFR", unit: "مل/د", refLow: 90, refHigh: null },
  ]},
  { panel: "وظائف الكبد (Liver)", panelEn: "Liver Function", analytes: [
    { name: "ناقلة أمين الألانين", nameEn: "ALT", unit: "وحدة/ل", refLow: 7, refHigh: 56 },
    { name: "ناقلة أمين الأسبارتات", nameEn: "AST", unit: "وحدة/ل", refLow: 10, refHigh: 40 },
    { name: "البيليروبين الكلي", nameEn: "Total Bilirubin", unit: "مغ/دل", refLow: 0.1, refHigh: 1.2 },
    { name: "الألبومين", nameEn: "Albumin", unit: "غ/دل", refLow: 3.5, refHigh: 5 },
  ]},
];

const findPanel = (panel: string) => LAB_PANELS.find((p) => p.panel === panel);

type Flag = "normal" | "high" | "low" | "critical";
function computeFlag(value: number | null, def: AnalyteDef): Flag {
  if (value === null || value === undefined) return "normal";
  const { refLow, refHigh } = def;
  if (refHigh !== null && value > refHigh * 1.5) return "critical";
  if (refLow !== null && value < refLow * 0.6) return "critical";
  if (refHigh !== null && value > refHigh) return "high";
  if (refLow !== null && value < refLow) return "low";
  return "normal";
}

const FLAG_DB: Record<Flag, "NORMAL" | "HIGH" | "LOW" | "CRITICAL"> = {
  normal: "NORMAL", high: "HIGH", low: "LOW", critical: "CRITICAL",
};

/* ================= DTOs ================= */

export class CreateLabOrderDto {
  @IsString() patientId!: string;
  @IsString() panel!: string;
  @IsOptional() @IsString() @MaxLength(400) notes?: string;
}

export class ReportLabDto {
  values!: Record<string, number | null>;
}

/* ================= service ================= */

export class LabsService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  private out(o: any) {
    return {
      id: o.id, patientId: o.patientId, doctorId: o.doctorId, panel: o.panel, panelEn: o.panelEn,
      status: (o.status as string).toLowerCase(), notes: o.notes,
      orderedAt: o.orderedAt.toISOString(),
      reportedAt: o.reportedAt ? o.reportedAt.toISOString() : undefined,
      analytes: o.analytes.map((a: any) => ({
        id: a.id, name: a.name, nameEn: a.nameEn, value: a.value, unit: a.unit,
        refLow: a.refLow, refHigh: a.refHigh, flag: (a.flag as string).toLowerCase(),
      })),
    };
  }

  async list(user: JwtPayload, patientId?: string) {
    if (user.role === Role.PATIENT) {
      const me = await this.prisma.patient.findUnique({ where: { userId: user.sub }, select: { id: true } });
      if (!me) return [];
      const orders = await this.prisma.labOrder.findMany({ where: { patientId: me.id }, include: { analytes: true }, orderBy: { orderedAt: "desc" } });
      return orders.map((o) => this.out(o));
    }
    const orders = await this.prisma.labOrder.findMany({
      where: patientId ? { patientId } : undefined,
      include: { analytes: true },
      orderBy: { orderedAt: "desc" },
    });
    return orders.map((o) => this.out(o));
  }

  async create(dto: CreateLabOrderDto, actor: JwtPayload) {
    const def = findPanel(dto.panel);
    if (!def) throw new BadRequestException("لوحة التحاليل غير معروفة");
    const p = await this.prisma.patient.findUnique({ where: { id: dto.patientId }, select: { id: true, name: true, userId: true } });
    if (!p) throw new NotFoundException("المريض غير موجود");

    const order = await this.prisma.labOrder.create({
       {
        patientId: dto.patientId, doctorId: actor.sub, panel: dto.panel, panelEn: def.panelEn, notes: dto.notes,
        analytes: { create: def.analytes.map((a) => ({ name: a.name, nameEn: a.nameEn, unit: a.unit, refLow: a.refLow, refHigh: a.refHigh, value: null })) },
      },
      include: { analytes: true },
    });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: "طلب تحاليل مخبرية", details: `${p.name} — ${dto.panel}`, severity: Severity.INFO });
    if (p.userId) {
      await this.prisma.notification.create({  { userId: p.userId, kind: "system", text: `طلب طبي جديد: ${dto.panel} — يرجى التوجه لسحب العينة` } });
    }
    return this.out(order);
  }

  async collect(id: string, actor: JwtPayload) {
    const o = await this.prisma.labOrder.findUnique({ where: { id } });
    if (!o) throw new NotFoundException("الطلب غير موجود");
    if (o.status === LabOrderStatus.REPORTED) throw new BadRequestException("النتيجة صدرت بالفعل");
    await this.prisma.labOrder.update({ where: { id },  { status: LabOrderStatus.COLLECTED } });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: "سحب عينة مخبرية", details: o.panel, severity: Severity.INFO });
    return { ok: true };
  }

  async report(id: string, dto: ReportLabDto, actor: JwtPayload) {
    const o = await this.prisma.labOrder.findUnique({ where: { id }, include: { analytes: true } });
    if (!o) throw new NotFoundException("الطلب غير موجود");
    const def = findPanel(o.panel);
    if (!def) throw new BadRequestException("لوحة التحاليل غير معروفة");

    const computed = def.analytes.map((a) => {
      const v = dto.values[a.nameEn] ?? null;
      return { def: a, value: v, flag: computeFlag(v, a) };
    });

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.labAnalyte.deleteMany({ where: { orderId: id } });
      return tx.labOrder.update({
        where: { id },
         {
          status: LabOrderStatus.REPORTED, reportedAt: new Date(),
          analytes: { create: computed.map((c) => ({ name: c.def.name, nameEn: c.def.nameEn, unit: c.def.unit, refLow: c.def.refLow, refHigh: c.def.refHigh, value: c.value, flag: FLAG_DB[c.flag] })) },
        },
        include: { analytes: true },
      });
    });

    const abnormal = computed.filter((c) => c.flag !== "normal");
    const critical = computed.some((c) => c.flag === "critical");
    const p = await this.prisma.patient.findUnique({ where: { id: o.patientId }, select: { name: true, userId: true } });
    await this.audit.write({
      userId: actor.sub, actorName: actor.name, action: "إصدار نتيجة مخبرية",
      details: `${p?.name ?? ""} — ${o.panel} (${abnormal.length} قيمة خارج المرجع)`,
      severity: critical ? Severity.CRITICAL : abnormal.length ? Severity.WARNING : Severity.INFO,
    });
    if (p?.userId) {
      await this.prisma.notification.create({
         {
          userId: p.userId, kind: "system",
          text: abnormal.length
            ? `نتيجة ${o.panel} جاهزة — ${abnormal.length} قيمة تحتاج مراجعة الطبيب`
            : `نتيجة ${o.panel} جاهزة وضمن الحدود الطبيعية`,
        },
      });
    }
    if (critical) {
      const doctors = await this.prisma.user.findMany({ where: { role: Role.DOCTOR, id: { not: actor.sub } }, select: { id: true } });
      await this.prisma.notification.createMany({
         doctors.map((d) => ({ userId: d.id, kind: "system", text: `نتيجة حرجة: ${p?.name ?? "مريض"} — ${o.panel}` })),
      });
    }
    return this.out(updated);
  }
}

/* ================= controller ================= */

@Controller("labs")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class LabsController {
  constructor(private service: LabsService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload, @Query("patientId") patientId?: string) {
    return this.service.list(user, patientId);
  }

  @Post()
  @Roles(Role.DOCTOR, Role.ADMIN)
  create(@Body() dto: CreateLabOrderDto, @CurrentUser() user: JwtPayload) {
    return this.service.create(dto, user);
  }

  @Post(":id/collect")
  @Roles(Role.DOCTOR, Role.ADMIN)
  collect(@Param("id") id: string, @CurrentUser() user: JwtPayload) {
    return this.service.collect(id, user);
  }

  @Post(":id/report")
  @Roles(Role.DOCTOR, Role.ADMIN)
  report(@Param("id") id: string, @Body() dto: ReportLabDto, @CurrentUser() user: JwtPayload) {
    return this.service.report(id, dto, user);
  }
}
