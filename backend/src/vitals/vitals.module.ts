import { Module } from "@nestjs/common";
import { VitalsController, VitalsService } from "./vitals";
import { AuditService, PrismaService } from "../common";

@Module({
  controllers: [VitalsController],
  providers: [VitalsService, PrismaService, AuditService],
})
export class VitalsModule {}
