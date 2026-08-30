/**
 * Nabd — drug interaction knowledge base + evaluation engine.
 * Shared by the simulated engine and mirrored server-side in PostgreSQL
 * (tables `drug` + `drug_interaction`, see backend/prisma/schema.prisma).
 */

export type InteractionSeverity = "severe" | "moderate" | "mild";

export interface DrugInfo { name: string; nameEn: string; allergyClass?: string }
export interface InteractionPair { drugA: string; drugB: string; severity: InteractionSeverity; mechanism: string; recommendation: string }
export interface InteractionHit { kind: "pair" | "allergy"; drugA: string; drugB: string; severity: InteractionSeverity; mechanism: string; recommendation: string }
export interface InteractionResult { hits: InteractionHit[]; allergyHits: InteractionHit[]; drugsChecked: string[]; checkedAt: string }

/* ================= knowledge base ================= */

export const DRUG_DB: DrugInfo[] = [
  { name: "أملوديبين", nameEn: "Amlodipine" },
  { name: "أتورفاستاتين", nameEn: "Atorvastatin" },
  { name: "أسبرين", nameEn: "Aspirin", allergyClass: "أسبرين" },
  { name: "أسبرين أطفال", nameEn: "Baby Aspirin", allergyClass: "أسبرين" },
  { name: "كلوبيدوغريل", nameEn: "Clopidogrel" },
  { name: "وارفارين", nameEn: "Warfarin" },
  { name: "ميتفورمين", nameEn: "Metformin" },
  { name: "غليكلازيد", nameEn: "Gliclazide" },
  { name: "ليفوثيروكسين", nameEn: "Levothyroxine" },
  { name: "أوميبرازول", nameEn: "Omeprazole" },
  { name: "أموكسيسيلين", nameEn: "Amoxicillin", allergyClass: "بنسلين" },
  { name: "سيفترياكسون", nameEn: "Ceftriaxone", allergyClass: "بنسلين" },
  { name: "إيبوبروفين", nameEn: "Ibuprofen", allergyClass: "أسبرين" },
  { name: "ديكلوفيناك", nameEn: "Diclofenac", allergyClass: "أسبرين" },
  { name: "باراسيتامول", nameEn: "Paracetamol" },
  { name: "ميتوبرولول", nameEn: "Metoprolol" },
  { name: "لوسارتان", nameEn: "Losartan" },
  { name: "إنالابريل", nameEn: "Enalapril" },
  { name: "سبيرونولاكتون", nameEn: "Spironolactone" },
  { name: "فوروسيميد", nameEn: "Furosemide" },
  { name: "سالبوتامول", nameEn: "Salbutamol" },
  { name: "بوديزونيد", nameEn: "Budesonide" },
  { name: "سيتريزين", nameEn: "Cetirizine" },
  { name: "أميودارون", nameEn: "Amiodarone" },
  { name: "ديغوكسين", nameEn: "Digoxin" },
  { name: "سيبروفلوكساسين", nameEn: "Ciprofloxacin" },
  { name: "أزيتروميسين", nameEn: "Azithromycin" },
  { name: "كلاريثروميسين", nameEn: "Clarithromycin" },
  { name: "ترامادول", nameEn: "Tramadol" },
  { name: "سيرترالين", nameEn: "Sertraline" },
];

export const INTERACTION_DB: InteractionPair[] = [
  { drugA: "وارفارين", drugB: "أسبرين", severity: "severe", mechanism: "تراكب مضاد للتخثر مع مضاد صفائح يضاعف خطر النزيف الهضمي والدماغي", recommendation: "تجنب الجمع إلا بداعي طبي قاطع؛ أقل جرعة أسبرين مع مراقبة INR دوريًا" },
  { drugA: "وارفارين", drugB: "إيبوبروفين", severity: "severe", mechanism: "NSAID يثبط الصفائح ويقرح المعدة ويرفع مستوى الوارفارين", recommendation: "ممنوع الجمع — استخدم باراسيتامول كمسكن بديل" },
  { drugA: "وارفارين", drugB: "ديكلوفيناك", severity: "severe", mechanism: "ارتفاع خطر النزيف مع تأثر وظائف الكلى", recommendation: "ممنوع الجمع — راجع خطة تسكين الألم" },
  { drugA: "وارفارين", drugB: "أميودارون", severity: "severe", mechanism: "أميودارون يثبط استقلاب الوارفارين فيرتفع INR بشدة", recommendation: "خفض جرعة الوارفارين 30–50٪ ومراقبة INR أسبوعيًا" },
  { drugA: "أميودارون", drugB: "ديغوكسين", severity: "severe", mechanism: "أميودارون يرفع مستوى الديغوكسين حتى الضعف (سمية رقمية)", recommendation: "خفض جرعة الديغوكسين للنصف وقياس مستواه خلال أسبوع" },
  { drugA: "أميودارون", drugB: "سيبروفلوكساسين", severity: "severe", mechanism: "إطالة مشتركة لفترة QT — خطر اضطراب نظم قاتل", recommendation: "ممنوع الجمع — اختر مضادًا حيويًا آخر" },
  { drugA: "أميودارون", drugB: "أزيتروميسين", severity: "severe", mechanism: "إطالة فترة QT تزداد بالتزامن", recommendation: "تجنب الجمع؛ تخطيط قلب ومراقبة عند الضرورة القصوى" },
  { drugA: "سيرترالين", drugB: "ترامادول", severity: "severe", mechanism: "تراكم سيروتونيني — خطر متلازمة السيروتونين (حمّى، رجفان، هذيان)", recommendation: "ممنوع الجمع — استبدل المسكن أو مضاد الاكتئاب" },
  { drugA: "إنالابريل", drugB: "سبيرونولاكتون", severity: "severe", mechanism: "احتباس بوتاسيوم مزدوج — فرط بوتاسيوم قد يوقف القلب", recommendation: "تجنب الجمع أو جرعات منخفضة مع بوتاسيوم ووظائف كلى كل أسبوعين" },
  { drugA: "كلوبيدوغريل", drugB: "أوميبرازول", severity: "moderate", mechanism: "أوميبرازول يثبط CYP2C19 فيقل تحويل كلوبيدوغريل لصورته الفعالة", recommendation: "استبدل بمثبط مضخة آخر (بانتوبرازول) خاصة بعد الدعامات" },
  { drugA: "أسبرين", drugB: "إيبوبروفين", severity: "moderate", mechanism: "إيبوبروفين يزاحم الأسبرين على الصفائح فيفقد القلب حمايته", recommendation: "فارق ساعتين بين الجرعتين (الأسبرين أولًا) أو استبدل المسكن" },
  { drugA: "غليكلازيد", drugB: "أسبرين", severity: "moderate", mechanism: "الأسبرين يزاحم ارتباط السلفونيل يوريا بالبروتين — هبوط سكر", recommendation: "راقب سكر الدم ونبّه المريض لأعراض الهبوط" },
  { drugA: "كلاريثروميسين", drugB: "أتورفاستاتين", severity: "moderate", mechanism: "تثبيط CYP3A4 يرفع مستوى الستاتين — خطر انحلال عضلي", recommendation: "أوقف الستاتين مؤقتًا خلال كورس المضاد أو استخدم أزيتروميسين" },
  { drugA: "كلاريثروميسين", drugB: "ديغوكسين", severity: "severe", mechanism: "تثبيط P-glycoprotein يرفع الديغوكسين لمستويات سامة", recommendation: "تجنب الجمع أو قياس مستوى الديغوكسين وخفض جرعته" },
  { drugA: "سبيرونولاكتون", drugB: "لوسارتان", severity: "moderate", mechanism: "حاصر الأنجيوتنسين مع مدر حافظ للبوتاسيوم — فرط بوتاسيوم", recommendation: "قياس البوتاسيوم ووظائف الكلى خلال أسبوع من البدء" },
  { drugA: "لوسارتان", drugB: "ديكلوفيناك", severity: "moderate", mechanism: "NSAID يقلل تأثير خافض الضغط ويؤذي الكلى", recommendation: "راقب الضغط والكلى؛ استخدم باراسيتامول عند الإمكان" },
  { drugA: "فوروسيميد", drugB: "ديغوكسين", severity: "moderate", mechanism: "نقص البوتاسيوم يضاعف سمية الديغوكسين", recommendation: "مكمل بوتاسيوم وقياس مستواه مع مراقبة علامات السمية" },
  { drugA: "ميتوبرولول", drugB: "أميودارون", severity: "moderate", mechanism: "تثبيط مشترك للعقدة الجيبية — بطء قلب وحصار أذيني بطيني", recommendation: "تخطيط قلب عند البدء وضبط الجرعتين" },
  { drugA: "غابابنتين", drugB: "ترامادول", severity: "moderate", mechanism: "تثبيط عصبي مركزي مشترك — نعاس واكتئاب تنفسي", recommendation: "ابدأ بأقل جرعة وحذّر من القيادة" },
  { drugA: "باراسيتامول", drugB: "وارفارين", severity: "mild", mechanism: "استخدام منتظم يرفع INR بشكل طفيف", recommendation: "آمن للاستخدام القصير؛ راقب INR عند الاستخدام اليومي المتواصل" },
  { drugA: "ليفوثيروكسين", drugB: "أوميبرازول", severity: "mild", mechanism: "خفض حموضة المعدة يقلل امتصاص الهرمون", recommendation: "فارق 4 ساعات بين الجرعتين وقياس TSH بعد 6 أسابيع" },
  { drugA: "ميتفورمين", drugB: "سيفترياكسون", severity: "mild", mechanism: "تغيّر طفيف في الامتصاص المعوي", recommendation: "لا إجراء مطلوب — ذُكر للاستئناس" },
  { drugA: "سيتريزين", drugB: "ترامادول", severity: "mild", mechanism: "نعاس إضافي بسيط", recommendation: "نبّه المريض لتجنب الأنشطة التي تحتاج يقظة" },
  { drugA: "سالبوتامول", drugB: "ميتوبرولول", severity: "moderate", mechanism: "حاصر بيتا يعاكس موسّع القصبات", recommendation: "فضّل حاصر بيتا انتقائيًا (بيسوبرولول) عند مرضى الربو" },
];

/* allergy class aliases: what a patient may report vs drug classes */
export const ALLERGY_MAP: Record<string, string> = {
  "بنسلين": "بنسلين",
  "البنسلين": "بنسلين",
  "أسبرين": "أسبرين",
  "الأسبرين": "أسبرين",
  "مسكنات": "أسبرين",
  "مضادات الالتهاب غير الستيرويدية": "أسبرين",
};

/* ================= engine ================= */

const norm = (s: string) => s.trim().replace(/[\u064B-\u0652]/g, "");

function matchDrug(input: string): DrugInfo | null {
  const n = norm(input);
  if (n.length < 3) return null;
  return DRUG_DB.find((d) => norm(d.name).includes(n) || n.includes(norm(d.name))) ?? null;
}

function pairHit(a: string, b: string): InteractionPair | undefined {
  return INTERACTION_DB.find((p) =>
    (p.drugA.includes(a) || a.includes(p.drugA)) && (p.drugB.includes(b) || b.includes(p.drugB)) ||
    (p.drugA.includes(b) || b.includes(p.drugA)) && (p.drugB.includes(a) || a.includes(p.drugB))
  );
}

export function evaluateInteractions(drugNames: string[], allergies: string[] = []): InteractionResult {
  const hits: InteractionHit[] = [];
  const allergyHits: InteractionHit[] = [];
  const drugs = drugNames.map((d) => norm(d)).filter(Boolean);

  for (let i = 0; i < drugs.length; i++) {
    const di = matchDrug(drugs[i]);
    /* allergy cross-check */
    if (di?.allergyClass) {
      for (const al of allergies) {
        const cls = ALLERGY_MAP[norm(al)];
        if (cls && cls === di.allergyClass) {
          allergyHits.push({
            kind: "allergy", drugA: di.name, drugB: `حساسية ${al}`, severity: "severe",
            mechanism: `المريض لديه حساسية مسجلة من «${al}» والدواء من عائلة ${di.allergyClass}`,
            recommendation: "ممنوع الصرف — اختر بديلًا من عائلة أخرى ووثّق التنبيه",
          });
        }
      }
    }
    for (let j = i + 1; j < drugs.length; j++) {
      const dj = matchDrug(drugs[j]);
      if (!di || !dj) continue;
      const p = pairHit(di.name, dj.name);
      if (p) hits.push({ kind: "pair", drugA: di.name, drugB: dj.name, severity: p.severity, mechanism: p.mechanism, recommendation: p.recommendation });
    }
  }

  const rank: Record<InteractionSeverity, number> = { severe: 0, moderate: 1, mild: 2 };
  hits.sort((a, b) => rank[a.severity] - rank[b.severity]);
  return { hits, allergyHits, drugsChecked: drugs, checkedAt: new Date().toISOString() };
}

export const SEVERITY_META: Record<InteractionSeverity, { label: string; tone: "clay" | "honey" | "mist" }> = {
  severe: { label: "شديد", tone: "clay" },
  moderate: { label: "متوسط", tone: "honey" },
  mild: { label: "خفيف", tone: "mist" },
};
