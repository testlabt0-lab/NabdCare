import { Module } from "@nestjs/common";
import { AppointmentsController, AppointmentsService } from "./appointments";
import { AuditService, PrismaService } from "../common";

@Module({
  controllers: [AppointmentsController],
  providers: [AppointmentsService, PrismaService, AuditService],
  exports: [AppointmentsService],
})
export class AppointmentsModule {}
