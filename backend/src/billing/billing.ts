/**
 * Nabd — Revenue operations: electronic invoicing (VAT + claims), medical
 * referrals, and pharmacy inventory. All writes are audited.
 */
import {
  BadRequestException, Body, Controller, Get, NotFoundException, Param,
  Patch, Post, Query, UseGuards, UseInterceptors,
} from "@nestjs/common";
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Min, MinLength } from "class-validator";
import { Type } from "class-transformer";
import { Role, Severity } from "@prisma/client";
import {
  AuditInterceptor, AuditService, CurrentUser, JwtPayload, PrismaService,
  Roles, RolesGuard,
} from "../common";
import { JwtAuthGuard } from "../auth/auth";

const VAT_RATE = 0.15;

/* ================= invoices ================= */

export class InvoiceItemDto {
  @IsString() @MinLength(2) name!: string;
  @IsInt() @Min(1) qty!: number;
  @IsNumber() @Min(0) price!: number;
}

export class CreateInvoiceDto {
  @IsString() patientId!: string;
  @IsOptional() @IsString() branchId?: string;
  @IsOptional() @Type(() => InvoiceItemDto) items!: InvoiceItemDto[];
  @IsOptional() @IsNumber() @Min(0) discount?: number;
  @IsOptional() @IsString() insurance?: string;
}

export class InvoiceStatusDto {
  @IsIn(["draft", "issued", "partial", "paid", "overdue", "cancelled"]) status!: string;
}

export class InvoicesService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  async list(user: JwtPayload) {
    if (user.role === Role.PATIENT) {
      const me = await this.prisma.patient.findUnique({ where: { userId: user.sub }, select: { id: true } });
      if (!me) return [];
      return this.prisma.invoice.findMany({ where: { patientId: me.id }, include: { items: true }, orderBy: { issuedAt: "desc" } });
    }
    return this.prisma.invoice.findMany({ include: { items: true }, orderBy: { issuedAt: "desc" } });
  }

  async create(dto: CreateInvoiceDto, actor: JwtPayload) {
    const p = await this.prisma.patient.findUnique({ where: { id: dto.patientId }, select: { id: true, name: true, userId: true } });
    if (!p) throw new NotFoundException("المريض غير موجود");
    const items = dto.items ?? [];
    const subtotal = items.reduce((s, it) => s + it.qty * it.price, 0);
    const discount = dto.discount ?? 0;
    const vat = Math.round((subtotal - discount) * VAT_RATE * 100) / 100;
    const total = Math.round((subtotal - discount + vat) * 100) / 100;

    const count = await this.prisma.invoice.count();
    const number = `INV-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;

    const inv = await this.prisma.invoice.create({
       {
        number, patientId: dto.patientId, branchId: dto.branchId,
        subtotal, vat, discount, total, insurance: dto.insurance,
        dueAt: new Date(Date.now() + 14 * 86400000), createdBy: actor.sub,
        items: { create: items },
      },
      include: { items: true },
    });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: "إصدار فاتورة", details: `${p.name} — ${number} (${total} ر.س)`, severity: Severity.INFO });
    if (p.userId) {
      await this.prisma.notification.create({
         { userId: p.userId, kind: "system", text: `فاتورة جديدة ${number} بقيمة ${total} ر.س — تستحق خلال 14 يومًا` },
      });
    }
    return inv;
  }

  async setStatus(id: string, dto: InvoiceStatusDto, actor: JwtPayload) {
    const inv = await this.prisma.invoice.findUnique({ where: { id } });
    if (!inv) throw new NotFoundException("الفاتورة غير موجودة");
    const updated = await this.prisma.invoice.update({
      where: { id },
       { status: dto.status, paidAt: dto.status === "paid" ? new Date() : inv.paidAt },
    });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: `تحديث فاتورة إلى «${dto.status}»`, details: inv.number, severity: Severity.INFO });
    return updated;
  }

  async submitClaim(id: string, actor: JwtPayload) {
    const inv = await this.prisma.invoice.findUnique({ where: { id } });
    if (!inv) throw new NotFoundException("الفاتورة غير موجودة");
    if (!inv.insurance) throw new BadRequestException("لا يوجد تأمين مرتبط بهذه الفاتورة");
    const updated = await this.prisma.invoice.update({ where: { id },  { claimStatus: "submitted" } });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: "تقديم مطالبة تأمين", details: `${inv.number} — ${inv.insurance}`, severity: Severity.INFO });
    return updated;
  }
}

@Controller("invoices")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class InvoicesController {
  constructor(private service: InvoicesService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.service.list(user);
  }

  @Post()
  @Roles(Role.ADMIN, Role.DOCTOR)
  create(@Body() dto: CreateInvoiceDto, @CurrentUser() user: JwtPayload) {
    return this.service.create(dto, user);
  }

  @Patch(":id/status")
  @Roles(Role.ADMIN, Role.DOCTOR)
  status(@Param("id") id: string, @Body() dto: InvoiceStatusDto, @CurrentUser() user: JwtPayload) {
    return this.service.setStatus(id, dto, user);
  }

  @Post(":id/claim")
  @Roles(Role.ADMIN, Role.DOCTOR)
  claim(@Param("id") id: string, @CurrentUser() user: JwtPayload) {
    return this.service.submitClaim(id, user);
  }
}

/* ================= referrals ================= */

export class CreateReferralDto {
  @IsString() patientId!: string;
  @IsString() toDoctorId!: string;
  @IsOptional() @IsString() toBranchId?: string;
  @IsString() @MinLength(3) reason!: string;
  @IsIn(["routine", "urgent"]) urgency!: "routine" | "urgent";
  @IsOptional() @IsString() notes?: string;
}

export class ReferralStatusDto {
  @IsIn(["pending", "accepted", "completed", "declined"]) status!: string;
}

export class ReferralsService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  async list(user: JwtPayload) {
    if (user.role === Role.DOCTOR) {
      return this.prisma.referral.findMany({
        where: { OR: [{ fromDoctorId: user.sub }, { toDoctorId: user.sub }] },
        orderBy: { createdAt: "desc" },
      });
    }
    if (user.role === Role.PATIENT) {
      const me = await this.prisma.patient.findUnique({ where: { userId: user.sub }, select: { id: true } });
      if (!me) return [];
      return this.prisma.referral.findMany({ where: { patientId: me.id }, orderBy: { createdAt: "desc" } });
    }
    return this.prisma.referral.findMany({ orderBy: { createdAt: "desc" } });
  }

  async create(dto: CreateReferralDto, actor: JwtPayload) {
    if (dto.toDoctorId === actor.sub) throw new BadRequestException("لا يمكنك التحويل إلى نفسك");
    const p = await this.prisma.patient.findUnique({ where: { id: dto.patientId }, select: { id: true, name: true } });
    if (!p) throw new NotFoundException("المريض غير موجود");
    const r = await this.prisma.referral.create({  { ...dto } });
    await this.audit.write({
      userId: actor.sub, actorName: actor.name, action: "تحويل طبي",
      details: `${p.name} — ${dto.reason}`, severity: dto.urgency === "urgent" ? Severity.WARNING : Severity.INFO,
    });
    await this.prisma.notification.create({
       { userId: dto.toDoctorId, kind: "system", text: `تحويل ${dto.urgency === "urgent" ? "عاجل" : "جديد"}: ${p.name} — ${dto.reason}` },
    });
    return r;
  }

  async setStatus(id: string, dto: ReferralStatusDto, actor: JwtPayload) {
    const r = await this.prisma.referral.findUnique({ where: { id } });
    if (!r) throw new NotFoundException("التحويل غير موجود");
    const updated = await this.prisma.referral.update({ where: { id },  { status: dto.status, respondedAt: new Date() } });
    const p = await this.prisma.patient.findUnique({ where: { id: r.patientId }, select: { name: true } });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: `تحديث تحويل إلى «${dto.status}»`, details: `${p?.name ?? ""} — ${r.reason}`, severity: Severity.INFO });
    await this.prisma.notification.create({
       {
        userId: r.fromDoctorId, kind: "system",
        text: `تحويلك (${r.reason}) أصبح: ${dto.status === "accepted" ? "مقبولًا" : dto.status === "completed" ? "مكتملًا" : "مرفوضًا"}`,
      },
    });
    return updated;
  }
}

@Controller("referrals")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class ReferralsController {
  constructor(private service: ReferralsService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.service.list(user);
  }

  @Post()
  @Roles(Role.DOCTOR)
  create(@Body() dto: CreateReferralDto, @CurrentUser() user: JwtPayload) {
    return this.service.create(dto, user);
  }

  @Patch(":id/status")
  @Roles(Role.DOCTOR, Role.ADMIN)
  status(@Param("id") id: string, @Body() dto: ReferralStatusDto, @CurrentUser() user: JwtPayload) {
    return this.service.setStatus(id, dto, user);
  }
}

/* ================= inventory ================= */

export class AdjustStockDto {
  @IsInt() delta!: number;
}

export class AddInventoryDto {
  @IsString() @MinLength(2) name!: string;
  @IsString() nameEn!: string;
  @IsString() category!: string;
  @IsInt() @Min(0) stock!: number;
  @IsInt() @Min(0) minStock!: number;
  @IsNumber() @Min(0) price!: number;
  @IsString() expiry!: string;
  @IsString() supplier!: string;
  @IsOptional() @IsString() branchId?: string;
}

export class InventoryService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  async list() {
    return this.prisma.inventoryItem.findMany({ orderBy: { stock: "asc" } });
  }

  async adjust(id: string, dto: AdjustStockDto, actor: JwtPayload) {
    const it = await this.prisma.inventoryItem.findUnique({ where: { id } });
    if (!it) throw new NotFoundException("الصنف غير موجود");
    const updated = await this.prisma.inventoryItem.update({
      where: { id },
       { stock: Math.max(0, it.stock + dto.delta) },
    });
    await this.audit.write({
      userId: actor.sub, actorName: actor.name,
      action: dto.delta >= 0 ? "إضافة مخزون" : "صرف من المخزون",
      details: `${it.name} (${dto.delta > 0 ? "+" : ""}${dto.delta})`, severity: Severity.INFO,
    });
    return updated;
  }

  async add(dto: AddInventoryDto, actor: JwtPayload) {
    const it = await this.prisma.inventoryItem.create({  { ...dto, expiry: new Date(dto.expiry) } });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: "إضافة صنف للمخزون", details: it.name, severity: Severity.INFO });
    return it;
  }
}

@Controller("inventory")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
@Roles(Role.ADMIN, Role.DOCTOR)
export class InventoryController {
  constructor(private service: InventoryService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Patch(":id/adjust")
  adjust(@Param("id") id: string, @Body() dto: AdjustStockDto, @CurrentUser() user: JwtPayload) {
    return this.service.adjust(id, dto, user);
  }

  @Post()
  @Roles(Role.ADMIN)
  add(@Body() dto: AddInventoryDto, @CurrentUser() user: JwtPayload) {
    return this.service.add(dto, user);
  }
}
