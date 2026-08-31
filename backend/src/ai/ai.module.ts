import { Module } from "@nestjs/common";
import { AiController, AiService } from "./ai";
import { AuditService, PrismaService } from "../common";

@Module({
  controllers: [AiController],
  providers: [AiService, PrismaService, AuditService],
})
export class AiModule {}
