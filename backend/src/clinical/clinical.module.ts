import { Module } from "@nestjs/common";
import { PrescriptionsController, PrescriptionsService, RecordsController, RecordsService } from "./clinical";
import { AuditService, PrismaService } from "../common";

@Module({
  controllers: [RecordsController, PrescriptionsController],
  providers: [RecordsService, PrescriptionsService, PrismaService, AuditService],
})
export class ClinicalModule {}
