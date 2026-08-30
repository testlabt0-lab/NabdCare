import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import helmet from "helmet";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Security baseline
  app.use(helmet());
  app.enableCors({
    origin: (process.env.CORS_ORIGIN ?? "http://localhost:5173").split(","),
    credentials: true,
  });

  // All REST routes under /api/v1 — matches the frontend base URL
  app.setGlobalPrefix("api/v1");

  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true }),
  );

  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
  console.log(`✔ Nabd API  →  http://localhost:${port}/api/v1  (health: /api/v1/health)`);
}
void bootstrap();
