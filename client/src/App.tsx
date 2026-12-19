import type { ReactNode } from "react";
import { Link, Navigate, Route, Routes } from "react-router-dom";
import { homeFor, useAuth } from "./auth";
import { AdminLayout, DoctorLayout } from "./layouts";
import PatientLayout from "./layouts/PatientLayout";
import Login from "./pages/Login";
import Register from "./pages/Register";
import PDashboard from "./pages/patient/Dashboard";
import PRecord from "./pages/patient/Record";
import PHistory from "./pages/patient/History";
import PInsights from "./pages/patient/Insights";
import PProfile from "./pages/patient/Profile";
import DOverview from "./pages/doctor/Overview";
import DPatients from "./pages/doctor/Patients";
import DPatientDetail from "./pages/doctor/PatientDetail";
import DModel from "./pages/doctor/Model";
import AOverview from "./pages/admin/Overview";
import AAccounts from "./pages/admin/Accounts";
import AAudit from "./pages/admin/Audit";


export function AccessDenied() {
  const { user } = useAuth();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-2xl font-bold text-navy-900">Access denied</h1>
      <p className="max-w-md text-slate-600">Your account does not have permission to open this area.</p>
      <Link className="btn-primary" to={user ? homeFor(user.role) : "/login"}>Go to my workspace</Link>
    </div>
  );
}

export function RequireRole({ role, children }: { role: "patient" | "doctor" | "admin"; children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <AccessDenied />;
  return <>{children}</>;
}

export default function App() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/" element={<Navigate to={user ? homeFor(user.role) : "/login"} replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/patient" element={<RequireRole role="patient"><PatientLayout /></RequireRole>}>
        <Route index element={<PDashboard />} />
        <Route path="record" element={<PRecord />} />
        <Route path="history" element={<PHistory />} />
        <Route path="insights" element={<PInsights />} />
        <Route path="profile" element={<PProfile />} />
      </Route>
      <Route path="/doctor" element={<RequireRole role="doctor"><DoctorLayout /></RequireRole>}>
        <Route index element={<DOverview />} />
        <Route path="patients" element={<DPatients />} />
        <Route path="patients/:patientId" element={<DPatientDetail />} />
        <Route path="model" element={<DModel />} />
      </Route>
      <Route path="/admin" element={<RequireRole role="admin"><AdminLayout /></RequireRole>}>
        <Route index element={<AOverview />} />
        <Route path="accounts" element={<AAccounts />} />
        <Route path="audit" element={<AAudit />} />
      </Route>
      <Route path="*" element={<div className="flex min-h-screen flex-col items-center justify-center gap-3"><h1 className="text-2xl font-bold text-navy-900">Page not found</h1><Link className="btn-primary" to="/">Go home</Link></div>} />
    </Routes>
  );
}
