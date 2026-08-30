/**
 * Nabd — Authentication: controller · service · JWT strategy · guard · DTOs
 * Hard login: argon2id verification, progressive lockout, throttling,
 * hashed rotating refresh tokens with reuse detection, TOTP 2FA, audit trail.
 */
import {
  Body, Controller, ForbiddenException, Get, HttpCode, Post, Req,
  UnauthorizedException, UseGuards,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { AuthGuard, PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { Severity, User } from "@prisma/client";
import { IsOptional, IsString, Length, MinLength } from "class-validator";
import { createHash, randomBytes } from "crypto";
import { TOTP, Secret } from "otpauth";
import type { Request } from "express";
import {
  AuditService, CurrentUser, IS_PUBLIC_KEY, JwtPayload, Public, Roles,
  PrismaService,
} from "../common";
import { Reflector } from "@nestjs/core";
import { Role } from "@prisma/client";

/* ================= DTOs ================= */

export class LoginDto {
  @IsString() @MinLength(3) username!: string;
  @IsString() @MinLength(6) password!: string;
  @IsOptional() @IsString() @Length(6, 6) totp?: string;
}

export class RefreshDto {
  @IsString() refreshToken!: string;
}

export class TotpVerifyDto {
  @IsString() @Length(6, 6) code!: string;
}

/* ================= strategy + guard ================= */

export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: process.env.JWT_ACCESS_SECRET ?? "dev-only-secret-change-me",
    });
  }

  async validate(payload: JwtPayload): Promise<JwtPayload> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { active: true, role: true },
    });
    if (!user?.active) throw new UnauthorizedException("الحساب موقوف");
    return payload;
  }
}

export class JwtAuthGuard extends AuthGuard("jwt") {
  constructor(private reflector: Reflector) {
    super();
  }
  canActivate(context: import("@nestjs/common").ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    return super.canActivate(context);
  }
}

/* ================= service ================= */

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private config: ConfigService,
    private audit: AuditService,
  ) {}

  private get accessSecret() { return this.config.get<string>("JWT_ACCESS_SECRET")!; }
  private get refreshSecret() { return this.config.get<string>("JWT_REFRESH_SECRET")!; }
  private get maxAttempts() { return Number(this.config.get("LOGIN_MAX_ATTEMPTS") ?? 5); }
  private get lockSeconds() { return Number(this.config.get("LOGIN_LOCK_SECONDS") ?? 900); }

  private publicUser(u: User) {
    return {
      id: u.id, username: u.username, name: u.name, role: u.role,
      specialty: u.specialty, color: u.color, twoFAEnabled: u.twoFAEnabled,
    };
  }

  private issuePair(u: User, device?: string, ip?: string) {
    const access = this.jwt.sign(
      { sub: u.id, role: u.role, username: u.username, name: u.name },
      { secret: this.accessSecret, expiresIn: this.config.get("JWT_ACCESS_TTL") ?? "15m" },
    );
    const refresh = this.jwt.sign(
      { sub: u.id, jti: randomBytes(16).toString("hex") },
      { secret: this.refreshSecret, expiresIn: this.config.get("JWT_REFRESH_TTL") ?? "14d" },
    );
    void this.prisma.refreshToken.create({
      data: {
        tokenHash: sha256(refresh), userId: u.id, device, ip,
        expiresAt: new Date(Date.now() + 14 * 24 * 3600_000),
      },
    });
    return { accessToken: access, refreshToken: refresh };
  }

  async login(dto: LoginDto, req: Request) {
    const ip = req.ip, ua = req.headers["user-agent"]?.slice(0, 120);
    const user = await this.prisma.user.findUnique({ where: { username: dto.username } });

    if (!user) {
      await this.audit.write({ actorName: dto.username, action: "محاولة دخول فاشلة", details: "اسم مستخدم غير موجود", severity: Severity.WARNING, ip, userAgent: ua });
      throw new UnauthorizedException("بيانات الدخول غير صحيحة");
    }
    if (!user.active) {
      await this.audit.write({ userId: user.id, actorName: user.name, action: "محاولة دخول لحساب موقوف", severity: Severity.WARNING, ip, userAgent: ua });
      throw new ForbiddenException("هذا الحساب موقوف — تواصل مع الإدارة");
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
      throw new ForbiddenException(`الحساب مقفل مؤقتًا — حاول بعد ${mins} دقيقة`);
    }

    // argon2id — timing-safe by design
    const { verify } = await import("argon2");
    const ok = await verify(user.passwordHash, dto.password);
    if (!ok) {
      const fails = user.failedLogins + 1;
      const lock = fails >= this.maxAttempts
        ? new Date(Date.now() + this.lockSeconds * 2 ** (fails - this.maxAttempts) * 1000)
        : null;
      await this.prisma.user.update({ where: { id: user.id }, data: { failedLogins: fails, lockedUntil: lock } });
      await this.audit.write({
        userId: user.id, actorName: user.name, action: "محاولة دخول فاشلة",
        details: lock ? `قفل تصاعدي حتى ${lock.toISOString()}` : `المحاولة ${fails} من ${this.maxAttempts}`,
        severity: fails >= this.maxAttempts ? Severity.CRITICAL : Severity.WARNING, ip, userAgent: ua,
      });
      throw new UnauthorizedException(lock ? "تم قفل الحساب مؤقتًا بعد محاولات متكررة" : "بيانات الدخول غير صحيحة");
    }

    // TOTP gate
    if (user.twoFAEnabled) {
      if (!dto.totp) throw new UnauthorizedException({ needsTotp: true, message: "أدخل رمز التحقق الثنائي" });
      const totp = new TOTP({ secret: Secret.fromBase32(user.twoFASecret!), issuer: "Nabd", label: user.username });
      if (!totp.validate({ token: dto.totp, window: 1 })) {
        await this.audit.write({ userId: user.id, actorName: user.name, action: "رمز 2FA خاطئ", severity: Severity.WARNING, ip, userAgent: ua });
        throw new UnauthorizedException("رمز التحقق غير صحيح");
      }
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
    await this.audit.write({ userId: user.id, actorName: user.name, action: "تسجيل دخول ناجح", details: ua, severity: Severity.INFO, ip, userAgent: ua });

    return { ...this.issuePair(user, ua, ip), user: this.publicUser(user) };
  }

  /** Rotation + reuse detection: a replayed revoked token kills the whole family */
  async refresh(dto: RefreshDto, req: Request) {
    const tokenHash = sha256(dto.refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (!stored || stored.expiresAt < new Date()) throw new UnauthorizedException("انتهت الجلسة — سجّل الدخول مجددًا");

    if (stored.revokedAt) {
      await this.prisma.refreshToken.updateMany({ where: { userId: stored.userId }, data: { revokedAt: new Date() } });
      await this.audit.write({ userId: stored.userId, actorName: stored.user.name, action: "رصد إعادة استخدام رمز تحديث", details: "أُلغيت جميع جلسات المستخدم احترازيًا", severity: Severity.CRITICAL, ip: req.ip });
      throw new UnauthorizedException("رُصد نشاط غير طبيعي — أُلغيت جميع الجلسات");
    }

    await this.prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
    return { ...this.issuePair(stored.user, stored.device ?? undefined, req.ip), user: this.publicUser(stored.user) };
  }

  async logout(payload: JwtPayload, req: Request) {
    const header = req.headers.authorization?.replace("Bearer ", "") ?? "";
    void header;
    await this.prisma.refreshToken.updateMany({ where: { userId: payload.sub }, data: { revokedAt: new Date() } });
    await this.audit.write({ userId: payload.sub, actorName: payload.name, action: "تسجيل خروج", severity: Severity.INFO, ip: req.ip });
    return { ok: true };
  }

  async me(payload: JwtPayload) {
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw new UnauthorizedException();
    return this.publicUser(user);
  }

  async setup2FA(payload: JwtPayload) {
    const secret = new Secret({ size: 20 });
    await this.prisma.user.update({ where: { id: payload.sub }, data: { twoFASecret: secret.base32 } });
    const totp = new TOTP({ secret, issuer: "Nabd", label: payload.username });
    return { secret: secret.base32, uri: totp.toString() };
  }

  async verify2FA(payload: JwtPayload, dto: TotpVerifyDto) {
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user?.twoFASecret) throw new ForbiddenException("ابدأ بإعداد 2FA أولًا");
    const totp = new TOTP({ secret: Secret.fromBase32(user.twoFASecret), issuer: "Nabd", label: user.username });
    if (!totp.validate({ token: dto.code, window: 1 })) throw new UnauthorizedException("رمز غير صحيح");
    await this.prisma.user.update({ where: { id: payload.sub }, data: { twoFAEnabled: true } });
    await this.audit.write({ userId: user.id, actorName: user.name, action: "تفعيل التحقق الثنائي", severity: Severity.INFO });
    return { enabled: true };
  }
}

/* ================= controller ================= */

@Controller("auth")
@UseGuards(JwtAuthGuard)
export class AuthController {
  constructor(private auth: AuthService) {}

  @Public()
  @Post("login")
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } }) // 5 attempts / minute / IP
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.auth.login(dto, req);
  }

  @Public()
  @Post("refresh")
  @HttpCode(200)
  refresh(@Body() dto: RefreshDto, @Req() req: Request) {
    return this.auth.refresh(dto, req);
  }

  @Post("logout")
  @HttpCode(200)
  logout(@CurrentUser() user: JwtPayload, @Req() req: Request) {
    return this.auth.logout(user, req);
  }

  @Get("me")
  me(@CurrentUser() user: JwtPayload) {
    return this.auth.me(user);
  }

  @Post("2fa/setup")
  @Roles(Role.DOCTOR, Role.ADMIN)
  setup2FA(@CurrentUser() user: JwtPayload) {
    return this.auth.setup2FA(user);
  }

  @Post("2fa/verify")
  @Roles(Role.DOCTOR, Role.ADMIN)
  verify2FA(@CurrentUser() user: JwtPayload, @Body() dto: TotpVerifyDto) {
    return this.auth.verify2FA(user, dto);
  }
}
