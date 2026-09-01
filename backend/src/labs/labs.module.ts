import { Module } from "@nestjs/common";
import { LabsController, LabsService } from "./labs";
import { AuditService, PrismaService } from "../common";

@Module({
  controllers: [LabsController],
  providers: [LabsService, PrismaService, AuditService],
})
export class LabsModule {}
