/**
 * components/charts.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the two small charts the original HealthTrack drew that a list of
 * numbers cannot replace.
 *
 *   ScoreBars            one bar per severity score, 1 to 10, coloured by band.
 *                        The original drew this on the patient's Insights page and
 *                        on both of the doctor's dashboards.
 *   DailyActivityChart   entries and average severity on one day axis, as two
 *                        lines. The original called it "Daily activity".
 *
 * Both are plain SVG and divs with no chart library, so they render the same in a
 * test, in a screenshot and in a browser, and they cannot break on a dependency
 * upgrade.
 */

// The same three bands the API reports, used only for colour.
function bandClass(severity) {
  if (severity >= 7) return 'high';
  if (severity >= 4) return 'medium';
  return 'low';
}

/**
 * A bar per severity score.
 * @param {{byScore: {severity: number, count: number}[], total?: number}} props
 */
export function ScoreBars({ byScore = [], total = 0 }) {
  const max = Math.max(1, ...byScore.map((row) => row.count));

  return (
    <div className="score-bars">
      <div className="score-bars-plot">
        {byScore.map((row) => (
          <div key={row.severity} className="score-bar">
            <span className="score-bar-count">{row.count || ''}</span>
            <div className="score-bar-track">
              <div
                className={`score-bar-fill score-bar-${bandClass(row.severity)}`}
                style={{ height: `${Math.max((row.count / max) * 100, row.count ? 4 : 0)}%` }}
                title={`${row.count} ${row.count === 1 ? 'entry' : 'entries'} at ${row.severity}/10`}
              />
            </div>
            <span className="score-bar-label">{row.severity}</span>
          </div>
        ))}
      </div>
      <p className="score-bars-axis">Severity score{total ? ` · ${total} ${total === 1 ? 'entry' : 'entries'}` : ''}</p>
    </div>
  );
}

/**
 * Entries per day and the average severity that day, on one axis of days.
 * @param {{points: {date: string, entries: number, averageSeverity: number|null}[], days: number}} props
 */
export function DailyActivityChart({ points = [], days = 14 }) {
  const width = 720;
  const height = 220;
  const padding = { top: 16, right: 34, bottom: 28, left: 34 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  const maxEntries = Math.max(1, ...points.map((point) => point.entries));
  const step = points.length > 1 ? plotWidth / (points.length - 1) : 0;

  const x = (index) => padding.left + index * step;
  const yEntries = (value) => padding.top + plotHeight - (value / maxEntries) * plotHeight;
  const ySeverity = (value) => padding.top + plotHeight - (value / 10) * plotHeight;

  const entryLine = points.map((point, index) => `${x(index)},${yEntries(point.entries)}`).join(' ');
  const severityLine = points
    .map((point, index) => (point.averageSeverity === null ? null : `${x(index)},${ySeverity(point.averageSeverity)}`))
    .filter(Boolean)
    .join(' ');

  // Every third day is labelled, so the axis stays readable at phone width.
  const labelEvery = Math.max(1, Math.ceil(points.length / 7));

  return (
    <div className="daily-chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Entries and average severity per day, last ${days} days`}>
        {/* Horizontal guides at 0, half and full height of the entries scale */}
        {[0, 0.5, 1].map((fraction) => (
          <line
            key={fraction}
            x1={padding.left}
            x2={width - padding.right}
            y1={padding.top + plotHeight * fraction}
            y2={padding.top + plotHeight * fraction}
            className="daily-grid"
          />
        ))}

        <polyline points={entryLine} className="daily-line daily-line-entries" />
        {severityLine && <polyline points={severityLine} className="daily-line daily-line-severity" />}

        {points.map((point, index) => (
          <g key={point.date}>
            <circle cx={x(index)} cy={yEntries(point.entries)} r="2.6" className="daily-dot daily-dot-entries" />
            {point.averageSeverity !== null && (
              <circle cx={x(index)} cy={ySeverity(point.averageSeverity)} r="2.6" className="daily-dot daily-dot-severity" />
            )}
            {index % labelEvery === 0 && (
              <text x={x(index)} y={height - 8} textAnchor="middle" className="daily-label">
                {point.date.slice(5)}
              </text>
            )}
          </g>
        ))}

        <text x={padding.left - 6} y={padding.top + 4} textAnchor="end" className="daily-label">{maxEntries}</text>
        <text x={width - padding.right + 6} y={padding.top + 4} className="daily-label">10</text>
      </svg>
      <div className="daily-legend">
        <span className="daily-key daily-key-entries" /> Entries per day
        <span className="daily-key daily-key-severity" /> Average severity
      </div>
    </div>
  );
}
