/**
 * src/pages/patient/Dashboard.test.jsx
 * -----------------------------------------------------------------------------
 * Purpose: a patient with no entries sees one clear starting point, not a page of
 * zeros. That empty state is the difference between "this is broken" and "this is
 * new", so it is worth a test.
 */

import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Dashboard from './Dashboard.jsx';

const emptySummary = {
  totalEntries: 0,
  latestSeverity: null,
  latestDescription: null,
  entriesLast7Days: 0,
  averageSeverityLast7Days: null,
  highSeverityEntries: 0,
  highSeverityThreshold: 7,
};

vi.mock('../../api.js', () => ({
  endpoints: {
    analytics: async (section) => {
      if (section === 'summary') return emptySummary;
      if (section === 'severity-trend') return { points: [] };
      return { insights: [] };
    },
    entries: async () => ({ entries: [] }),
  },
}));

vi.mock('../../auth.jsx', () => ({
  useAuth: () => ({ user: { fullName: 'Farid Fictional', patientCode: 'HT-P-2026-00006' } }),
}));

describe('the patient dashboard', () => {
  test('shows the empty state instead of a page of zeros', async () => {
    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    expect(await screen.findByText('Start with one symptom')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Record your first symptom' })).toHaveAttribute('href', '/app/record');
    // The headline numbers belong to a patient who has entries.
    expect(screen.queryByText('Total entries')).toBeNull();
  });
});
