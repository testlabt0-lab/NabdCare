import { Module } from "@nestjs/common";
import { MessagingModule } from "../messaging/messaging.module";
import { ChannelsController, ChannelsService } from "./channels";
import { AuditService, PrismaService } from "../common";

@Module({
  imports: [MessagingModule], // MessagesGateway for realtime fan-out
  controllers: [ChannelsController],
  providers: [ChannelsService, PrismaService, AuditService],
})
export class ChannelsModule {}
