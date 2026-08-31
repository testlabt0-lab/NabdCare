import { useEffect, useState } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider, Spinner } from "./components/ui";
import { Layout, type Page, type Route } from "./components/Layout";
import * as api from "./lib/api";
import type { Role } from "./lib/types";
import { IcPulse } from "./components/icons";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Patients from "./pages/Patients";
import PatientProfile from "./pages/PatientProfile";
import Appointments from "./pages/Appointments";
import Messages from "./pages/Messages";
import Prescriptions from "./pages/Prescriptions";
import Admin, { AuditPage } from "./pages/Admin";
import Architecture from "./pages/Architecture";
import Frameworks from "./pages/Frameworks";
import ApiExplorer from "./pages/ApiExplorer";
import Roadmap from "./pages/Roadmap";
import Booking from "./pages/Booking";
import Cases from "./pages/Cases";
import Channels from "./pages/Channels";

const ACCESS: Record<Role, Page[]> = {
  doctor: ["dashboard", "patients", "patient", "appointments", "messages", "channels", "cases", "prescriptions", "audit", "architecture", "frameworks", "api", "roadmap"],
  patient: ["dashboard", "appointments", "booking", "messages", "channels", "prescriptions", "profile", "patient", "architecture", "frameworks", "api", "roadmap"],
  admin: ["dashboard", "patients", "patient", "appointments", "channels", "cases", "prescriptions", "admin", "audit", "architecture", "frameworks", "api", "roadmap"],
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
  if (!user) return <Login />;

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
      {page}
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
