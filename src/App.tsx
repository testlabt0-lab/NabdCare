import { lazy, Suspense, useEffect, useState } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider, Spinner } from "./components/ui";
import { Layout, type Page, type Route } from "./components/Layout";
import * as api from "./lib/api";
import type { Role } from "./lib/types";
import { IcPulse } from "./components/icons";

/* code-split: each page loads as its own chunk on first visit */
const Login = lazy(() => import("./pages/Login"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Patients = lazy(() => import("./pages/Patients"));
const PatientProfile = lazy(() => import("./pages/PatientProfile"));
const Appointments = lazy(() => import("./pages/Appointments"));
const Messages = lazy(() => import("./pages/Messages"));
const Prescriptions = lazy(() => import("./pages/Prescriptions"));
const Admin = lazy(() => import("./pages/Admin"));
const AuditPage = lazy(() => import("./pages/Admin").then((m) => ({ default: m.AuditPage })));
const Architecture = lazy(() => import("./pages/Architecture"));
const Frameworks = lazy(() => import("./pages/Frameworks"));
const ApiExplorer = lazy(() => import("./pages/ApiExplorer"));
const Roadmap = lazy(() => import("./pages/Roadmap"));
const Booking = lazy(() => import("./pages/Booking"));
const Cases = lazy(() => import("./pages/Cases"));
const Channels = lazy(() => import("./pages/Channels"));
const Billing = lazy(() => import("./pages/Billing"));
const Referrals = lazy(() => import("./pages/Referrals"));
const Inventory = lazy(() => import("./pages/Inventory"));

function PageLoader() {
  return (
    <div className="anim-fade flex min-h-[50vh] flex-col items-center justify-center gap-3">
      <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-pine-900 text-pine-300 shadow-xl shadow-pine-900/20">
        <IcPulse size={28} />
        <span className="absolute -bottom-1 -end-1 h-3.5 w-3.5 rounded-full border-2 border-mist bg-pine-500 pulse-dot" />
      </span>
      <p className="text-xs font-bold text-ink/45">جارٍ تحميل القسم…</p>
    </div>
  );
}

const ACCESS: Record<Role, Page[]> = {
  doctor: ["dashboard", "patients", "patient", "appointments", "messages", "channels", "cases", "prescriptions", "billing", "referrals", "inventory", "audit", "architecture", "frameworks", "api", "roadmap"],
  patient: ["dashboard", "appointments", "booking", "messages", "channels", "prescriptions", "billing", "referrals", "profile", "patient", "architecture", "frameworks", "api", "roadmap"],
  admin: ["dashboard", "patients", "patient", "appointments", "channels", "cases", "prescriptions", "billing", "referrals", "inventory", "admin", "audit", "architecture", "frameworks", "api", "roadmap"],
};

function BootSplash() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-mist">
      <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-pine-900 text-pine-300 shadow-xl shadow-pine-900/20">
        <IcPulse size={32} />
        <span className="absolute -bottom-1 -end-1 h-4 w-4 rounded-full border-2 border-mist bg-pine-500 pulse-dot" />
      </span>
      <div className="text-center">
        <p className="font-display text-2xl font-bold text-ink">نَبض</p>
        <p className="mt-1 text-xs text-ink/45">جارٍ فتح القناة الآمنة…</p>
      </div>
    </div>
  );
}

function ProfileResolver({ nav }: { nav: (r: Route) => void }) {
  const { user } = useAuth();
  const [pid, setPid] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    api.listPatients()
      .then((ps) => setPid(ps.find((p) => p.userId === user!.id)?.id ?? null))
      .catch(() => setPid(null));
  }, [user]);
  if (pid === undefined) return <Spinner label="جارٍ فتح ملفك الصحي…" />;
  if (pid === null) return <Spinner label="لم يُعثر على ملف مريض مرتبط" />;
  return <PatientProfile id={pid} nav={nav} />;
}

function Shell() {
  const { user, booting } = useAuth();
  const [route, setRoute] = useState<Route>({ page: "dashboard" });

  useEffect(() => {
    setRoute({ page: "dashboard" });
  }, [user?.id]);

  if (booting) return <BootSplash />;
  if (!user) return <Suspense fallback={<BootSplash />}><Login /></Suspense>;

  const allowed = ACCESS[user.role];
  const r: Route = allowed.includes(route.page) ? route : { page: "dashboard" };

  const page = (() => {
    switch (r.page) {
      case "patients": return <Patients nav={setRoute} />;
      case "patient": return <PatientProfile id={r.param ?? ""} nav={setRoute} />;
      case "appointments": return <Appointments param={r.param} nav={setRoute} />;
      case "booking": return <Booking nav={setRoute} />;
      case "messages": return <Messages param={r.param} nav={setRoute} />;
      case "channels": return <Channels />;
      case "cases": return <Cases nav={setRoute} />;
      case "billing": return <Billing />;
      case "referrals": return <Referrals nav={setRoute} />;
      case "inventory": return <Inventory />;
      case "prescriptions": return <Prescriptions />;
      case "admin": return <Admin />;
      case "audit": return <AuditPage />;
      case "architecture": return <Architecture />;
      case "frameworks": return <Frameworks nav={setRoute} />;
      case "api": return <ApiExplorer />;
      case "roadmap": return <Roadmap />;
      case "profile": return <ProfileResolver nav={setRoute} />;
      default: return <Dashboard nav={setRoute} />;
    }
  })();

  return (
    <Layout route={r} nav={setRoute}>
      <Suspense fallback={<PageLoader />}>{page}</Suspense>
    </Layout>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </ToastProvider>
  );
}
