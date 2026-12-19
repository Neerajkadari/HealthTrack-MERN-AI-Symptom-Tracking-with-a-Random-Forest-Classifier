import { BarChart3, Brain, ScrollText, Stethoscope, Users, LayoutDashboard } from "lucide-react";
import SidebarLayout from "./Sidebar";

export const DoctorLayout = () => (
  <SidebarLayout theme="doctor" sub="Doctor Portal" title="Patient monitoring" items={[
    { to: "/doctor", label: "Overview", icon: BarChart3, end: true },
    { to: "/doctor/patients", label: "Patients", icon: Stethoscope },
    { to: "/doctor/model", label: "AI/ML model", icon: Brain },
  ]} />
);

export const AdminLayout = () => (
  <SidebarLayout theme="admin" sub="Admin Portal" title="Administration" items={[
    { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true },
    { to: "/admin/accounts", label: "Accounts", icon: Users },
    { to: "/admin/audit", label: "Audit log", icon: ScrollText },
  ]} />
);
