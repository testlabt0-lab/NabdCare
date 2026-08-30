import { Module } from "@nestjs/common";
import {
  AuditController, ExportController, NotificationsController,
  SettingsController, UsersController,
} from "./admin";
import { AuditService, PrismaService } from "../common";

@Module({
  controllers: [UsersController, SettingsController, AuditController, NotificationsController, ExportController],
  providers: [PrismaService, AuditService],
})
export class AdminModule {}
