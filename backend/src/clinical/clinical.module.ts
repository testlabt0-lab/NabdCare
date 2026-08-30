import { Module } from "@nestjs/common";
import {
  InteractionsController, InteractionsService,
  PrescriptionsController, PrescriptionsService,
  RecordsController, RecordsService,
} from "./clinical";
import { AuditService, PrismaService } from "../common";

@Module({
  controllers: [RecordsController, PrescriptionsController, InteractionsController],
  providers: [RecordsService, PrescriptionsService, InteractionsService, PrismaService, AuditService],
})
export class ClinicalModule {}
