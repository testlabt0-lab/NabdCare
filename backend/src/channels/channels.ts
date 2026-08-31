/**
 * Nabd — Team channels: care-team rooms with membership, unread tracking,
 * realtime fan-out over Socket.IO, and patient access limited to open channels.
 */
import {
  Body, ConflictException, Controller, ForbiddenException, Get, NotFoundException,
  Param, Post, UseGuards, UseInterceptors,
} from "@nestjs/common";
import { IsString, Matches, MaxLength, MinLength } from "class-validator";
import { Role, Severity } from "@prisma/client";
import {
  AuditInterceptor, AuditService, CurrentUser, JwtPayload, PrismaService,
  Roles, RolesGuard,
} from "../common";
import { JwtAuthGuard } from "../auth/auth";
import { MessagesGateway } from "../messaging/messaging";

/* ================= DTOs ================= */

export class CreateChannelDto {
  @IsString() @MinLength(3) @MaxLength(60) name!: string;
  @IsString() @MinLength(5) @MaxLength(200) purpose!: string;
  @IsString() @Matches(/^#[0-9a-fA-F]{6}$/) color!: string;
}

export class ChannelMessageDto {
  @IsString() @MinLength(1) @MaxLength(2000) text!: string;
}

/* ================= service ================= */

export class ChannelsService {
  constructor(private prisma: PrismaService, private audit: AuditService, private gateway: MessagesGateway) {}

  /** Channels annotated for the caller: membership, unread, last message, creator */
  async list(user: JwtPayload) {
    const channels = await this.prisma.channel.findMany({
      orderBy: { createdAt: "asc" },
      include: {
        members: true,
        messages: { orderBy: { at: "desc" }, take: 1 },
      },
    });
    const creators = await this.prisma.user.findMany({
      select: { id: true, name: true, color: true },
    });
    const byId = new Map(creators.map((u) => [u.id, u]));

    return channels.map((ch) => {
      const mine = ch.members.find((m) => m.userId === user.sub);
      return {
        channel: { id: ch.id, name: ch.name, purpose: ch.purpose, color: ch.color, createdBy: ch.createdBy, open: ch.open, createdAt: ch.createdAt.toISOString().slice(0, 10) },
        members: ch.members.length,
        unread: mine ? ch.messages.filter((m) => m.at > mine.lastReadAt && m.senderId !== user.sub).length : 0,
        joined: !!mine,
        lastMessage: ch.messages[0] ?? null,
        createdByUser: byId.get(ch.createdBy) ?? null,
      };
    });
  }

  async create(dto: CreateChannelDto, actor: JwtPayload) {
    const exists = await this.prisma.channel.findUnique({ where: { name: dto.name } });
    if (exists) throw new ConflictException("توجد قناة بهذا الاسم بالفعل");
    const ch = await this.prisma.channel.create({
      data: {
        name: dto.name, purpose: dto.purpose, color: dto.color, createdBy: actor.sub,
        members: { create: { userId: actor.sub } },
      },
    });
    await this.audit.write({ userId: actor.sub, actorName: actor.name, action: "إنشاء قناة", details: ch.name, severity: Severity.INFO });
    return ch;
  }

  /** Join/leave toggle — patients may only join open channels; creators cannot leave */
  async toggle(id: string, user: JwtPayload) {
    const ch = await this.prisma.channel.findUnique({ where: { id } });
    if (!ch) throw new NotFoundException("القناة غير موجودة");
    const membership = await this.prisma.channelMember.findUnique({
      where: { channelId_userId: { channelId: id, userId: user.sub } },
    });
    if (membership) {
      if (ch.createdBy === user.sub) throw new ForbiddenException("لا يمكنك مغادرة قناة أنشأتها");
      await this.prisma.channelMember.delete({ where: { channelId_userId: { channelId: id, userId: user.sub } } });
    } else {
      if (user.role === Role.PATIENT && !ch.open) throw new ForbiddenException("هذه القناة مخصصة للطاقم الطبي");
      await this.prisma.channelMember.create({ data: { channelId: id, userId: user.sub } });
    }
    return { ok: true };
  }

  private async assertMember(channelId: string, userId: string) {
    const m = await this.prisma.channelMember.findUnique({
      where: { channelId_userId: { channelId, userId } },
    });
    if (!m) throw new ForbiddenException("انضم للقناة قبل قراءتها");
    return m;
  }

  async messages(id: string, user: JwtPayload) {
    const member = await this.assertMember(id, user.sub);
    const [list] = await this.prisma.$transaction([
      this.prisma.channelMessage.findMany({ where: { channelId: id }, orderBy: { at: "asc" } }),
      this.prisma.channelMember.update({
        where: { channelId_userId: { channelId: id, userId: user.sub } },
        data: { lastReadAt: new Date() },
      }),
    ]);
    void member;
    return list;
  }

  async send(id: string, dto: ChannelMessageDto, user: JwtPayload) {
    await this.assertMember(id, user.sub);
    const msg = await this.prisma.channelMessage.create({
      data: { channelId: id, senderId: user.sub, text: dto.text },
    });
    const ch = await this.prisma.channel.findUnique({ where: { id }, include: { members: true } });
    for (const m of ch?.members ?? []) {
      if (m.userId === user.sub) continue;
      await this.prisma.notification.create({
        data: {
          userId: m.userId, kind: "message",
          text: `رسالة في «${ch?.name}»: ${dto.text.slice(0, 40)}${dto.text.length > 40 ? "…" : ""}`,
        },
      });
      this.gateway.emitToUser(m.userId, "channel:new", { channelId: id, message: msg });
    }
    return msg;
  }
}

/* ================= controller ================= */

@Controller("channels")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class ChannelsController {
  constructor(private service: ChannelsService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.service.list(user);
  }

  @Post()
  @Roles(Role.DOCTOR, Role.ADMIN)
  create(@Body() dto: CreateChannelDto, @CurrentUser() user: JwtPayload) {
    return this.service.create(dto, user);
  }

  @Post(":id/toggle")
  toggle(@Param("id") id: string, @CurrentUser() user: JwtPayload) {
    return this.service.toggle(id, user);
  }

  @Get(":id/messages")
  messages(@Param("id") id: string, @CurrentUser() user: JwtPayload) {
    return this.service.messages(id, user);
  }

  @Post(":id/messages")
  send(@Param("id") id: string, @Body() dto: ChannelMessageDto, @CurrentUser() user: JwtPayload) {
    return this.service.send(id, dto, user);
  }
}
