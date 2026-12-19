/**
 * src/pages/doctor/Model.test.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the model page shows the facts the API reports, including the limits.
 *
 * The page exists so a clinician can read what the score is not. A test that only
 * checked the title would miss that, so this one checks the accuracy, the version
 * and one limitation line.
 */

import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import DoctorModel from './Model.jsx';

vi.mock('../../api.js', () => ({
  endpoints: {
    modelInfo: async () => ({
      model: {
        version: 'healthtrack-js-rf-280-v1',
        algorithm: 'Random Forest (280 decision trees, written in JavaScript)',
        trainedAt: '2026-12-19T18:14:25.123Z',
        symptomCount: 132,
        conditionCount: 41,
        trainingRows: 4920,
        testRows: 42,
        testAccuracy: 0.9762,
        dataset: 'Kaggle dataset',
        symptoms: ['Headache', 'Cough'],
        conditions: ['Fungal infection', 'Impetigo'],
        limitations: ['The score is the share of trees voting for a condition, not a calibrated probability.'],
        disclaimer: 'Educational decision support, not a diagnosis.',
      },
    }),
  },
}));

describe('the model page', () => {
  test('shows the model version, accuracy and its limits', async () => {
    render(<DoctorModel />);

    // The version appears twice on the page: once in the subtitle and once in the
    // facts table, so this checks it is there rather than that it is unique.
    expect((await screen.findAllByText(/healthtrack-js-rf-280-v1/)).length).toBeGreaterThan(0);
    // The accuracy also appears twice (a headline card and the facts table).
    expect(screen.getAllByText('97.6%').length).toBeGreaterThan(0);
    expect(screen.getByText('132')).toBeInTheDocument();
    expect(screen.getAllByText('41').length).toBeGreaterThan(0);
    expect(screen.getByText(/not a calibrated probability/)).toBeInTheDocument();
    expect(screen.getByText('Headache')).toBeInTheDocument();
  });
});
