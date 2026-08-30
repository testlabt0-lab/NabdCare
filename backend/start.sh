#!/usr/bin/env bash
# ============================================================
# Nabd — one-command local bootstrap (macOS / Linux)
#   ./start.sh
# Starts PostgreSQL + Redis, prepares secrets, migrates, seeds,
# then runs the NestJS dev server on :3001
# ============================================================
set -e
cd "$(dirname "$0")"

echo "▶ فحص Docker…"
command -v docker >/dev/null 2>&1 || { echo "✗ Docker غير مثبت — ثبّته من docker.com أولًا"; exit 1; }

echo "▶ تشغيل PostgreSQL + Redis…"
docker compose up -d db redis

echo "▶ انتظار جاهزية قاعدة البيانات…"
for i in $(seq 1 30); do
  docker compose exec -T db pg_isready -U nabd >/dev/null 2>&1 && break
  sleep 1
done
docker compose exec -T db pg_isready -U nabd >/dev/null 2>&1 || { echo "✗ تعذّر الوصول إلى قاعدة البيانات"; exit 1; }
echo "✔ قاعدة البيانات جاهزة"

[ -d node_modules ] || npm install

# ---- secrets: generate real random keys on first run ----
if [ ! -f .env ]; then
  cp .env.example .env
  A=$(openssl rand -hex 32); R=$(openssl rand -hex 32); P=$(openssl rand -hex 32)
  sed -e "s/^JWT_ACCESS_SECRET=.*/JWT_ACCESS_SECRET=$A/" \
      -e "s/^JWT_REFRESH_SECRET=.*/JWT_REFRESH_SECRET=$R/" \
      -e "s/^PHI_ENCRYPTION_KEY=.*/PHI_ENCRYPTION_KEY=$P/" .env > .env.tmp
  mv .env.tmp .env
  echo "✔ أُنشئ ملف .env بأسرار عشوائية (JWT + تشفير PHI)"
fi

echo "▶ توليد عميل Prisma وتطبيق الهجرات…"
npx prisma generate
npx prisma migrate dev --name init

# ---- seed only when the database is empty ----
COUNT=$(docker compose exec -T db psql -U nabd -d nabd -tAc 'SELECT COUNT(*) FROM "User"' 2>/dev/null || echo "0")
if [ "$COUNT" = "0" ]; then
  echo "▶ بذر البيانات التجريبية…"
  npm run prisma:seed
else
  echo "✔ البيانات موجودة مسبقًا — تخطي البذر"
fi

echo ""
echo "============================================================"
echo "  Nabd API  →  http://localhost:3001/api/v1"
echo "  Adminer   →  http://localhost:8080  (إن شغّلته: compose up -d)"
echo "  الحسابات  : doctor / patient / reception — كلمة المرور 123456"
echo "  افتح الواجهة الآن: سيتحول المؤشر تلقائيًا إلى «الخادم: متصل»"
echo "============================================================"
npm run start:dev
