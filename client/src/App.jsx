/**
 * App.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the route table and the access rules.
 *
 * Three portals, one app:
 *   /app/*     the patient portal   (role "patient")
 *   /clinic/*  the doctor's clinic  (role "doctor")
 *   /admin/*   account management   (role "admin")
 *
 * The guard component is the client-side half of access control. The server
 * enforces the same rules independently: hiding a page is a convenience, not a
 * security measure, and the API refuses a wrong-role request whatever the browser
 * shows.
 */

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import PatientDashboard from './pages/patient/Dashboard.jsx';
import RecordSymptom from './pages/patient/Record.jsx';
import History from './pages/patient/History.jsx';
import Insights from './pages/patient/Insights.jsx';
import Profile from './pages/patient/Profile.jsx';
import DoctorOverview from './pages/doctor/Overview.jsx';
import DoctorPatients from './pages/doctor/Patients.jsx';
import PatientDetail from './pages/doctor/PatientDetail.jsx';
import AdminOverview from './pages/admin/Overview.jsx';
import AdminAccounts from './pages/admin/Accounts.jsx';
import AdminAudit from './pages/admin/Audit.jsx';
import DoctorModel from './pages/doctor/Model.jsx';

// The menu for each portal. Keeping them here means the layout never hard-codes
// a path that the router does not have.
const PATIENT_NAV = [
  { to: '/app/dashboard', label: 'Dashboard' },
  { to: '/app/record', label: 'Record a symptom' },
  { to: '/app/history', label: 'History' },
  { to: '/app/insights', label: 'Insights' },
  { to: '/app/profile', label: 'Profile' },
];

const DOCTOR_NAV = [
  { to: '/clinic/overview', label: 'Overview' },
  { to: '/clinic/patients', label: 'Patients' },
  { to: '/clinic/model', label: 'Model' },
];

const ADMIN_NAV = [
  { to: '/admin/overview', label: 'Overview' },
  { to: '/admin/accounts', label: 'Accounts' },
  { to: '/admin/audit', label: 'Audit log' },
];

/**
 * Where each role belongs. Kept in one function so a new role cannot be added to
 * the router and forgotten in three separate redirects.
 */
function homeFor(role) {
  if (role === 'doctor') return '/clinic/overview';
  if (role === 'admin') return '/admin/overview';
  return '/app/dashboard';
}

/** Full-page loading state while the saved session is being checked. */
function LoadingScreen() {
  return (
    <div className="center-screen">
      <div className="spinner" />
      <p>Loading HealthTrack…</p>
    </div>
  );
}

/**
 * Allow the page only for the right role.
 * Three outcomes: still checking (spinner), not signed in (go to login),
 * signed in as the other role (go to their own home).
 */
function RequireRole({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) {
    // Deliberately a page, not a redirect: the visitor should see why.
    return <Navigate to="/denied" replace />;
  }
  return children;
}

/** "/" sends each visitor to the right place: their portal, or the sign-in page. */
function Home() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={homeFor(user.role)} replace />;
}

/**
 * Shown when a signed-in user opens a portal that is not theirs. The original
 * project had this page; silently redirecting leaves the visitor wondering what
 * happened.
 */
function AccessDenied() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <div className="center-screen">
      <h1>Access denied</h1>
      <p className="muted">
        This area is for a different kind of account. You are signed in as {user.fullName} ({user.role}).
      </p>
      <a className="btn btn-primary" href={homeFor(user.role)}>
        Go to my {user.role === 'patient' ? 'patient portal' : user.role === 'doctor' ? 'clinic' : 'admin area'}
      </a>
    </div>
  );
}

/** The 404 page. A wrong address says so instead of pretending to be home. */
function NotFound() {
  return (
    <div className="center-screen">
      <h1>Page not found</h1>
      <p className="muted">That address does not exist in HealthTrack.</p>
      <a className="btn btn-primary" href="/">
        Go home
      </a>
    </div>
  );
}

/** Signed-in visitors should not see the login form again. */
function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (user) return <Navigate to={homeFor(user.role)} replace />;
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public pages */}
          <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
          <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />

          {/* Patient portal: every page inside the shared frame */}
          <Route
            path="/app"
            element={
              <RequireRole role="patient">
                <Layout nav={PATIENT_NAV} portalName="Patient portal" />
              </RequireRole>
            }
          >
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<PatientDashboard />} />
            <Route path="record" element={<RecordSymptom />} />
            <Route path="history" element={<History />} />
            <Route path="insights" element={<Insights />} />
            <Route path="profile" element={<Profile />} />
          </Route>

          {/* Doctor portal */}
          <Route
            path="/clinic"
            element={
              <RequireRole role="doctor">
                <Layout nav={DOCTOR_NAV} portalName="Clinic" />
              </RequireRole>
            }
          >
            <Route index element={<Navigate to="overview" replace />} />
            <Route path="overview" element={<DoctorOverview />} />
            <Route path="patients" element={<DoctorPatients />} />
            <Route path="patients/:patientCode" element={<PatientDetail />} />
            <Route path="model" element={<DoctorModel />} />
          </Route>

          {/* Admin portal: account management only, no clinical pages */}
          <Route
            path="/admin"
            element={
              <RequireRole role="admin">
                <Layout nav={ADMIN_NAV} portalName="Administration" />
              </RequireRole>
            }
          >
            <Route index element={<Navigate to="overview" replace />} />
            <Route path="overview" element={<AdminOverview />} />
            <Route path="accounts" element={<AdminAccounts />} />
            <Route path="audit" element={<AdminAudit />} />
          </Route>

          {/* Home, access denied, and anything unknown */}
          <Route path="/" element={<Home />} />
          <Route path="/denied" element={<AccessDenied />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
