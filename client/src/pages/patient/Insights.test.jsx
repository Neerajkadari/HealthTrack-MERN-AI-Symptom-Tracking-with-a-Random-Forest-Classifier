/**
 * src/pages/patient/Insights.test.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the Insights page shows the plain counts from the patient's own
 * entries, not only the model. The frequency chart, the severity distribution and
 * the repeated-symptoms table all come from the API, so the test feeds them in and
 * checks they are on the page.
 */

import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import Insights from './Insights.jsx';

vi.mock('../../api.js', () => ({
  endpoints: {
    modelInfo: async () => ({
      model: {
        version: 'healthtrack-js-rf-280-v1',
        algorithm: 'Random Forest (280 decision trees, written in JavaScript)',
        symptomCount: 132,
        conditionCount: 41,
        trainingRows: 4920,
        testRows: 42,
        testAccuracy: 0.9762,
        dataset: 'Kaggle dataset',
        limitations: ['The score is the share of trees voting for a condition, not a calibrated probability.'],
      },
    }),
    assessments: async () => ({ assessments: [] }),
    analytics: async (section) => {
      if (section === 'frequency') {
        return { symptoms: [{ symptom: 'Headache', count: 4, averageSeverity: 5.5, lastSeen: '2026-12-18T09:30:00.000Z' }] };
      }
      if (section === 'severity-distribution') {
        return {
          byScore: [],
          bands: [
            { band: 'Mild (1-3)', count: 2 },
            { band: 'Moderate (4-6)', count: 1 },
            { band: 'High (7-10)', count: 1 },
          ],
          total: 4,
        };
      }
      if (section === 'patterns') {
        return {
          patterns: [
            {
              symptom: 'Headache',
              count: 4,
              firstSeen: '2026-12-01T09:00:00.000Z',
              lastSeen: '2026-12-18T09:30:00.000Z',
              averageSeverity: 5.5,
              firstSeverity: 4,
              latestSeverity: 7,
              severityChange: 'increasing',
            },
          ],
        };
      }
      return { insights: [{ type: 'info', text: 'Headache has come up 4 times.' }] };
    },
  },
}));

describe('the patient insights page', () => {
  test('shows the frequency chart, the severity distribution and the repeats', async () => {
    render(<Insights />);

    expect(await screen.findByText('Symptom frequency')).toBeInTheDocument();
    expect(screen.getByText('Severity distribution')).toBeInTheDocument();
    expect(screen.getByText('Repeated symptoms')).toBeInTheDocument();

    // The frequency row and the band counts come from the API, not from the page.
    expect(screen.getAllByText('Headache').length).toBeGreaterThan(0);
    expect(screen.getByText('Mild (1-3)')).toBeInTheDocument();
    expect(screen.getByText('High (7-10)')).toBeInTheDocument();

    // The repeats table states how the severity moved.
    expect(screen.getByText(/4\/10 to 7\/10/)).toBeInTheDocument();
    expect(screen.getByText(/increasing/)).toBeInTheDocument();
    expect(screen.getByText('Headache has come up 4 times.')).toBeInTheDocument();
  });
});
