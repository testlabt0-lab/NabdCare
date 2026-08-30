import { Module } from "@nestjs/common";
import { PatientsController, PatientsService } from "./patients";
import { AuditService, PrismaService } from "../common";

@Module({
  controllers: [PatientsController],
  providers: [PatientsService, PrismaService, AuditService],
  exports: [PatientsService],
})
export class PatientsModule {}
