@echo off
rem ============================================================
rem Nabd — one-command local bootstrap (Windows)
rem ============================================================
cd /d %~dp0

echo [1/5] Starting PostgreSQL + Redis...
docker compose up -d db redis
timeout /t 4 /nobreak >nul

echo [2/5] Installing dependencies...
if not exist node_modules npm install

echo [3/5] Preparing environment...
if not exist .env copy .env.example .env
npx prisma generate
npx prisma migrate dev --name init

echo [4/5] Seeding demo data...
npm run prisma:seed

echo [5/5] Starting NestJS dev server on :3001 ...
echo Accounts: doctor / patient / reception  (password: 123456)
npm run start:dev
