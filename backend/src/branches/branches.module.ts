import { Module } from "@nestjs/common";
import { BranchesController, BranchesService } from "./branches";
import { AuditService, PrismaService } from "../common";

@Module({
  controllers: [BranchesController],
  providers: [BranchesService, PrismaService, AuditService],
})
export class BranchesModule {}
