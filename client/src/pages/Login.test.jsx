/**
 * src/pages/Login.test.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the sign-in form does what it says.
 *
 * The test drives the form the way a person does: click the demo button, submit,
 * and check that the app sends the person to the right portal for their role. A
 * wrong-role landing here would be the kind of bug that looks like a security
 * problem, so it is worth pinning down.
 */

import { describe, test, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Login from './Login.jsx';

const login = vi.fn();
const navigate = vi.fn();

vi.mock('../auth.jsx', () => ({
  useAuth: () => ({ login }),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => navigate };
});

function renderLogin() {
  return render(
    <MemoryRouter>
      <Login />
    </MemoryRouter>
  );
}

describe('the sign-in page', () => {
  test('fills the doctor demo credentials and goes to the clinic', async () => {
    login.mockResolvedValue({ role: 'doctor', fullName: 'Dr. Priya Demo' });
    renderLogin();

    await userEvent.click(screen.getByRole('button', { name: 'Fill doctor' }));
    expect(screen.getByLabelText('Email')).toHaveValue('doctor@healthtrack.demo');

    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(login).toHaveBeenCalledWith('doctor@healthtrack.demo', 'Doctor1234'));
    expect(navigate).toHaveBeenCalledWith('/clinic/overview', { replace: true });
  });

  test('sends an admin to the admin area', async () => {
    login.mockResolvedValue({ role: 'admin', fullName: 'Demo Admin' });
    renderLogin();

    await userEvent.click(screen.getByRole('button', { name: 'Fill admin' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/admin/overview', { replace: true }));
  });

  test('shows the server message when the password is wrong', async () => {
    login.mockRejectedValue(new Error('Incorrect email or password.'));
    renderLogin();

    await userEvent.click(screen.getByRole('button', { name: 'Fill patient' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.');
    expect(navigate).not.toHaveBeenCalled();
  });
});
