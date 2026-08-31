import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AuthModule } from "./auth/auth.module";
import { PatientsModule } from "./patients/patients.module";
import { AppointmentsModule } from "./appointments/appointments.module";
import { ClinicalModule } from "./clinical/clinical.module";
import { MessagingModule } from "./messaging/messaging.module";
import { AdminModule } from "./admin/admin.module";
import { VitalsModule } from "./vitals/vitals.module";
import { HealthModule } from "./health";
import { InsightsModule } from "./insights/insights.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),

    // Global API rate limit — tightened further per-route (login: 5/min)
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),

    AuthModule,
    PatientsModule,
    AppointmentsModule,
    ClinicalModule,
    MessagingModule,
    VitalsModule,
    AdminModule,
    HealthModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
