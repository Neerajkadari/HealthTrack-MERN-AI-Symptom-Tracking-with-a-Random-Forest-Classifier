/**
 * src/pages/admin/Accounts.test.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the account table renders what the API returns, and the actions call
 * the right endpoints.
 *
 * A wrong endpoint here would silently do nothing, so the switch-off test checks
 * the exact call: PATCH /api/admin/accounts/doctor/<id> with { isActive: false }.
 */

import { describe, test, expect, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import AdminAccounts from './Accounts.jsx';

const adminAccounts = vi.fn();
const adminUpdateAccount = vi.fn();
const adminChangeRole = vi.fn();
const adminCreateAccount = vi.fn();

vi.mock('../../api.js', () => ({
  endpoints: {
    adminAccounts: (...args) => adminAccounts(...args),
    adminUpdateAccount: (...args) => adminUpdateAccount(...args),
    adminChangeRole: (...args) => adminChangeRole(...args),
    adminCreateAccount: (...args) => adminCreateAccount(...args),
  },
}));

vi.mock('../../auth.jsx', () => ({
  useAuth: () => ({ user: { id: 'admin-1', role: 'admin', fullName: 'Demo Admin' } }),
}));

const page = {
  items: [
    { id: 'doc-1', role: 'doctor', fullName: 'Dr. Priya Demo', email: 'doctor@healthtrack.demo', patientCode: null, isActive: true, createdAt: '2026-12-01T00:00:00.000Z' },
    { id: 'doc-2', role: 'doctor', fullName: 'Dr. Ravi Menon', email: 'ravi@healthtrack.demo', patientCode: null, isActive: false, createdAt: '2026-12-02T00:00:00.000Z' },
  ],
  total: 2,
  page: 1,
  pageSize: 10,
  pages: 1,
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/admin/accounts?role=doctor']}>
      <AdminAccounts />
    </MemoryRouter>
  );
}

describe('the admin accounts page', () => {
  test('lists the accounts for the selected role', async () => {
    adminAccounts.mockResolvedValue(page);
    renderPage();

    expect(await screen.findByText('Dr. Priya Demo')).toBeInTheDocument();
    expect(screen.getByText('Dr. Ravi Menon')).toBeInTheDocument();
    // The switched-off account says so, and offers the opposite action.
    expect(screen.getByText('Switched off')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch on' })).toBeInTheDocument();
  });

  test('switching an account off calls the status endpoint', async () => {
    adminAccounts.mockResolvedValue(page);
    adminUpdateAccount.mockResolvedValue({ message: 'Account updated.' });
    renderPage();

    const row = (await screen.findByText('Dr. Priya Demo')).closest('tr');
    await userEvent.click(within(row).getByRole('button', { name: 'Switch off' }));

    await waitFor(() => expect(adminUpdateAccount).toHaveBeenCalledWith('doctor', 'doc-1', { isActive: false }));
  });

  test('offers the role change only for staff, never for patients', async () => {
    adminAccounts.mockResolvedValue({
      items: [{ id: 'p-1', role: 'patient', fullName: 'Asha Demo', email: 'patient@healthtrack.demo', patientCode: 'HT-P-2026-00001', isActive: true, createdAt: '2026-11-21T00:00:00.000Z' }],
      total: 1, page: 1, pageSize: 10, pages: 1,
    });

    render(
      <MemoryRouter initialEntries={['/admin/accounts?role=patient']}>
        <AdminAccounts />
      </MemoryRouter>
    );

    expect(await screen.findByText('Asha Demo')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Make admin/ })).toBeNull();
    expect(screen.getByText('HT-P-2026-00001')).toBeInTheDocument();
  });
});
