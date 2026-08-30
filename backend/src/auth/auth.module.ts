import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { AuthController, AuthService, JwtStrategy } from "./auth";
import { AuditService, PrismaService } from "../common";

@Module({
  imports: [PassportModule, JwtModule.register({})],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, PrismaService, AuditService],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
