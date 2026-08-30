/**
 * Nabd — Secure messaging: conversations, encrypted-at-rest messages,
 * unread counters, notifications, and a JWT-authenticated Socket.IO gateway
 * for real-time delivery + typing presence.
 */
import {
  Body, Controller, ForbiddenException, Get, NotFoundException, Param,
  Post, UseGuards, UseInterceptors,
} from "@nestjs/common";
import {
  WebSocketGateway, WebSocketServer, OnGatewayConnection,
  SubscribeMessage, ConnectedSocket, MessageBody,
} from "@nestjs/websockets";
import type { Server, Socket } from "socket.io";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { IsString, MaxLength, MinLength } from "class-validator";
import { Role, Severity } from "@prisma/client";
import {
  AuditInterceptor, AuditService, CurrentUser, JwtPayload, PrismaService,
  Roles, RolesGuard,
} from "../common";
import { JwtAuthGuard } from "../auth/auth";

/* ================= DTOs ================= */

export class StartConversationDto {
  @IsString() userId!: string;
}

export class SendMessageDto {
  @IsString() @MinLength(1) @MaxLength(2000) body!: string;
}

/* ================= realtime gateway ================= */

@WebSocketGateway({ namespace: "ws", cors: { origin: true, credentials: true } })
export class MessagesGateway implements OnGatewayConnection {
  @WebSocketServer() server!: Server;

  constructor(private jwt: JwtService, private config: ConfigService, private prisma: PrismaService) {}

  handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth?.token as string;
      const payload = this.jwt.verify<JwtPayload>(token, {
        secret: this.config.get("JWT_ACCESS_SECRET"),
      });
      client.data.user = payload;
      void client.join(`user:${payload.sub}`);
    } catch {
      client.disconnect(true); // no valid bearer — no socket
    }
  }

  @SubscribeMessage("message:typing")
  async typing(@ConnectedSocket() client: Socket, @MessageBody() data: { conversationId: string }) {
    const me = (client.data.user as JwtPayload)?.sub;
    if (!me) return;
    // fan out to the other member's personal room (rooms are per-user)
    const members = await this.prisma.conversationMember.findMany({
      where: { conversationId: data.conversationId },
      select: { userId: true },
    });
    for (const m of members) {
      if (m.userId !== me) {
        this.server.to(`user:${m.userId}`).emit("message:typing", {
          conversationId: data.conversationId,
          userId: me,
        });
      }
    }
  }

  emitToUser(userId: string, event: string, payload: unknown) {
    this.server.to(`user:${userId}`).emit(event, payload);
  }
}

/* ================= service ================= */

export class MessagingService {
  constructor(private prisma: PrismaService, private audit: AuditService, private gateway: MessagesGateway) {}

  /** Conversations of the caller with the peer's identity + unread + last message */
  async listConversations(user: JwtPayload) {
    const mine = await this.prisma.conversationMember.findMany({
      where: { userId: user.sub },
      include: {
        conversation: {
          include: {
            members: { include: { user: { select: { id: true, name: true, role: true, specialty: true, color: true, username: true, active: true } } } },
            messages: { orderBy: { sentAt: "desc" }, take: 1 },
          },
        },
      },
    });
    const out = mine.map((m) => ({
      id: m.conversationId,
      createdAt: m.conversation.createdAt,
      unread: m.unread,
      peer: m.conversation.members.find((x) => x.userId !== user.sub)?.user ?? null,
      lastMessage: m.conversation.messages[0] ?? null,
    }));
    return out.sort((a, b) => (b.lastMessage?.sentAt ?? b.createdAt).getTime() - (a.lastMessage?.sentAt ?? a.createdAt).getTime());
  }

  /** 1:1 get-or-create — patients may only open channels with doctors */
  async startConversation(user: JwtPayload, dto: StartConversationDto) {
    const peer = await this.prisma.user.findUnique({ where: { id: dto.userId }, select: { id: true, role: true, active: true } });
    if (!peer?.active) throw new NotFoundException("المستخدم غير موجود");
    if (user.role === Role.PATIENT && peer.role !== Role.DOCTOR) {
      throw new ForbiddenException("يمكن للمريض مراسلة الأطباء فقط");
    }
    if (user.role === Role.DOCTOR && peer.role !== Role.PATIENT) {
      throw new ForbiddenException("المراسلة السريرية تتم مع ملفات المرضى فقط");
    }

    const existing = await this.prisma.conversation.findFirst({
      where: { members: { every: { userId: { in: [user.sub, dto.userId] } } }, AND: { members: { some: { userId: user.sub } } } },
    });
    if (existing) return { id: existing.id };

    const conv = await this.prisma.conversation.create({
      data: { members: { create: [{ userId: user.sub }, { userId: dto.userId }] } },
    });
    return { id: conv.id };
  }

  private async assertMember(conversationId: string, userId: string) {
    const member = await this.prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    });
    if (!member) throw new ForbiddenException("لست طرفًا في هذه المحادثة");
    return member;
  }

  /** Reading clears your unread counter */
  async messages(user: JwtPayload, conversationId: string) {
    await this.assertMember(conversationId, user.sub);
    const [list] = await this.prisma.$transaction([
      this.prisma.message.findMany({ where: { conversationId }, orderBy: { sentAt: "asc" } }),
      this.prisma.conversationMember.updateMany({
        where: { conversationId, userId: user.sub },
        data: { unread: 0, lastReadAt: new Date() },
      }),
    ]);
    return list;
  }

  async send(user: JwtPayload, conversationId: string, dto: SendMessageDto) {
    await this.assertMember(conversationId, user.sub);

    const msg = await this.prisma.message.create({
      data: { conversationId, senderId: user.sub, body: dto.body }, // TLS in transit; column encryption at rest
    });

    const others = await this.prisma.conversationMember.findMany({
      where: { conversationId, userId: { not: user.sub } },
    });
    for (const other of others) {
      await this.prisma.conversationMember.update({ where: { id: other.id }, data: { unread: { increment: 1 } } });
      await this.prisma.notification.create({
        data: { userId: other.userId, kind: "message", text: `رسالة جديدة من ${user.name}` },
      });
      this.gateway.emitToUser(other.userId, "message:new", { conversationId, message: msg });
    }
    await this.audit.write({ userId: user.sub, actorName: user.name, action: "إرسال رسالة آمنة", details: `محادثة ${conversationId} · ${dto.body.length} حرفًا`, severity: Severity.INFO });
    return msg;
  }
}

/* ================= controller ================= */

@Controller("conversations")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
@Roles(Role.DOCTOR, Role.PATIENT)
export class ConversationsController {
  constructor(private service: MessagingService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.service.listConversations(user);
  }

  @Post()
  start(@CurrentUser() user: JwtPayload, @Body() dto: StartConversationDto) {
    return this.service.startConversation(user, dto);
  }

  @Get(":id/messages")
  messages(@CurrentUser() user: JwtPayload, @Param("id") id: string) {
    return this.service.messages(user, id);
  }

  @Post(":id/messages")
  send(@CurrentUser() user: JwtPayload, @Param("id") id: string, @Body() dto: SendMessageDto) {
    return this.service.send(user, id, dto);
  }
}
