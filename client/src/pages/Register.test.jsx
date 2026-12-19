/**
 * src/pages/Register.test.jsx
 * -----------------------------------------------------------------------------
 * Purpose: registration returns a patient ID and does not sign the patient in.
 *
 * That behaviour is deliberate (the original project did the same), so it is worth
 * a test: the success screen must show the generated ID, because it is the one
 * thing a patient has to keep.
 */

import { describe, test, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Register from './Register.jsx';

const register = vi.fn();

vi.mock('../api.js', () => ({
  endpoints: { register: (...args) => register(...args) },
}));

function fillForm() {
  return async () => {
    await userEvent.type(screen.getByLabelText('Full name'), 'Asha Verma');
    await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com');
    await userEvent.type(screen.getByLabelText('Date of birth'), '1995-06-01');
    await userEvent.type(screen.getByLabelText('Password'), 'Password123');
    await userEvent.type(screen.getByLabelText('Confirm password'), 'Password123');
  };
}

describe('the registration page', () => {
  test('shows the generated patient ID and a link to sign in', async () => {
    register.mockResolvedValue({
      message: 'Patient registration successful.',
      patientId: 'HT-P-2026-00007',
      fullName: 'Asha Verma',
      email: 'asha@example.com',
    });

    render(
      <MemoryRouter>
        <Register />
      </MemoryRouter>
    );

    await fillForm()();
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(register).toHaveBeenCalled());
    expect(await screen.findByText('HT-P-2026-00007')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/login');
  });
});
