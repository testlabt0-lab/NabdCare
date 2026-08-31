/**
 * Nabd — Clinical intelligence: deterministic patient insight + weekly
 * operational report per branch (or org-wide), audited on every generation.
 */
import { Controller, NotFoundException, Param, Post, Query, UseGuards } from "@nestjs/common";
import { Role, Severity } from "@prisma/client";
import { AuditService, CurrentUser, JwtPayload, PrismaService, Roles, RolesGuard } from "../common";
import { JwtAuthGuard } from "../auth/auth";
import {
  analyzePatient, weeklyReport,
  type IAppt, type IBranch, type IHealth, type IPatient, type IPrescription, type IRecord, type IVital,
} from "./engine";

/* ================= service ================= */

const dateOnly = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export class AiService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  async insight(patientId: string, actor: JwtPayload) {
    const [p, records, rxs, vitals, health, appts, doctors] = await Promise.all([
      this.prisma.patient.findUnique({ where: { id: patientId } }),
      this.prisma.medicalRecord.findMany({ where: { patientId }, orderBy: { date: "desc" } }),
      this.prisma.prescription.findMany({ where: { patientId }, include: { items: { select: { name: true } } } }),
      this.prisma.vitalReading.findMany({ where: { patientId }, orderBy: { recordedAt: "desc" } }),
      this.prisma.healthState.findMany({ where: { patientId }, orderBy: { at: "desc" } }),
      this.prisma.appointment.findMany({ where: { patientId } }),
      this.prisma.user.findMany({ where: { role: Role.DOCTOR }, select: { id: true, name: true } }),
    ]);
    if (!p) throw new NotFoundException("المريض غير موجود");

    const names = new Map(doctors.map((d) => [d.id, d.name]));
    const result = analyzePatient(
      {
        name: p.name, birthDate: dateOnly(p.birthDate), city: p.city,
        bloodType: p.bloodType, insurance: p.insurance,
        chronic: p.chronic, allergies: p.allergies,
      } as IPatient,
      records.map((r) => ({ date: dateOnly(r.date), diagnosis: r.diagnosis, doctorId: r.doctorId })) as IRecord[],
      rxs.map((r) => ({ status: r.status.toLowerCase(), items: r.items })) as IPrescription[],
      vitals.map((v) => ({
        bpSys: v.bpSys, bpDia: v.bpDia, hr: v.hr, weight: v.weight,
        glucose: v.glucose, recordedAt: v.recordedAt.toISOString(),
      })) as IVital[],
      health.map((h) => ({ status: h.status, label: h.label })) as IHealth[],
      appts.map((a) => ({ status: a.status.toLowerCase(), date: dateOnly(a.date) })) as IAppt[],
      (id: string) => names.get(id) ?? "طبيب",
    );

    await this.audit.write({
      userId: actor.sub, actorName: actor.name, action: "توليد ملخص ذكاء سريري",
      details: `${p.name} — ${result.risks.length} تنبيه`, severity: Severity.INFO,
    });
    return result;
  }

  async weekly(branchId: string | null, actor: JwtPayload) {
    const branch = branchId ? await this.prisma.branch.findUnique({ where: { id: branchId } }) : null;
    if (branchId && !branch) throw new NotFoundException("الفرع غير موجود");

    const [patients, appts, health, casesCount] = await Promise.all([
      this.prisma.patient.findMany(branch ? { where: { branchId: branch.id } } : {}),
      this.prisma.appointment.findMany(branch ? { where: { branchId: branch.id } } : {}),
      this.prisma.healthState.findMany({ orderBy: { at: "desc" } }),
      this.prisma.medicalCase.count({ where: { status: { not: "resolved" } } }),
    ]);

    const pids = new Set(patients.map((p) => p.id));
    const report = weeklyReport(
      branch ? ({ name: branch.name, city: branch.city } as IBranch) : null,
      patients.map((p) => ({ createdAt: dateOnly(p.createdAt) } as unknown as IPatient)),
      appts.map((a) => ({ status: a.status.toLowerCase(), date: dateOnly(a.date) })) as IAppt[],
      health.filter((h) => pids.has(h.patientId)).map((h) => ({ status: h.status, label: h.label })) as IHealth[],
      casesCount,
    );
    await this.audit.write({
      userId: actor.sub, actorName: actor.name, action: "توليد تقرير تشغيلي أسبوعي",
      details: branch ? branch.name : "كامل الفروع", severity: Severity.INFO,
    });
    return report;
  }
}

/* ================= controller ================= */

@Controller("ai")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.DOCTOR, Role.ADMIN)
export class AiController {
  constructor(private service: AiService) {}

  @Post("patients/:id/insight")
  insight(@Param("id") id: string, @CurrentUser() user: JwtPayload) {
    return this.service.insight(id, user);
  }

  @Post("report/weekly")
  weekly(@Query("branchId") branchId: string | undefined, @CurrentUser() user: JwtPayload) {
    return this.service.weekly(branchId ?? null, user);
  }
}
