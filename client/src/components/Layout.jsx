/**
 * components/Layout.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the frame around every signed-in page: brand, navigation, the current
 * user, and the sign-out button.
 *
 * One component serves both roles. The `nav` items passed in decide the menu, so
 * the patient portal and the clinic view share the same frame and cannot drift
 * apart visually.
 */

import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Button } from './ui.jsx';

/** The small mark used in the header. */
function BrandMark() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        d="M2 12h4l2-5 3 10 2.5-6 1.8 3H22"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Layout({ nav, portalName }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Sign out, then send the visitor to the sign-in page.
  async function handleSignOut() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="shell">
      {/* Sidebar: brand, navigation, and the signed-in user */}
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">
            <BrandMark />
          </span>
          <span>
            <strong>HealthTrack</strong>
            <small>{portalName}</small>
          </span>
        </div>

        <nav className="nav">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-foot">
          <p className="sidebar-user">{user?.fullName}</p>
          <p className="sidebar-user-meta">{user?.patientCode || user?.email}</p>
          <Button variant="ghost" onClick={handleSignOut}>
            Sign out
          </Button>
        </div>
      </aside>

      {/* Main column: the page itself */}
      <div className="main">
        <main className="content">
          <Outlet />
        </main>
        <footer className="foot-note">
          HealthTrack is a demo project. Synthetic data only. Model output is educational decision support, not a
          diagnosis.
        </footer>
      </div>
    </div>
  );
}
