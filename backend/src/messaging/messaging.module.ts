import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { ConversationsController, MessagesGateway, MessagingService } from "./messaging";
import { AuditService, PrismaService } from "../common";

@Module({
  imports: [AuthModule], // JwtService for socket handshake verification
  controllers: [ConversationsController],
  providers: [MessagingService, MessagesGateway, PrismaService, AuditService],
  exports: [MessagesGateway],
})
export class MessagingModule {}
