/**
 * Nabd — Self-reported vitals: patients log BP/HR/weight/glucose/SpO2 between visits.
 * Readings are range-checked on write; out-of-range values alert doctors and hit the audit trail.
 */
import {
  Body, Controller, ForbiddenException, Get, Post, Query, UseGuards, UseInterceptors,
} from "@nestjs/common";
import { IsInt, IsNumber, IsOptional, IsString, MaxLength } from "class-validator";
import { Role, Severity } from "@prisma/client";
import {
  AuditInterceptor, AuditService, CurrentUser, JwtPayload, PrismaService, RolesGuard,
} from "../common";
import { JwtAuthGuard } from "../auth/auth";

export class AddVitalDto {
  @IsOptional() @IsInt() bpSys?: number;
  @IsOptional() @IsInt() bpDia?: number;
  @IsOptional() @IsInt() hr?: number;
  @IsOptional() @IsNumber() temp?: number;
  @IsOptional() @IsNumber() weight?: number;
  @IsOptional() @IsInt() glucose?: number;
  @IsOptional() @IsInt() spo2?: number;
  @IsOptional() @IsString() @MaxLength(300) notes?: string;
  @IsOptional() @IsString() patientId?: string;
  @IsOptional() @IsString() source?: "clinic" | "self";
}

/** Clinical range checks — Arabic alert text shown to the patient + doctors */
function evaluate(d: AddVitalDto): { flagged: boolean; alertText?: string } {
  const reasons: string[] = [];
  if ((d.bpSys !== undefined && d.bpSys >= 160) || (d.bpDia !== undefined && d.bpDia >= 100)) {
    reasons.push(`ضغط مرتفع ${d.bpSys ?? "—"}/${d.bpDia ?? "—"} — فوق النطاق الآمن`);
  } else if (d.bpSys !== undefined && d.bpSys < 90) {
    reasons.push(`ضغط منخفض ${d.bpSys}/${d.bpDia ?? "—"} — يستحق المتابعة`);
  }
  if (d.glucose !== undefined && d.glucose >= 250) reasons.push(`سكر ${d.glucose} — مرتفع جدًا`);
  if (d.glucose !== undefined && d.glucose < 60) reasons.push(`سكر ${d.glucose} — هبوط حاد`);
  if (d.spo2 !== undefined && d.spo2 < 90) reasons.push(`أكسجين ${d.spo2}٪ — منخفض`);
  if (d.hr !== undefined && (d.hr > 130 || d.hr < 45)) reasons.push(`نبض ${d.hr} — خارج النطاق`);
  return { flagged: reasons.length > 0, alertText: reasons.join(" · ") || undefined };
}

export class VitalsService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  async list(user: JwtPayload, patientId?: string) {
    if (user.role === Role.PATIENT) {
      const me = await this.prisma.patient.findUnique({ where: { userId: user.sub }, select: { id: true } });
      if (!me) return [];
      return this.prisma.vitalReading.findMany({ where: { patientId: me.id }, orderBy: { recordedAt: "desc" } });
    }
    return this.prisma.vitalReading.findMany({
      where: patientId ? { patientId } : undefined,
      orderBy: { recordedAt: "desc" },
      take: 400,
    });
  }

  async add(user: JwtPayload, dto: AddVitalDto) {
    let patientId = dto.patientId;
    let source = dto.source ?? "self";

    if (user.role === Role.PATIENT) {
      const me = await this.prisma.patient.findUnique({ where: { userId: user.sub }, select: { id: true } });
      if (!me) throw new ForbiddenException("لا يوجد ملف مريض مرتبط بحسابك");
      patientId = me.id;
      source = "self";
    }
    if (!patientId) throw new ForbiddenException("patientId مطلوب");

    const { flagged, alertText } = evaluate(dto);
    const reading = await this.prisma.vitalReading.create({
      data: {
        patientId, source,
        bpSys: dto.bpSys, bpDia: dto.bpDia, hr: dto.hr, temp: dto.temp,
        weight: dto.weight, glucose: dto.glucose, spo2: dto.spo2,
        notes: dto.notes, flagged, alertText,
      },
    });

    await this.audit.write({
      userId: user.sub, actorName: user.name,
      action: flagged ? "قراءة حيوية خارج النطاق" : "تسجيل قراءة حيوية",
      details: alertText ?? "ضمن النطاق الطبيعي",
      severity: flagged ? Severity.WARNING : Severity.INFO,
    });

    if (flagged) {
      const patient = await this.prisma.patient.findUnique({ where: { id: patientId }, select: { name: true } });
      const doctors = await this.prisma.user.findMany({ where: { role: Role.DOCTOR, active: true }, select: { id: true } });
      await this.prisma.notification.createMany({
        data: doctors.map((doc) => ({ userId: doc.id, kind: "system", text: `تنبيه حيوي: ${patient?.name ?? "مريض"} — ${alertText}` })),
      });
    }

    return { reading, alert: alertText };
  }
}

@Controller("vitals")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class VitalsController {
  constructor(private service: VitalsService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload, @Query("patientId") patientId?: string) {
    return this.service.list(user, patientId);
  }

  @Post()
  add(@CurrentUser() user: JwtPayload, @Body() dto: AddVitalDto) {
    return this.service.add(user, dto);
  }
}
