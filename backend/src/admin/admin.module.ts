import { Module } from "@nestjs/common";
import {
  AuditController, ExportController, NotificationsController,
  SettingsController, StaffController, StatsController, UsersController,
} from "./admin";
import { AuditService, PrismaService } from "../common";

@Module({
  controllers: [StaffController, UsersController, SettingsController, StatsController, AuditController, NotificationsController, ExportController],
  providers: [PrismaService, AuditService],
})
export class AdminModule {}
