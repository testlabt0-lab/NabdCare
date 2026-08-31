/**
 * Nabd — API facade.
 * Every call is routed at runtime: if the NestJS backend answers /health
 * (or the user forced live mode) requests go over real HTTP + WebSocket;
 * otherwise the in-browser simulated engine keeps the product fully usable.
 */
import * as sim from "./sim";
import * as live from "./live";
import { resolveMode, activeModeSync } from "./mode";

export { ApiError } from "./sim";
export type { StaffInfo, ConversationView } from "./sim";
export type { InteractionResult, InteractionHit, InteractionSeverity } from "./interactions";
export { DRUG_DB, SEVERITY_META } from "./interactions";
export { activeModeSync, resolveMode };

type Api = typeof sim;

async function impl(): Promise<Api> {
  const mode = await resolveMode();
  return mode === "live" ? (live as unknown as Api) : sim;
}

/* ---- auth ---- */
export const login: Api["login"] = (...a) => impl().then((m) => m.login(...a));
export const me: Api["me"] = (...a) => impl().then((m) => m.me(...a));
export const logout: Api["logout"] = (...a) => impl().then((m) => m.logout(...a));

/* ---- patients ---- */
export const listPatients: Api["listPatients"] = (...a) => impl().then((m) => m.listPatients(...a));
export const savePatient: Api["savePatient"] = (...a) => impl().then((m) => m.savePatient(...a));
export const removePatient: Api["removePatient"] = (...a) => impl().then((m) => m.removePatient(...a));

/* ---- appointments ---- */
export const listAppointments: Api["listAppointments"] = (...a) => impl().then((m) => m.listAppointments(...a));
export const createAppointment: Api["createAppointment"] = (...a) => impl().then((m) => m.createAppointment(...a));
export const setApptStatus: Api["setApptStatus"] = (...a) => impl().then((m) => m.setApptStatus(...a));
export const completeAppointment: Api["completeAppointment"] = (...a) => impl().then((m) => m.completeAppointment(...a));

/* ---- messaging ---- */
export const listConversations: Api["listConversations"] = (...a) => impl().then((m) => m.listConversations(...a));
export const getOrCreateConversation: Api["getOrCreateConversation"] = (...a) => impl().then((m) => m.getOrCreateConversation(...a));
export const listMessages: Api["listMessages"] = (...a) => impl().then((m) => m.listMessages(...a));
export const sendMessage: Api["sendMessage"] = (...a) => impl().then((m) => m.sendMessage(...a));
export const markConversationRead: Api["markConversationRead"] = (...a) => impl().then((m) => m.markConversationRead(...a));
export const simulateDoctorReply: Api["simulateDoctorReply"] = (...a) => impl().then((m) => m.simulateDoctorReply(...a));

/* ---- prescriptions / records ---- */
export const listPrescriptions: Api["listPrescriptions"] = (...a) => impl().then((m) => m.listPrescriptions(...a));
export const createPrescription: Api["createPrescription"] = (...a) => impl().then((m) => m.createPrescription(...a));
export const setPrescriptionStatus: Api["setPrescriptionStatus"] = (...a) => impl().then((m) => m.setPrescriptionStatus(...a));
export const listRecords: Api["listRecords"] = (...a) => impl().then((m) => m.listRecords(...a));
export const createRecord: Api["createRecord"] = (...a) => impl().then((m) => m.createRecord(...a));

/* ---- notifications ---- */
export const listNotifications: Api["listNotifications"] = (...a) => impl().then((m) => m.listNotifications(...a));
export const markNotificationsRead: Api["markNotificationsRead"] = (...a) => impl().then((m) => m.markNotificationsRead(...a));

/* ---- staff / admin ---- */
export const listStaff: Api["listStaff"] = (...a) => impl().then((m) => m.listStaff(...a));
export const listUsers: Api["listUsers"] = (...a) => impl().then((m) => m.listUsers(...a));
export const setUserActive: Api["setUserActive"] = (...a) => impl().then((m) => m.setUserActive(...a));
export const getSettings: Api["getSettings"] = (...a) => impl().then((m) => m.getSettings(...a));
export const saveSettings: Api["saveSettings"] = (...a) => impl().then((m) => m.saveSettings(...a));
export const listAudit: Api["listAudit"] = (...a) => impl().then((m) => m.listAudit(...a));
export const exportData: Api["exportData"] = (...a) => impl().then((m) => m.exportData(...a));
export const resetData: Api["resetData"] = (...a) => impl().then((m) => m.resetData(...a));
export const tableStats: Api["tableStats"] = (...a) => impl().then((m) => m.tableStats(...a));

/* ---- drug interactions ---- */
export const checkInteractions: Api["checkInteractions"] = (...a) => impl().then((m) => m.checkInteractions(...a));

/* ---- availability & slots ---- */
export const listSlots: Api["listSlots"] = (...a) => impl().then((m) => m.listSlots(...a));
export const doctorAvailability: Api["doctorAvailability"] = (...a) => impl().then((m) => m.doctorAvailability(...a));

/* ---- vitals ---- */
export const listVitals: Api["listVitals"] = (...a) => impl().then((m) => m.listVitals(...a));
export const addVital: Api["addVital"] = (...a) => impl().then((m) => m.addVital(...a));

/* ---- passkeys (WebAuthn) ---- */
export const passkeySetup: Api["passkeySetup"] = (...a) => impl().then((m) => m.passkeySetup(...a));
export const passkeyLogin: Api["passkeyLogin"] = (...a) => impl().then((m) => m.passkeyLogin(...a));

/* ---- FHIR export ---- */
export const exportFhir: Api["exportFhir"] = (...a) => impl().then((m) => m.exportFhir(...a));
