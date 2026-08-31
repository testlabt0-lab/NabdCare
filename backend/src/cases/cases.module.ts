import { Module } from "@nestjs/common";
import { CasesController, CasesService } from "./cases";
import { AuditService, PrismaService } from "../common";

@Module({
  controllers: [CasesController],
  providers: [CasesService, PrismaService, AuditService],
})
export class CasesModule {}
