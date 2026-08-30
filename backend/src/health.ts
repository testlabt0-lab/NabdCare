import { Controller, Get, Module } from "@nestjs/common";
import { PrismaService } from "./common";

@Controller("health")
export class HealthController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async check() {
    let db = "up";
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      db = "down";
    }
    return { ok: db === "up", service: "nabd-api", db, time: new Date().toISOString() };
  }
}

@Module({ controllers: [HealthController], providers: [PrismaService] })
export class HealthModule {}
