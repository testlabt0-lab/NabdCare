import { Module } from "@nestjs/common";
import { HealthStatesController, HealthStatesService } from "./healthstates";
import { AuditService, PrismaService } from "../common";

@Module({
  controllers: [HealthStatesController],
  providers: [HealthStatesService, PrismaService, AuditService],
})
export class HealthStatesModule {}
