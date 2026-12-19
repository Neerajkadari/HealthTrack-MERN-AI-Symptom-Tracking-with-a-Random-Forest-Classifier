/**
 * services/analytics.js
 * -----------------------------------------------------------------------------
 * Purpose: every calculation the dashboards show, in one place.
 *
 * None of this is machine learning. These are plain counts, averages and
 * comparisons over the patient's own entries, which is exactly why they can be
 * trusted and explained: you can recompute any number here by hand.
 *
 * Every function takes an array of symptom log documents (already loaded by the
 * caller) and returns plain JSON. Keeping the maths free of database calls means
 * the same functions serve the patient dashboard and the doctor's view, and they
 * can be tested without a database.
 */

const config = require('../config');

// The three severity bands used by the distribution chart.
const BANDS = [
  { band: 'Mild (1-3)', from: 1, to: 3 },
  { band: 'Moderate (4-6)', from: 4, to: 6 },
  { band: 'High (7-10)', from: 7, to: 10 },
];

/** Round to one decimal place, the precision used throughout the UI. */
function round1(value) {
  return Math.round(value * 10) / 10;
}

/** Arithmetic mean, or null for an empty list. */
function mean(values) {
  if (!values.length) return null;
  return values.reduce((total, value) => total + value, 0) / values.length;
}

/**
 * A grouping key for "the same symptom typed slightly differently":
 * lower-cased, punctuation removed, spaces collapsed. "Head ache!" and
 * "head ache" become one group.
 */
function symptomKey(description) {
  return String(description)
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The most common spelling in a group, used as the label shown to people. */
function mostCommonLabel(items) {
  const counts = new Map();
  for (const item of items) counts.set(item.description, (counts.get(item.description) || 0) + 1);
  let best = items[0].description;
  let bestCount = 0;
  for (const [label, count] of counts) {
    if (count > bestCount) {
      best = label;
      bestCount = count;
    }
  }
  return best;
}

/** Sort a copy of the entries oldest first. */
function oldestFirst(logs) {
  return [...logs].sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * The headline numbers on the dashboard: how many entries, how severe, how
 * recent, and how many needed attention.
 *
 * @param {object[]} logs symptom log documents
 * @returns {object} the summary card values
 */
function summary(logs) {
  const ordered = [...logs].sort((a, b) => b.createdAt - a.createdAt);
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const thisWeek = logs.filter((log) => log.createdAt.getTime() >= sevenDaysAgo);
  const latest = ordered[0] || null;

  return {
    totalEntries: logs.length,
    latestEntryAt: latest ? latest.createdAt.toISOString() : null,
    latestSeverity: latest ? latest.severity : null,
    latestDescription: latest ? latest.description : null,
    entriesLast7Days: thisWeek.length,
    averageSeverityLast7Days: thisWeek.length ? round1(mean(thisWeek.map((log) => log.severity))) : null,
    averageSeverityAll: logs.length ? round1(mean(logs.map((log) => log.severity))) : null,
    highSeverityEntries: logs.filter((log) => log.severity >= config.highSeverityThreshold).length,
    redFlagEntries: logs.filter((log) => (log.safetyFlags || []).length > 0).length,
    highSeverityThreshold: config.highSeverityThreshold,
  };
}

/**
 * The points of the trend chart, oldest first.
 * @param {object[]} logs
 */
function severityTrend(logs) {
  return oldestFirst(logs).map((log) => ({
    id: log._id.toString(),
    createdAt: log.createdAt.toISOString(),
    severity: log.severity,
    description: log.description,
  }));
}

/**
 * The most frequently logged symptoms, with their average severity.
 * @param {object[]} logs
 * @param {number} [top] how many to return
 */
function frequency(logs, top = 10) {
  const groups = new Map();
  for (const log of logs) {
    const key = symptomKey(log.description);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(log);
  }

  const rows = [];
  for (const items of groups.values()) {
    rows.push({
      symptom: mostCommonLabel(items),
      count: items.length,
      averageSeverity: round1(mean(items.map((item) => item.severity))),
      lastSeen: new Date(Math.max(...items.map((item) => item.createdAt.getTime()))).toISOString(),
    });
  }

  rows.sort((a, b) => b.count - a.count || a.symptom.localeCompare(b.symptom));
  return rows.slice(0, top);
}

/**
 * How many entries sit at each severity score, and how many fall in each band.
 * @param {object[]} logs
 */
function severityDistribution(logs) {
  const byScore = [];
  for (let severity = 1; severity <= 10; severity += 1) {
    byScore.push({ severity, count: logs.filter((log) => log.severity === severity).length });
  }
  return {
    byScore,
    bands: BANDS.map(({ band, from, to }) => ({
      band,
      count: logs.filter((log) => log.severity >= from && log.severity <= to).length,
    })),
    total: logs.length,
  };
}

/**
 * Describe how a series of severities moved: the average of the first half
 * against the average of the second half. A change of 1.5 points or more counts
 * as a real move; anything smaller is called stable.
 */
function describeChange(severities) {
  if (severities.length < 2) return 'insufficient data';
  const half = Math.floor(severities.length / 2);
  const firstHalf = mean(severities.slice(0, half));
  const secondHalf = mean(severities.slice(severities.length - half));
  if (secondHalf - firstHalf >= 1.5) return 'increasing';
  if (firstHalf - secondHalf >= 1.5) return 'decreasing';
  return 'stable';
}

/**
 * Symptoms logged at least twice, with how severity moved between the first and
 * the last time. This is the "pattern" view: what keeps coming back.
 */
function patterns(logs) {
  const groups = new Map();
  for (const log of oldestFirst(logs)) {
    const key = symptomKey(log.description);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(log);
  }

  const rows = [];
  for (const items of groups.values()) {
    if (items.length < 2) continue;
    const severities = items.map((item) => item.severity);
    rows.push({
      symptom: mostCommonLabel(items),
      count: items.length,
      firstSeen: items[0].createdAt.toISOString(),
      lastSeen: items[items.length - 1].createdAt.toISOString(),
      averageSeverity: round1(mean(severities)),
      firstSeverity: severities[0],
      latestSeverity: severities[severities.length - 1],
      severityChange: describeChange(severities),
    });
  }

  rows.sort((a, b) => b.count - a.count || a.symptom.localeCompare(b.symptom));
  return rows;
}

/**
 * Plain-language notes for the dashboard, built from the numbers above.
 * These are observations, not conclusions: every sentence can be checked against
 * the entries it came from.
 */
function insights(logs) {
  const notes = [];
  if (logs.length === 0) return notes;

  // 1. The three most repeated symptoms, and whether they are getting worse.
  for (const pattern of patterns(logs).slice(0, 3)) {
    notes.push({
      type: 'repeated_symptom',
      text: `"${pattern.symptom}" has been logged ${pattern.count} times (average severity ${pattern.averageSeverity}/10).`,
    });
    if (pattern.severityChange === 'increasing' || pattern.severityChange === 'decreasing') {
      notes.push({
        type: 'severity_change',
        text: `Severity for "${pattern.symptom}" appears to be ${pattern.severityChange} (from ${pattern.firstSeverity} to ${pattern.latestSeverity}).`,
      });
    }
  }

  // 2. Anything severe in the last week.
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recentHigh = logs.filter(
    (log) => log.createdAt.getTime() >= sevenDaysAgo && log.severity >= config.highSeverityThreshold
  );
  if (recentHigh.length > 0) {
    notes.push({
      type: 'high_severity',
      text: `${recentHigh.length} ${recentHigh.length === 1 ? 'entry' : 'entries'} in the last 7 days had severity ${config.highSeverityThreshold} or above and may be worth clinical review.`,
    });
  }

  // 3. The direction of travel across the last six entries.
  const ordered = oldestFirst(logs);
  if (ordered.length >= 6) {
    const latestThree = mean(ordered.slice(-3).map((log) => log.severity));
    const previousThree = mean(ordered.slice(-6, -3).map((log) => log.severity));
    if (Math.abs(latestThree - previousThree) >= 1) {
      notes.push({
        type: 'overall_change',
        text: `Average severity of the latest 3 entries (${round1(latestThree)}) is ${latestThree > previousThree ? 'higher' : 'lower'} than the 3 before them (${round1(previousThree)}).`,
      });
    }
  }

  // 4. Never leave the panel empty without saying why.
  if (notes.length === 0) {
    notes.push({
      type: 'info',
      text: 'No repeated symptoms or notable severity changes yet. More entries make patterns easier to see.',
    });
  }

  return notes;
}

/**
 * The one function the routes call: everything the dashboard needs in one object.
 * @param {object[]} logs
 */
function buildOverview(logs) {
  return {
    summary: summary(logs),
    severityTrend: severityTrend(logs),
    frequency: frequency(logs),
    severityDistribution: severityDistribution(logs),
    patterns: patterns(logs),
    insights: insights(logs),
  };
}

module.exports = {
  summary,
  severityTrend,
  frequency,
  severityDistribution,
  patterns,
  insights,
  buildOverview,
  symptomKey,
  describeChange,
};
