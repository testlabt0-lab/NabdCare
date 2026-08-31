/**
 * Nabd — FHIR R4 export.
 * Builds a standards-shaped Bundle (Patient · Conditions · Allergies ·
 * Observations · MedicationRequests · Encounters) ready for hospital
 * interoperability or platform integrations (وصفتي / المختبرات).
 */
import type { MedicalRecord, Patient, Prescription, VitalsLog } from "./types";

const text = (t: string) => ({ text: t });
const coding = (system: string, code: string, display: string) => ({
  coding: [{ system, code, display }],
  text: display,
});
const LOINC = "http://loinc.org";
const UCUM = "http://unitsofmeasure.org";

export function toFhirBundle(
  patient: Patient,
  records: MedicalRecord[],
  rxs: Prescription[],
  vitals: VitalsLog[]
): Record<string, unknown> {
  const entries: Record<string, unknown>[] = [];
  const add = (r: Record<string, unknown>) => entries.push({ fullUrl: `urn:uuid:${r.id}`, resource: r });

  const parts = patient.name.trim().split(/\s+/);
  add({
    resourceType: "Patient",
    id: patient.id,
    identifier: [
      { system: "urn:oid:2.16.840.1.113883.4.642.3.401", value: patient.nationalId || patient.id },
    ],
    active: true,
    name: [{ family: parts[parts.length - 1], given: parts.slice(0, -1) }],
    gender: patient.gender === "female" ? "female" : "male",
    birthDate: patient.birthDate,
    telecom: [{ system: "phone", value: patient.phone }],
    address: [{ city: patient.city, country: "SA" }],
    extension: [
      { url: "urn:nabd:bloodType", valueString: patient.bloodType },
      { url: "urn:nabd:insurance", valueString: patient.insurance },
    ],
  });

  patient.chronic.forEach((c, i) =>
    add({
      resourceType: "Condition",
      id: `${patient.id}-cond-${i}`,
      subject: { reference: `Patient/${patient.id}` },
      code: text(c),
      clinicalStatus: coding("http://terminology.hl7.org/CodeSystem/condition-clinical", "active", "نشطة"),
    })
  );

  patient.allergies.forEach((a, i) =>
    add({
      resourceType: "AllergyIntolerance",
      id: `${patient.id}-alg-${i}`,
      patient: { reference: `Patient/${patient.id}` },
      code: text(a),
      criticality: "high",
    })
  );

  vitals.forEach((v, i) => {
    const base = {
      status: "final",
      subject: { reference: `Patient/${patient.id}` },
      effectiveDateTime: v.recordedAt,
    };
    if (v.bpSys !== undefined && v.bpDia !== undefined) {
      add({
        resourceType: "Observation",
        id: `${patient.id}-bp-${i}`,
        ...base,
        code: coding(LOINC, "85354-9", "ضغط الدم"),
        component: [
          {
            code: coding(LOINC, "8480-6", "انقباضي"),
            valueQuantity: { value: v.bpSys, unit: "mmHg", system: UCUM, code: "mm[Hg]" },
          },
          {
            code: coding(LOINC, "8462-4", "انبساطي"),
            valueQuantity: { value: v.bpDia, unit: "mmHg", system: UCUM, code: "mm[Hg]" },
          },
        ],
      });
    }
    if (v.hr !== undefined)
      add({
        resourceType: "Observation", id: `${patient.id}-hr-${i}`, ...base,
        code: coding(LOINC, "8867-4", "النبض"),
        valueQuantity: { value: v.hr, unit: "beats/min", system: UCUM, code: "/min" },
      });
    if (v.weight !== undefined)
      add({
        resourceType: "Observation", id: `${patient.id}-wt-${i}`, ...base,
        code: coding(LOINC, "29463-7", "الوزن"),
        valueQuantity: { value: v.weight, unit: "kg", system: UCUM, code: "kg" },
      });
    if (v.glucose !== undefined)
      add({
        resourceType: "Observation", id: `${patient.id}-glu-${i}`, ...base,
        code: coding(LOINC, "1558-6", "سكر الدم الصيامي"),
        valueQuantity: { value: v.glucose, unit: "mg/dL", system: UCUM, code: "mg/dL" },
      });
  });

  rxs.forEach((r) =>
    r.items.forEach((it, i) =>
      add({
        resourceType: "MedicationRequest",
        id: `${r.id}-med-${i}`,
        status: r.status === "active" ? "active" : "completed",
        intent: "order",
        subject: { reference: `Patient/${patient.id}` },
        requester: { display: r.doctorId },
        medicationCodeableConcept: text(it.name),
        dosageInstruction: [{ text: `${it.dose} — ${it.frequency} لمدة ${it.duration}` }],
        authoredOn: r.createdAt,
        note: r.notes ? [{ text: r.notes }] : undefined,
      })
    )
  );

  records.forEach((rec) =>
    add({
      resourceType: "Encounter",
      id: rec.id,
      status: "finished",
      class: { code: "AMB" },
      subject: { reference: `Patient/${patient.id}` },
      type: [text(rec.type)],
      period: { start: rec.date },
      reasonCode: [text(rec.diagnosis)],
      serviceProvider: { display: rec.doctorId },
    })
  );

  return {
    resourceType: "Bundle",
    id: `${patient.id}-${Date.now().toString(36)}`,
    type: "collection",
    timestamp: new Date().toISOString(),
    meta: { tag: [{ system: "urn:nabd", code: "nabd-export", display: "نَبض — تصدير ملف مريض" }] },
    total: entries.length,
    entry: entries,
  };
}
