/**
 * Nabd — Appointments: role-scoped lists, slot-conflict detection,
 * strict status transitions, completion writes a medical record atomically.
 */
import {
  Body, ConflictException, BadRequestException, Controller, ForbiddenException,
  Get, NotFoundException, Param, Patch, Post, Query, UseGuards, UseInterceptors,
} from "@nestjs/common";
import { IsDateString, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from "class-validator";
import { ApptStatus, Role, Severity } from "@prisma/client";
import {
  AuditInterceptor, AuditService, CurrentUser, JwtPayload, PrismaService,
  Roles, RolesGuard,
} from "../common";
import { JwtAuthGuard } from "../auth/auth";

/* ================= DTOs ================= */

export class CreateAppointmentDto {
  @IsString() patientId!: string;
  @IsString() doctorId!: string;
  @IsDateString() date!: string;
  @IsString() @Matches(/^([01]\d|2[0-3]):[03]0$/) time!: string;
  @IsString() @MinLength(2) type!: string;
  @IsOptional() @IsString() @MaxLength(400) notes?: string;
}

export class StatusDto {
  @IsIn(["CONFIRMED", "IN_PROGRESS", "CANCELLED"]) status!: "CONFIRMED" | "IN_PROGRESS" | "CANCELLED";
}

export class CompleteDto {
  @IsOptional() record?: {
    type: string; symptoms?: string; diagnosis: string; notes?: string;
    bp?: string; hr?: number; temp?: number; weight?: number;
  };
}

/* ================= service ================= */

const ALLOWED: Record<ApptStatus, ApptStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

export class AppointmentsService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  async list(user: JwtPayload) {
    if (user.role === Role.DOCTOR) {
      return this.prisma.appointment.findMany({ where: { doctorId: user.sub }, orderBy: [{ date: "desc" }, { time: "asc" }] });
    }
    if (user.role === Role.PATIENT) {
      const me = await this.prisma.patient.findUnique({ where: { userId: user.sub }, select: { id: true } });
      if (!me) return [];
      return this.prisma.appointment.findMany({ where: { patientId: me.id }, orderBy: [{ date: "desc" }, { time: "asc" }] });
    }
    return this.prisma.appointment.findMany({ orderBy: [{ date: "desc" }, { time: "asc" }] });
  }

  async create(dto: CreateAppointmentDto, actor: JwtPayload) {
    if (actor.role === Role.PATIENT) {
      const me = await this.prisma.patient.findUnique({ where: { userId: actor.sub } });
      if (!me || me.id !== dto.patientId) throw new ForbiddenException("يمكنك الحجز لملفك فقط");
    }

    const clash = await this.prisma.appointment.findFirst({
      where: {
        doctorId: dto.doctorId, date: new Date(dto.date), time: dto.time,
        status: { notIn: [ApptStatus.CANCELLED] },
      },
    });
    if (clash) throw new ConflictException(`الفترة ${dto.time} محجوزة بالفعل لهذا الطبيب — اختر وقتًا آخر`);

    const appt = await this.prisma.appointment.create({
      data: {
        patientId: dto.patientId, doctorId: dto.doctorId,
        date: new Date(dto.date), time: dto.time, type: dto.type, notes: dto.notes,
        status: actor.role === Role.PATIENT ? ApptStatus.PENDING : ApptStatus.CONFIRMED,
      },
    });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: "حجز موعد", details: `${dto.type} · ${dto.date} ${dto.time}`, severity: Severity.INFO });

    const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId }, select: { userId: true } });
    if (patient?.userId) {
      await this.prisma.notification.create({
        data: { userId: patient.userId, kind: "appointment", text: `تم ${actor.role === Role.PATIENT ? "استلام طلب حجزك" : "تأكيد موعدك"} — ${dto.type} بتاريخ ${dto.date} الساعة ${dto.time}` },
      });
    }
    return appt;
  }

  async setStatus(id: string, dto: StatusDto, actor: JwtPayload) {
    const appt = await this.prisma.appointment.findUnique({ where: { id } });
    if (!appt) throw new NotFoundException("الموعد غير موجود");
    if (actor.role === Role.DOCTOR && appt.doctorId !== actor.sub) {
      throw new ForbiddenException("هذا الموعد لطبيب آخر");
    }
    if (!ALLOWED[appt.status].includes(dto.status)) {
      throw new BadRequestException(`انتقال غير مسموح: ${appt.status} ← ${dto.status}`);
    }
    const updated = await this.prisma.appointment.update({ where: { id }, data: { status: dto.status } });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: `تغيير حالة موعد إلى ${dto.status}`, details: `${appt.date.toISOString().slice(0, 10)} ${appt.time}`, severity: Severity.INFO });
    return updated;
  }

  /** Atomically completes the visit and (optionally) writes the clinical record */
  async complete(id: string, dto: CompleteDto, actor: JwtPayload) {
    if (actor.role !== Role.DOCTOR) throw new ForbiddenException("إكمال الزيارة صلاحية طبيب");
    const appt = await this.prisma.appointment.findUnique({ where: { id } });
    if (!appt) throw new NotFoundException("الموعد غير موجود");
    if (appt.doctorId !== actor.sub) throw new ForbiddenException("هذا الموعد لطبيب آخر");
    if (appt.status === ApptStatus.COMPLETED || appt.status === ApptStatus.CANCELLED) {
      throw new BadRequestException("الموعد منتهٍ بالفعل");
    }

    const [updated] = await this.prisma.$transaction([
      this.prisma.appointment.update({ where: { id }, data: { status: ApptStatus.COMPLETED } }),
      ...(dto.record
        ? [this.prisma.medicalRecord.create({
            data: {
              patientId: appt.patientId, doctorId: actor.sub, date: new Date(),
              type: dto.record.type, symptoms: dto.record.symptoms,
              diagnosis: dto.record.diagnosis, notes: dto.record.notes,
              bp: dto.record.bp ?? "120/80",
              hr: dto.record.hr ? Math.round(dto.record.hr) : 72,
              temp: dto.record.temp ?? 36.6, weight: dto.record.weight ?? 70,
            },
          })]
        : []),
    ]);

    await this.audit.write({
      userId: actor.sub, actorName: actor.name, action: "إكمال زيارة",
      details: dto.record ? `مع سجل: ${dto.record.diagnosis}` : "بدون سجل", severity: Severity.INFO,
    });
    return updated;
  }

  /* ---------- live availability (self-booking portal) ---------- */

  private static ALL_TIMES = (() => {
    const out: string[] = [];
    for (let h = 8; h < 20; h++) {
      out.push(`${String(h).padStart(2, "0")}:00`);
      out.push(`${String(h).padStart(2, "0")}:30`);
    }
    return out; // 08:00 → 19:30
  })();

  /** Per-slot state for a doctor's day: open / booked / past / break / closed */
  async slots(doctorId: string, date: string) {
    const d = new Date(date + "T12:00:00");
    const friday = d.getDay() === 5; // clinic holiday
    const now = new Date();
    const isToday =
      d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();

    const booked = await this.prisma.appointment.findMany({
      where: { doctorId, date: new Date(date), status: { not: ApptStatus.CANCELLED } },
      select: { time: true },
    });
    const taken = new Set(booked.map((b) => b.time));

    return AppointmentsService.ALL_TIMES.map((time) => {
      let status: "open" | "booked" | "past" | "break" | "closed" = "open";
      const [h, m] = time.split(":").map(Number);
      if (time === "13:00") status = "break";
      else if (friday) status = "closed";
      else if (isToday) {
        const slotAt = new Date(d);
        slotAt.setHours(h, m, 0, 0);
        if (slotAt.getTime() <= now.getTime()) status = "past";
        else if (taken.has(time)) status = "booked";
      } else if (taken.has(time)) status = "booked";
      return { time, status };
    });
  }

  /** N-day strip: open count + earliest open slot per day */
  async availability(doctorId: string, days: number) {
    const pad = (n: number) => String(n).padStart(2, "0");
    const out: Array<{ date: string; closed: boolean; total: number; open: number; firstOpen: string | null }> = [];
    for (let i = 0; i < days; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const daySlots = await this.slots(doctorId, iso);
      const open = daySlots.filter((s) => s.status === "open");
      out.push({
        date: iso,
        closed: d.getDay() === 5,
        total: daySlots.length,
        open: open.length,
        firstOpen: open[0]?.time ?? null,
      });
    }
    return out;
  }
}

/* ================= controller ================= */

@Controller("appointments")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class AppointmentsController {
  constructor(private service: AppointmentsService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.service.list(user);
  }

  /* must precede any :id route */
  @Get("slots")
  slots(@Query("doctorId") doctorId: string, @Query("date") date: string) {
    return this.service.slots(doctorId, date);
  }

  @Get("availability")
  availability(@Query("doctorId") doctorId: string, @Query("days") days?: string) {
    return this.service.availability(doctorId, Math.min(Math.max(Number(days) || 10, 1), 30));
  }

  @Post()
  create(@Body() dto: CreateAppointmentDto, @CurrentUser() user: JwtPayload) {
    return this.service.create(dto, user);
  }

  @Patch(":id/status")
  status(@Param("id") id: string, @Body() dto: StatusDto, @CurrentUser() user: JwtPayload) {
    return this.service.setStatus(id, dto, user);
  }

  @Post(":id/complete")
  @Roles(Role.DOCTOR)
  complete(@Param("id") id: string, @Body() dto: CompleteDto, @CurrentUser() user: JwtPayload) {
    return this.service.complete(id, dto, user);
  }
}
