/**
 * src/pages/patient/DashboardBanner.test.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the two things the dashboard shows once a patient has entries: the
 * red-flag banner when an entry matched an emergency phrase, and the last-entry
 * date.
 *
 * The banner is the one piece of the page that must never be missed, so it is
 * tested on its own rather than left to the eye.
 */

import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Dashboard from './Dashboard.jsx';

const summary = {
  totalEntries: 4,
  latestEntryAt: '2026-12-18T09:30:00.000Z',
  latestSeverity: 8,
  latestDescription: 'Chest tightness',
  entriesLast7Days: 4,
  averageSeverityLast7Days: 6.5,
  highSeverityEntries: 1,
  redFlagEntries: 2,
  highSeverityThreshold: 7,
};

vi.mock('../../api.js', () => ({
  endpoints: {
    analytics: async (section) => {
      if (section === 'summary') return summary;
      if (section === 'severity-trend') return { points: [] };
      if (section === 'insights') return { insights: [{ type: 'info', text: 'Headache has come up twice.' }] };
      return {};
    },
    entries: async () => ({
      entries: [
        {
          id: 'e1',
          description: 'Chest tightness',
          severity: 8,
          createdAt: '2026-12-18T09:30:00.000Z',
          safetyFlags: [{ code: 'chest_pain', label: 'Chest pain' }],
        },
      ],
    }),
  },
}));

vi.mock('../../auth.jsx', () => ({
  useAuth: () => ({ user: { fullName: 'Asha Demo', patientCode: 'HT-P-2026-00001' } }),
}));

describe('the patient dashboard with entries', () => {
  test('shows the red-flag banner when an entry mentioned a warning sign', async () => {
    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    const banner = await screen.findByRole('alert');
    expect(banner).toHaveTextContent(/warning sign/i);
    expect(banner).toHaveTextContent(/2 entries mention/);
    expect(banner).toHaveTextContent(/emergency number/i);
  });

  test('shows when the last entry was', async () => {
    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    expect(await screen.findByText('Last entry')).toBeInTheDocument();
    // The date itself, not a placeholder: the summary carries it.
    expect(screen.getByText(/Dec 18, 2026/)).toBeInTheDocument();
  });
});
