/**
 * Nabd — laboratory catalog + flag engine.
 * Panel definitions (analyte, unit, reference range) shared by the order
 * form, the results table, and the simulated/real backends.
 */
import type { LabAnalyte, LabFlag } from "./types";

export interface AnalyteDef {
  name: string; // arabic
  nameEn: string;
  unit: string;
  refLow: number | null;
  refHigh: number | null;
}

export interface PanelDef {
  panel: string; // arabic
  panelEn: string;
  analytes: AnalyteDef[];
}

/* ================= catalog ================= */

export const LAB_PANELS: PanelDef[] = [
  {
    panel: "صورة الدم الكاملة (CBC)",
    panelEn: "Complete Blood Count",
    analytes: [
      { name: "الهيموغلوبين", nameEn: "Hemoglobin", unit: "غ/دل", refLow: 12, refHigh: 16 },
      { name: "كريات الدم الحمراء", nameEn: "RBC", unit: "×10¹²/ل", refLow: 4.2, refHigh: 5.9 },
      { name: "كريات الدم البيضاء", nameEn: "WBC", unit: "×10⁹/ل", refLow: 4, refHigh: 11 },
      { name: "الصفائح الدموية", nameEn: "Platelets", unit: "×10⁹/ل", refLow: 150, refHigh: 450 },
      { name: "الهيماتوكريت", nameEn: "Hematocrit", unit: "٪", refLow: 36, refHigh: 50 },
      { name: "متوسط حجم الكرية", nameEn: "MCV", unit: "فيمtolتر", refLow: 80, refHigh: 100 },
    ],
  },
  {
    panel: "ملف الدهون (Lipid Panel)",
    panelEn: "Lipid Panel",
    analytes: [
      { name: "الكوليسترول الكلي", nameEn: "Total Cholesterol", unit: "مغ/دل", refLow: null, refHigh: 200 },
      { name: "الكوليسترول الضار", nameEn: "LDL", unit: "مغ/دل", refLow: null, refHigh: 130 },
      { name: "الكوليسترول النافع", nameEn: "HDL", unit: "مغ/دل", refLow: 40, refHigh: null },
      { name: "الدهون الثلاثية", nameEn: "Triglycerides", unit: "مغ/دل", refLow: null, refHigh: 150 },
    ],
  },
  {
    panel: "الهيموغلوبين السكري (HbA1c)",
    panelEn: "Glycated Hemoglobin",
    analytes: [{ name: "الهيموغلوبين السكري", nameEn: "HbA1c", unit: "٪", refLow: 4, refHigh: 5.7 }],
  },
  {
    panel: "وظائف الغدة الدرقية (Thyroid)",
    panelEn: "Thyroid Function",
    analytes: [
      { name: "الهرمون المنبه للدرق", nameEn: "TSH", unit: "م.د/ل", refLow: 0.4, refHigh: 4 },
      { name: "الثايروكسين الحر", nameEn: "Free T4", unit: "نانوغ/دل", refLow: 0.8, refHigh: 1.8 },
    ],
  },
  {
    panel: "وظائف الكلى (Renal)",
    panelEn: "Renal Function",
    analytes: [
      { name: "الكرياتينين", nameEn: "Creatinine", unit: "مغ/دل", refLow: 0.6, refHigh: 1.3 },
      { name: "اليوريا", nameEn: "Urea", unit: "مغ/دل", refLow: 15, refHigh: 45 },
      { name: "معدل الترشيح الكبيبي", nameEn: "eGFR", unit: "مل/د", refLow: 90, refHigh: null },
    ],
  },
  {
    panel: "وظائف الكبد (Liver)",
    panelEn: "Liver Function",
    analytes: [
      { name: "ناقلة أمين الألانين", nameEn: "ALT", unit: "وحدة/ل", refLow: 7, refHigh: 56 },
      { name: "ناقلة أمين الأسبارتات", nameEn: "AST", unit: "وحدة/ل", refLow: 10, refHigh: 40 },
      { name: "البيليروبين الكلي", nameEn: "Total Bilirubin", unit: "مغ/دل", refLow: 0.1, refHigh: 1.2 },
      { name: "الألبومين", nameEn: "Albumin", unit: "غ/دل", refLow: 3.5, refHigh: 5 },
    ],
  },
];

export const FLAG_META: Record<LabFlag, { label: string; cls: string; dot: string }> = {
  normal: { label: "طبيعي", cls: "bg-pine-50 text-pine-700 border-pine-200", dot: "bg-pine-500" },
  high: { label: "مرتفع", cls: "bg-honey-50 text-honey-700 border-honey-400/50", dot: "bg-honey-500" },
  low: { label: "منخفض", cls: "bg-sea-50 text-sea-700 border-sea-500/40", dot: "bg-sea-500" },
  critical: { label: "حرج", cls: "bg-clay-50 text-clay-700 border-clay-500/40", dot: "bg-clay-500" },
};

/* ================= engine ================= */

export function computeFlag(value: number | null, def: AnalyteDef): LabFlag {
  if (value === null || value === undefined) return "normal";
  const { refLow, refHigh } = def;
  if (refHigh !== null && value > refHigh * 1.5) return "critical";
  if (refLow !== null && value < refLow * 0.6) return "critical";
  if (refHigh !== null && value > refHigh) return "high";
  if (refLow !== null && value < refLow) return "low";
  return "normal";
}

let seq = 0;
export function makeAnalyte(def: AnalyteDef, value: number | null): LabAnalyte {
  seq += 1;
  return {
    id: `la_${Date.now().toString(36)}_${seq}`,
    name: def.name,
    nameEn: def.nameEn,
    value,
    unit: def.unit,
    refLow: def.refLow,
    refHigh: def.refHigh,
    flag: computeFlag(value, def),
  };
}

export function findPanel(panel: string): PanelDef | undefined {
  return LAB_PANELS.find((p) => p.panel === panel);
}

/** abnormal count for a panel — drives the alert badge */
export function abnormalCount(a: { flag: LabFlag }[]): number {
  return a.filter((x) => x.flag !== "normal").length;
}
