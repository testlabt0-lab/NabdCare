/**
 * Nabd — database seed
 * Run: npm run prisma:seed  (after prisma migrate)
 * Demo credentials share the password: 123456 (argon2id-hashed at runtime)
 */
import { PrismaClient, Role, Gender, ApptStatus } from "@prisma/client";
import * as argon2 from "argon2";

const prisma = new PrismaClient();

const day = (offset: number) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d;
};

async function main() {
  const pw = await argon2.hash("123456", { type: argon2.argon2id });

  // ---------- users ----------
  const admin = await prisma.user.upsert({
    where: { username: "reception" },
    update: {},
    create: { username: "reception", passwordHash: pw, name: "ليلى الحسن", role: Role.ADMIN, color: "#2f7fa3", twoFAEnabled: false },
  });
  const doc1 = await prisma.user.upsert({
    where: { username: "doctor" },
    update: {},
    create: { username: "doctor", passwordHash: pw, name: "د. أحمد المصري", role: Role.DOCTOR, specialty: "أمراض القلب", color: "#14654c", twoFAEnabled: false },
  });
  const doc2 = await prisma.user.upsert({
    where: { username: "sarah" },
    update: {},
    create: { username: "sarah", passwordHash: pw, name: "د. سارة الخطيب", role: Role.DOCTOR, specialty: "طب الأطفال", color: "#a83c5b" },
  });
  const patUser = await prisma.user.upsert({
    where: { username: "patient" },
    update: {},
    create: { username: "patient", passwordHash: pw, name: "مريم عبدالله السالم", role: Role.PATIENT, color: "#7a4fa3" },
  });
  void admin; void doc2;

  // ---------- patients ----------
  const p1 = await prisma.patient.upsert({
    where: { userId: patUser.id },
    update: {},
    create: {
      userId: patUser.id, name: "مريم عبدالله السالم", gender: Gender.FEMALE, birthDate: new Date("1991-04-12"),
      phone: "0551234567", city: "الرياض", bloodType: "A+", insurance: "تأمين صحي — فئة أ",
      chronic: ["ارتفاع ضغط الدم"], allergies: ["البنسلين"], notes: "تفضل التواصل عبر الرسائل قبل الزيارة.",
    },
  });
  const p2 = await prisma.patient.create({
    data: {
      name: "محمد سعد الغامدي", gender: Gender.MALE, birthDate: new Date("1979-08-03"), phone: "0559871122",
      city: "جدة", bloodType: "O-", chronic: ["سكري النوع الثاني", "ارتفاع ضغط الدم"],
    },
  });
  const p3 = await prisma.patient.create({
    data: {
      name: "عبدالله ناصر القحطاني", gender: Gender.MALE, birthDate: new Date("1966-11-30"), phone: "0503339001",
      city: "الرياض", bloodType: "A-", chronic: ["قصور الشريان التاجي"], notes: "يستخدم مسيل دم — يُمنع إيقافه دون استشارة.",
    },
  });

  // ---------- appointments ----------
  await prisma.appointment.createMany({
    data: [
      { patientId: p3.id, doctorId: doc1.id, date: day(0), time: "09:00", type: "متابعة دورية", status: ApptStatus.COMPLETED },
      { patientId: p1.id, doctorId: doc1.id, date: day(0), time: "10:30", type: "متابعة دورية", status: ApptStatus.IN_PROGRESS },
      { patientId: p2.id, doctorId: doc1.id, date: day(0), time: "13:30", type: "مراجعة نتائج", status: ApptStatus.PENDING },
      { patientId: p2.id, doctorId: doc1.id, date: day(1), time: "09:30", type: "متابعة دورية", status: ApptStatus.CONFIRMED },
      { patientId: p1.id, doctorId: doc1.id, date: day(6), time: "10:30", type: "متابعة دورية", status: ApptStatus.CONFIRMED, notes: "قياس ضغط + تخطيط قلب." },
      { patientId: p3.id, doctorId: doc1.id, date: day(-3), time: "13:00", type: "فحص قلب", status: ApptStatus.COMPLETED },
    ],
  });

  // ---------- medical records ----------
  await prisma.medicalRecord.createMany({
    data: [
      { patientId: p1.id, doctorId: doc1.id, date: day(-6), type: "متابعة ضغط", symptoms: "صداع خفيف صباحي", diagnosis: "ضغط غير منضبط جزئيًا — تعديل الجرعة", bp: "142/92", hr: 78, temp: 36.8, weight: 68 },
      { patientId: p1.id, doctorId: doc1.id, date: day(-34), type: "متابعة ضغط", diagnosis: "ارتفاع ضغط — استجابة أولية", bp: "138/88", hr: 75 },
      { patientId: p3.id, doctorId: doc1.id, date: day(-1), type: "فحص قلب", symptoms: "نهجان عند صعود الدرج", diagnosis: "قصور تاجي مستقر", bp: "128/80", hr: 66, weight: 82 },
    ],
  });

  // ---------- prescriptions ----------
  await prisma.prescription.create({
    data: {
      patientId: p1.id, doctorId: doc1.id, diagnosis: "ارتفاع ضغط الدم — متابعة", notes: "مراقبة الضغط يوميًا وتسجيل القراءات.",
      items: {
        create: [
          { name: "أملوديبين", dose: "5 ملغ", frequency: "مرة واحدة صباحًا", duration: "30 يومًا" },
          { name: "أسبرين أطفال", dose: "81 ملغ", frequency: "مرة واحدة بعد الغداء", duration: "30 يومًا" },
        ],
      },
    },
  });

  // ---------- conversations (patient ↔ doctor) ----------
  const conv = await prisma.conversation.create({
    data: {
      members: { create: [{ userId: patUser.id }, { userId: doc1.id }] },
      messages: {
        create: [
          { senderId: patUser.id, body: "دكتور أحمد، قياس اليوم 135/88 قبل الدواء." },
          { senderId: doc1.id, body: "جيد جدًا مقارنة بالأسبوع الماضي. كمّلي على الجرعة الحالية وسجلي القياسات صباحًا ومساءً." },
        ],
      },
    },
  });
  void conv;

  // ---------- vitals readings (self-reported, last two weeks) ----------
  const vdt = (daysAgo: number, h: number) => {
    const x = new Date();
    x.setDate(x.getDate() - daysAgo);
    x.setHours(h, 0, 0, 0);
    return x;
  };
  await prisma.vitalReading.createMany({
    data: [
      { patientId: p1.id, bpSys: 152, bpDia: 96, hr: 84, weight: 71, recordedAt: vdt(13, 8), flagged: true, alertText: "ضغط مرتفع 152/96 — فوق النطاق الآمن" },
      { patientId: p1.id, bpSys: 146, bpDia: 92, hr: 78, weight: 70.5, recordedAt: vdt(11, 8) },
      { patientId: p1.id, bpSys: 141, bpDia: 89, hr: 79, weight: 70, recordedAt: vdt(9, 8) },
      { patientId: p1.id, bpSys: 135, bpDia: 86, hr: 77, weight: 69.5, recordedAt: vdt(5, 8) },
      { patientId: p1.id, bpSys: 131, bpDia: 84, hr: 72, weight: 69, recordedAt: vdt(3, 8) },
      { patientId: p1.id, bpSys: 127, bpDia: 82, hr: 72, weight: 68.5, recordedAt: vdt(0, 8) },
      { patientId: p2.id, bpSys: 134, bpDia: 86, hr: 70, weight: 91, glucose: 214, recordedAt: vdt(12, 7), flagged: true, alertText: "سكر 214 — مرتفع جدًا" },
      { patientId: p2.id, bpSys: 130, bpDia: 84, hr: 69, weight: 90, glucose: 168, recordedAt: vdt(8, 7) },
      { patientId: p2.id, bpSys: 129, bpDia: 83, hr: 70, weight: 89.5, glucose: 149, recordedAt: vdt(4, 7) },
      { patientId: p2.id, bpSys: 127, bpDia: 82, hr: 69, weight: 89, glucose: 138, recordedAt: vdt(0, 7) },
      { patientId: p3.id, bpSys: 128, bpDia: 80, hr: 64, weight: 82, recordedAt: vdt(4, 9) },
      { patientId: p3.id, bpSys: 127, bpDia: 80, hr: 65, weight: 81.5, recordedAt: vdt(0, 9) },
    ],
  });

  // ---------- branches (multi-location) ----------
  const b1 = await prisma.branch.upsert({
    where: { name: "الرياض — المقر الرئيسي" }, update: {},
    create: { name: "الرياض — المقر الرئيسي", city: "الرياض", manager: "ليلى الحسن", phone: "0114567890", color: "#14654c" },
  });
  const b2 = await prisma.branch.upsert({
    where: { name: "جدة — فرع الحمراء" }, update: {},
    create: { name: "جدة — فرع الحمراء", city: "جدة", manager: "سمير حداد", phone: "0126789012", color: "#2f7fa3" },
  });
  await prisma.branch.upsert({
    where: { name: "الدمام — فرع الشاطئ" }, update: {},
    create: { name: "الدمام — فرع الشاطئ", city: "الدمام", manager: "هدى السالم", phone: "0138765432", color: "#b3652e" },
  });
  // assign patients by city, mirror demo data
  const cityBranch: Record<string, string> = { الرياض: b1.id, جدة: b2.id };
  const allPatients = await prisma.patient.findMany();
  for (const p of allPatients) {
    await prisma.patient.update({ where: { id: p.id }, data: { branchId: cityBranch[p.city] ?? b1.id } });
  }

  // ---------- drug safety knowledge base ----------
  const DRUGS: Array<[string, string, string?]> = [
    ["أملوديبين", "Amlodipine"], ["أتورفاستاتين", "Atorvastatin"], ["أسبرين", "Aspirin", "أسبرين"],
    ["أسبرين أطفال", "Baby Aspirin", "أسبرين"], ["كلوبيدوغريل", "Clopidogrel"], ["وارفارين", "Warfarin"],
    ["ميتفورمين", "Metformin"], ["غليكلازيد", "Gliclazide"], ["ليفوثيروكسين", "Levothyroxine"],
    ["أوميبرازول", "Omeprazole"], ["أموكسيسيلين", "Amoxicillin", "بنسلين"], ["سيفترياكسون", "Ceftriaxone", "بنسلين"],
    ["إيبوبروفين", "Ibuprofen", "أسبرين"], ["ديكلوفيناك", "Diclofenac", "أسبرين"], ["باراسيتامول", "Paracetamol"],
    ["ميتوبرولول", "Metoprolol"], ["لوسارتان", "Losartan"], ["إنالابريل", "Enalapril"],
    ["سبيرونولاكتون", "Spironolactone"], ["فوروسيميد", "Furosemide"], ["سالبوتامول", "Salbutamol"],
    ["بوديزونيد", "Budesonide"], ["سيتريزين", "Cetirizine"], ["أميودارون", "Amiodarone"],
    ["ديغوكسين", "Digoxin"], ["سيبروفلوكساسين", "Ciprofloxacin"], ["أزيتروميسين", "Azithromycin"],
    ["كلاريثروميسين", "Clarithromycin"], ["ترامادول", "Tramadol"], ["سيرترالين", "Sertraline"],
  ];
  for (const [name, nameEn, allergyClass] of DRUGS) {
    await prisma.drug.upsert({ where: { name }, update: {}, create: { name, nameEn, allergyClass } });
  }

  const PAIRS: Array<[string, string, "SEVERE" | "MODERATE" | "MILD", string, string]> = [
    ["وارفارين", "أسبرين", "SEVERE", "تراكب مضاد للتخثر مع مضاد صفائح يضاعف خطر النزيف الهضمي والدماغي", "تجنب الجمع إلا بداعي طبي قاطع؛ أقل جرعة أسبرين مع مراقبة INR دوريًا"],
    ["وارفارين", "إيبوبروفين", "SEVERE", "NSAID يثبط الصفائح ويقرح المعدة ويرفع مستوى الوارفارين", "ممنوع الجمع — استخدم باراسيتامول كمسكن بديل"],
    ["وارفارين", "ديكلوفيناك", "SEVERE", "ارتفاع خطر النزيف مع تأثر وظائف الكلى", "ممنوع الجمع — راجع خطة تسكين الألم"],
    ["وارفارين", "أميودارون", "SEVERE", "أميودارون يثبط استقلاب الوارفارين فيرتفع INR بشدة", "خفض جرعة الوارفارين 30–50٪ ومراقبة INR أسبوعيًا"],
    ["أميودارون", "ديغوكسين", "SEVERE", "أميودارون يرفع مستوى الديغوكسين حتى الضعف (سمية رقمية)", "خفض جرعة الديغوكسين للنصف وقياس مستواه خلال أسبوع"],
    ["أميودارون", "سيبروفلوكساسين", "SEVERE", "إطالة مشتركة لفترة QT — خطر اضطراب نظم قاتل", "ممنوع الجمع — اختر مضادًا حيويًا آخر"],
    ["أميودارون", "أزيتروميسين", "SEVERE", "إطالة فترة QT تزداد بالتزامن", "تجنب الجمع؛ تخطيط قلب ومراقبة عند الضرورة القصوى"],
    ["سيرترالين", "ترامادول", "SEVERE", "تراكم سيروتونيني — خطر متلازمة السيروتونين", "ممنوع الجمع — استبدل المسكن أو مضاد الاكتئاب"],
    ["إنالابريل", "سبيرونولاكتون", "SEVERE", "احتباس بوتاسيوم مزدوج — فرط بوتاسيوم قد يوقف القلب", "تجنب الجمع أو جرعات منخفضة مع بوتاسيوم ووظائف كلى كل أسبوعين"],
    ["كلاريثروميسين", "ديغوكسين", "SEVERE", "تثبيط P-glycoprotein يرفع الديغوكسين لمستويات سامة", "تجنب الجمع أو قياس مستوى الديغوكسين وخفض جرعته"],
    ["كلوبيدوغريل", "أوميبرازول", "MODERATE", "أوميبرازول يثبط CYP2C19 فيقل تحويل كلوبيدوغريل لصورته الفعالة", "استبدل بمثبط مضخة آخر (بانتوبرازول) خاصة بعد الدعامات"],
    ["أسبرين", "إيبوبروفين", "MODERATE", "إيبوبروفين يزاحم الأسبرين على الصفائح فيفقد القلب حمايته", "فارق ساعتين بين الجرعتين (الأسبرين أولًا) أو استبدل المسكن"],
    ["غليكلازيد", "أسبرين", "MODERATE", "الأسبرين يزاحم ارتباط السلفونيل يوريا بالبروتين — هبوط سكر", "راقب سكر الدم ونبّه المريض لأعراض الهبوط"],
    ["كلاريثروميسين", "أتورفاستاتين", "MODERATE", "تثبيط CYP3A4 يرفع مستوى الستاتين — خطر انحلال عضلي", "أوقف الستاتين مؤقتًا خلال كورس المضاد أو استخدم أزيتروميسين"],
    ["سبيرونولاكتون", "لوسارتان", "MODERATE", "حاصر الأنجيوتنسين مع مدر حافظ للبوتاسيوم — فرط بوتاسيوم", "قياس البوتاسيوم ووظائف الكلى خلال أسبوع من البدء"],
    ["لوسارتان", "ديكلوفيناك", "MODERATE", "NSAID يقلل تأثير خافض الضغط ويؤذي الكلى", "راقب الضغط والكلى؛ استخدم باراسيتامول عند الإمكان"],
    ["فوروسيميد", "ديغوكسين", "MODERATE", "نقص البوتاسيوم يضاعف سمية الديغوكسين", "مكمل بوتاسيوم وقياس مستواه مع مراقبة علامات السمية"],
    ["ميتوبرولول", "أميودارون", "MODERATE", "تثبيط مشترك للعقدة الجيبية — بطء قلب وحصار أذيني بطيني", "تخطيط قلب عند البدء وضبط الجرعتين"],
    ["سالبوتامول", "ميتوبرولول", "MODERATE", "حاصر بيتا يعاكس موسّع القصبات", "فضّل حاصر بيتا انتقائيًا (بيسوبرولول) عند مرضى الربو"],
    ["باراسيتامول", "وارفارين", "MILD", "استخدام منتظم يرفع INR بشكل طفيف", "آمن للاستخدام القصير؛ راقب INR عند الاستخدام اليومي المتواصل"],
    ["ليفوثيروكسين", "أوميبرازول", "MILD", "خفض حموضة المعدة يقلل امتصاص الهرمون", "فارق 4 ساعات بين الجرعتين وقياس TSH بعد 6 أسابيع"],
  ];
  for (const [drugA, drugB, severity, mechanism, recommendation] of PAIRS) {
    const existing = await prisma.drugInteraction.findFirst({ where: { drugA, drugB } });
    if (!existing) await prisma.drugInteraction.create({ data: { drugA, drugB, severity, mechanism, recommendation } });
  }

  // ---------- branches (multi-location) ----------
  const b1 = await prisma.branch.upsert({ where: { name: "الرياض — المقر الرئيسي" }, update: {}, create: { name: "الرياض — المقر الرئيسي", city: "الرياض", manager: "ليلى الحسن", phone: "0114567890", color: "#14654c" } });
  const b2 = await prisma.branch.upsert({ where: { name: "جدة — فرع الحمراء" }, update: {}, create: { name: "جدة — فرع الحمراء", city: "جدة", manager: "سمير حداد", phone: "0126789012", color: "#2f7fa3" } });
  const b3 = await prisma.branch.upsert({ where: { name: "الدمام — فرع الشاطئ" }, update: {}, create: { name: "الدمام — فرع الشاطئ", city: "الدمام", manager: "رنا القصاب", phone: "0138901234", color: "#b3652e" } });

  await prisma.patient.update({ where: { id: p1.id }, data: { branchId: b1.id } });
  await prisma.patient.update({ where: { id: p2.id }, data: { branchId: b2.id } });
  await prisma.patient.update({ where: { id: p3.id }, data: { branchId: b1.id } });
  await prisma.user.update({ where: { id: doc1.id }, data: { branchIds: [b1.id, b2.id] } });
  // ---------- health states · channels · cases (idempotent guard) ----------
  if ((await prisma.channel.count()) === 0) {
    const mkState = (patientId: string, status: string, label: string, daysAgo: number, note?: string) =>
      prisma.healthState.create({ data: { patientId, status, label, note, byUserId: doc1.id, at: day(-daysAgo) } });
    await mkState(p1.id, "critical", "ضغط مرتفع غير منضبط", 13, "بدء تعديل الجرعة ومراقبة يومية");
    await mkState(p1.id, "deteriorating", "استجابة جزئية للعلاج", 9);
    await mkState(p1.id, "improving", "انخفاض تدريجي للقراءات", 5, "الالتزام ممتاز");
    await mkState(p1.id, "stable", "ضغط منضبط على أملوديبين 5 ملغ", 1, "الهدف أقل من 130/85");
    await mkState(p2.id, "deteriorating", "سكر صيامي فوق الهدف", 12, "مراجعة جرعة الغليكلازيد");
    await mkState(p2.id, "stable", "قريب من الهدف — HbA1c مطلوب", 0);

    const ch1 = await prisma.channel.create({
      data: {
        name: "فريق القلب", purpose: "تنسيق حالات القصور التاجي والضغط ومراجعة التخطيطات",
        color: "#14654c", createdBy: doc1.id,
        members: { create: [{ userId: doc1.id }, { userId: doc2.id }] },
      },
    });
    const ch2 = await prisma.channel.create({
      data: {
        name: "التثقيف الصحي", purpose: "نصائح موثوقة: ضغط، سكري، ربو الأطفال، تغذية",
        color: "#dfa32f", createdBy: admin.id, open: true,
        members: { create: [{ userId: admin.id }, { userId: patUser.id }] },
      },
    });
    await prisma.channelMessage.createMany({
      data: [
        { channelId: ch1.id, senderId: doc1.id, text: "القحطاني مستقر على الخطة الحالية — لا حاجة لقسطرة في الوقت الراهن." },
        { channelId: ch1.id, senderId: doc2.id, text: "مطلوب رأيكم في مريض السكري مع تنميل الأطراف — أرفعت التخطيط." },
        { channelId: ch2.id, senderId: admin.id, text: "ورشة تغذية مرضى السكري — الخميس ٥ مساءً، التسجيل من الاستقبال." },
      ],
    });

    await prisma.medicalCase.createMany({
      data: [
        { patientId: p1.id, title: "ضبط ضغط الدم", summary: "رفع أملوديبين إلى 5 ملغ مع قياسات منزلية يومية، وإعادة تقييم بعد 4 أسابيع.", priority: "urgent", status: "in-progress", doctorId: doc1.id, createdBy: doc1.id },
        { patientId: p2.id, title: "اعتلال أعصاب سكري", summary: "تنميل ليلي متزايد — بدء جابابنتين تدريجيًا + إحالة طب العيون.", priority: "critical", status: "open", doctorId: doc2.id, createdBy: doc2.id },
        { patientId: p2.id, title: "ضبط السكري — HbA1c", summary: "الوصول إلى 7.1 بعد تعديل الجرعة — سحب هيموغلوبين سكري جديد لتأكيد الاتجاه.", priority: "routine", status: "open", doctorId: doc2.id, createdBy: doc2.id },
      ],
    });
  }

  // ---------- laboratory orders & results ----------
  const flag = (v: number | null, lo: number | null, hi: number | null) => {
    if (v === null) return "NORMAL";
    if (hi !== null && v > hi * 1.5) return "CRITICAL";
    if (lo !== null && v < lo * 0.6) return "CRITICAL";
    if (hi !== null && v > hi) return "HIGH";
    if (lo !== null && v < lo) return "LOW";
    return "NORMAL";
  };
  const labSeed = async (patientId: string, doctorId: string, panel: string, panelEn: string, status: any, analytes: [string, string, number | null, string, number | null, number | null][]) => {
    await prisma.labOrder.create({
       {
        patientId, doctorId, panel, panelEn, status,
        analytes: { create: analytes.map(([name, nameEn, value, unit, refLow, refHigh]) => ({ name, nameEn, value, unit, refLow, refHigh, flag: flag(value, refLow, refHigh) })) },
      },
    });
  };
  // مريم — دهون مرتفعة قليلًا + كلى سليمة + صورة دم قيد السحب
  await labSeed(p1.id, doc1.id, "ملف الدهون (Lipid Panel)", "Lipid Panel", "REPORTED", [
    ["الكوليسترول الكلي", "Total Cholesterol", 212, "مغ/دل", null, 200],
    ["الكوليسترول الضار", "LDL", 138, "مغ/دل", null, 130],
    ["الكوليسترول النافع", "HDL", 46, "مغ/دل", 40, null],
    ["الدهون الثلاثية", "Triglycerides", 162, "مغ/دل", null, 150],
  ]);
  await labSeed(p1.id, doc1.id, "وظائف الكلى (Renal)", "Renal Function", "REPORTED", [
    ["الكرياتينين", "Creatinine", 0.9, "مغ/دل", 0.6, 1.3],
    ["اليوريا", "Urea", 28, "مغ/دل", 15, 45],
    ["معدل الترشيح الكبيبي", "eGFR", 96, "مل/د", 90, null],
  ]);
  await labSeed(p1.id, doc1.id, "صورة الدم الكاملة (CBC)", "Complete Blood Count", "COLLECTED", [
    ["الهيموغلوبين", "Hemoglobin", null, "غ/دل", 12, 16],
    ["كريات الدم البيضاء", "WBC", null, "×10⁹/ل", 4, 11],
    ["الصفائح الدموية", "Platelets", null, "×10⁹/ل", 150, 450],
  ]);
  // محمد — HbA1c مرتفع + دهون
  await labSeed(p2.id, doc2.id, "الهيموغلوبين السكري (HbA1c)", "Glycated Hemoglobin", "REPORTED", [
    ["الهيموغلوبين السكري", "HbA1c", 7.1, "٪", 4, 5.7],
  ]);
  await labSeed(p2.id, doc2.id, "ملف الدهون (Lipid Panel)", "Lipid Panel", "REPORTED", [
    ["الكوليسترول الكلي", "Total Cholesterol", 231, "مغ/دل", null, 200],
    ["الكوليسترول الضار", "LDL", 152, "مغ/دل", null, 130],
    ["الكوليسترول النافع", "HDL", 38, "مغ/دل", 40, null],
    ["الدهون الثلاثية", "Triglycerides", 198, "مغ/دل", null, 150],
  ]);
  // عبدالله — كبد وصورة دم
  await labSeed(p3.id, doc1.id, "وظائف الكبد (Liver)", "Liver Function", "REPORTED", [
    ["ناقلة أمين الألانين", "ALT", 32, "وحدة/ل", 7, 56],
    ["ناقلة أمين الأسبارتات", "AST", 28, "وحدة/ل", 10, 40],
    ["البيليروبين الكلي", "Total Bilirubin", 0.8, "مغ/دل", 0.1, 1.2],
    ["الألبومين", "Albumin", 4.1, "غ/دل", 3.5, 5],
  ]);

  // ---------- invoices ----------
  const mkInvoice = async (patientId: string, n: number, items: [string, number, number][], status: string, issuedDaysAgo: number, claim = "none", insurance?: string) => {
    const subtotal = items.reduce((s, [, q, p]) => s + q * p, 0);
    const vat = Math.round(subtotal * 0.15 * 100) / 100;
    const total = Math.round((subtotal + vat) * 100) / 100;
    const d = day(-issuedDaysAgo);
    await prisma.invoice.create({
       {
        number: `INV-${new Date().getFullYear()}-${String(n).padStart(4, "0")}`,
        patientId, subtotal, vat, discount: 0, total, status, insurance, claimStatus: claim,
        issuedAt: d, dueAt: day(-issuedDaysAgo + 14),
        paidAt: status === "paid" ? day(-issuedDaysAgo + 3) : null,
        createdBy: admin.id,
        items: { create: items.map(([name, qty, price]) => ({ name, qty, price })) },
      },
    });
  };
  await mkInvoice(p1.id, 12, [["كشف أمراض قلب", 1, 250], ["تخطيط قلب ECG", 1, 120]], "paid", 10);
  await mkInvoice(p2.id, 11, [["كشف باطنة", 1, 200], ["تحليل HbA1c", 1, 85]], "issued", 6, "submitted", "تأمين صحي — فئة ب");
  await mkInvoice(p3.id, 10, [["كشف قلب", 1, 250], ["إيكو قلب", 1, 350]], "partial", 12, "approved", "وزارة الصحة");

  // ---------- referrals ----------
  await prisma.referral.create({
     { patientId: p2.id, fromDoctorId: doc2.id, toDoctorId: doc1.id, reason: "تقييم خطر قلبي لمريض سكري وضغط", urgency: "routine", status: "pending" },
  });
  await prisma.referral.create({
     { patientId: p3.id, fromDoctorId: doc1.id, toDoctorId: doc2.id, reason: "متابعة سكري مصاحب لقصور تاجي", urgency: "urgent", status: "accepted", respondedAt: new Date() },
  });

  // ---------- pharmacy inventory ----------
  const b = await prisma.branch.findFirst({ select: { id: true } });
  const stock = async (name: string, nameEn: string, category: string, stk: number, min: number, price: number, expiryDays: number, supplier: string) =>
    prisma.inventoryItem.create({  { name, nameEn, category, stock: stk, minStock: min, price, expiry: day(expiryDays), supplier, branchId: b?.id } });
  await stock("أملوديبين 5 ملغ", "Amlodipine 5mg", "أدوية قلب وضغط", 140, 50, 18, 320, "سبينيس فارما");
  await stock("أسبرين أطفال 81 ملغ", "Baby Aspirin 81mg", "أدوية قلب وضغط", 35, 60, 9, 400, "الدواء المتحدة");
  await stock("ميتفورمين 1000 ملغ", "Metformin 1000mg", "أدوية سكري", 210, 80, 14, 280, "سبينيس فارما");
  await stock("غليكلازيد 30 ملغ", "Gliclazide 30mg", "أدوية سكري", 0, 40, 26, 250, "مخازن الصحة");
  await stock("باراسيتامول 500 ملغ", "Paracetamol 500mg", "مسكنات", 320, 100, 5, 500, "مخازن الصحة");
  await stock("أموكسيسيلين 500 ملغ", "Amoxicillin 500mg", "مضادات حيوية", 90, 40, 12, 45, "بووتس السعودية");

  // ---------- settings ----------
  await prisma.setting.upsert({
    where: { key: "security" },
    update: {},
    create: { key: "security", value: { sessionTimeoutMin: 30, require2FA: false, strongPassword: true, autoLock: true } },
  });

  console.log("✔ Nabd seeded — login with: reception / doctor / patient  (password: 123456)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
