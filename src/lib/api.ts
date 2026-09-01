/**
 * Nabd — API facade.
 * Every call is routed at runtime: if the NestJS backend answers /health
 * (or the user forced live mode) requests go over real HTTP + WebSocket;
 * otherwise the in-browser simulated engine keeps the product fully usable.
 */
import * as sim from "./sim";
import * as live from "./live";
import { resolveMode, activeModeSync } from "./mode";

export { ApiError, stockFlag } from "./sim";
export type { StaffInfo, ConversationView, ChannelView } from "./sim";
export type { InteractionResult, InteractionHit, InteractionSeverity } from "./interactions";
export type { PatientInsight, WeeklyReport, RiskItem, TrendItem } from "./ai";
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

/* ---- billing ---- */
export const listInvoices: Api["listInvoices"] = (...a) => impl().then((m) => m.listInvoices(...a));
export const createInvoice: Api["createInvoice"] = (...a) => impl().then((m) => m.createInvoice(...a));
export const setInvoiceStatus: Api["setInvoiceStatus"] = (...a) => impl().then((m) => m.setInvoiceStatus(...a));
export const submitClaim: Api["submitClaim"] = (...a) => impl().then((m) => m.submitClaim(...a));

/* ---- referrals ---- */
export const listReferrals: Api["listReferrals"] = (...a) => impl().then((m) => m.listReferrals(...a));
export const createReferral: Api["createReferral"] = (...a) => impl().then((m) => m.createReferral(...a));
export const setReferralStatus: Api["setReferralStatus"] = (...a) => impl().then((m) => m.setReferralStatus(...a));

/* ---- inventory ---- */
export const listInventory: Api["listInventory"] = (...a) => impl().then((m) => m.listInventory(...a));
export const adjustStock: Api["adjustStock"] = (...a) => impl().then((m) => m.adjustStock(...a));
export const addInventoryItem: Api["addInventoryItem"] = (...a) => impl().then((m) => m.addInventoryItem(...a));

/* ---- laboratory ---- */
export const listLabOrders: Api["listLabOrders"] = (...a) => impl().then((m) => m.listLabOrders(...a));
export const createLabOrder: Api["createLabOrder"] = (...a) => impl().then((m) => m.createLabOrder(...a));
export const collectLabOrder: Api["collectLabOrder"] = (...a) => impl().then((m) => m.collectLabOrder(...a));
export const reportLabOrder: Api["reportLabOrder"] = (...a) => impl().then((m) => m.reportLabOrder(...a));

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

/* ---- health states ---- */
export const listHealthStates: Api["listHealthStates"] = (...a) => impl().then((m) => m.listHealthStates(...a));
export const addHealthState: Api["addHealthState"] = (...a) => impl().then((m) => m.addHealthState(...a));

/* ---- channels ---- */
export const listChannels: Api["listChannels"] = (...a) => impl().then((m) => m.listChannels(...a));
export const createChannel: Api["createChannel"] = (...a) => impl().then((m) => m.createChannel(...a));
export const toggleChannelJoin: Api["toggleChannelJoin"] = (...a) => impl().then((m) => m.toggleChannelJoin(...a));
export const listChannelMessages: Api["listChannelMessages"] = (...a) => impl().then((m) => m.listChannelMessages(...a));
export const postChannelMessage: Api["postChannelMessage"] = (...a) => impl().then((m) => m.postChannelMessage(...a));

/* ---- clinical cases ---- */
export const listCases: Api["listCases"] = (...a) => impl().then((m) => m.listCases(...a));
export const createCase: Api["createCase"] = (...a) => impl().then((m) => m.createCase(...a));
export const setCaseStatus: Api["setCaseStatus"] = (...a) => impl().then((m) => m.setCaseStatus(...a));
export const assignCase: Api["assignCase"] = (...a) => impl().then((m) => m.assignCase(...a));

/* ---- branches ---- */
export const listBranches: Api["listBranches"] = (...a) => impl().then((m) => m.listBranches(...a));
export const createBranch: Api["createBranch"] = (...a) => impl().then((m) => m.createBranch(...a));
export const toggleBranch: Api["toggleBranch"] = (...a) => impl().then((m) => m.toggleBranch(...a));
export const branchStats: Api["branchStats"] = (...a) => impl().then((m) => m.branchStats(...a));

/* ---- clinical AI ---- */
export const generatePatientInsight: Api["generatePatientInsight"] = (...a) => impl().then((m) => m.generatePatientInsight(...a));
export const generateBranchReport: Api["generateBranchReport"] = (...a) => impl().then((m) => m.generateBranchReport(...a));
