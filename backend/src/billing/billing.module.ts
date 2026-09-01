import { Module } from "@nestjs/common";
import {
  InvoicesController, InvoicesService,
  ReferralsController, ReferralsService,
  InventoryController, InventoryService,
} from "./billing";
import { AuditService, PrismaService } from "../common";

@Module({
  controllers: [InvoicesController, ReferralsController, InventoryController],
  providers: [InvoicesService, ReferralsService, InventoryService, PrismaService, AuditService],
})
export class BillingModule {}
