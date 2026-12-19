/**
 * components/TrendChart.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the severity trend line.
 *
 * Written as plain SVG instead of pulling in a chart library, for two reasons:
 * the chart is one line and a few dots, and a 20-line SVG can be explained in an
 * interview where "it is a chart library" cannot. It is also responsive: the SVG
 * scales to its container width.
 *
 * Input: points = [{ createdAt, severity, description }], oldest first.
 */

import { formatDateTime } from '../format.js';

// The drawing area inside the SVG viewBox.
const WIDTH = 720;
const HEIGHT = 260;
const PADDING = { top: 16, right: 20, bottom: 34, left: 34 };

// Severity always runs 1-10, so the vertical axis is fixed.
const MIN_SCORE = 0;
const MAX_SCORE = 10;

// The "worth reviewing" line, matching the server's high severity threshold.
const THRESHOLD = 7;

export default function TrendChart({ points = [], threshold = THRESHOLD }) {
  // An empty chart is not useful: say so instead of drawing axes with nothing on them.
  if (points.length === 0) {
    return <p className="chart-empty">No entries yet, so there is no trend to draw.</p>;
  }

  // Plot area size, after the padding.
  const plotWidth = WIDTH - PADDING.left - PADDING.right;
  const plotHeight = HEIGHT - PADDING.top - PADDING.bottom;

  // Map a data point to an x/y position.
  // x spreads evenly across the width; y is the severity scaled to the plot height.
  // A single point sits in the middle rather than on the left edge.
  const xFor = (index) =>
    PADDING.left + (points.length === 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth);
  const yFor = (severity) =>
    PADDING.top + plotHeight - ((severity - MIN_SCORE) / (MAX_SCORE - MIN_SCORE)) * plotHeight;

  // The line and the filled area under it.
  const linePath = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${xFor(index)} ${yFor(point.severity)}`).join(' ');
  const areaPath = `${linePath} L ${xFor(points.length - 1)} ${PADDING.top + plotHeight} L ${xFor(0)} ${PADDING.top + plotHeight} Z`;

  // Horizontal grid lines and their labels at 0, 2, 4, 6, 8, 10.
  const gridLines = [0, 2, 4, 6, 8, 10];

  // Only three date labels are drawn, so they never overlap.
  const labelIndexes = points.length <= 2 ? points.map((_, index) => index) : [0, Math.floor((points.length - 1) / 2), points.length - 1];

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`Severity trend across ${points.length} entries`}>
        {/* Grid lines and the severity scale */}
        {gridLines.map((score) => (
          <g key={score}>
            <line
              x1={PADDING.left}
              x2={WIDTH - PADDING.right}
              y1={yFor(score)}
              y2={yFor(score)}
              className="chart-grid"
            />
            <text x={PADDING.left - 8} y={yFor(score) + 4} className="chart-axis" textAnchor="end">
              {score}
            </text>
          </g>
        ))}

        {/* The "worth reviewing" threshold, dashed so it reads as a guide not data */}
        <line
          x1={PADDING.left}
          x2={WIDTH - PADDING.right}
          y1={yFor(threshold)}
          y2={yFor(threshold)}
          className="chart-threshold"
        />
        <text x={WIDTH - PADDING.right} y={yFor(threshold) - 6} className="chart-threshold-label" textAnchor="end">
          review line ({threshold})
        </text>

        {/* The area under the line, then the line itself */}
        <path d={areaPath} className="chart-area" />
        <path d={linePath} className="chart-line" fill="none" />

        {/* One dot per entry. The <title> gives a tooltip on hover. */}
        {points.map((point, index) => (
          <circle key={point.id || index} cx={xFor(index)} cy={yFor(point.severity)} r={4} className="chart-dot">
            <title>{`${point.description}: ${point.severity}/10 on ${formatDateTime(point.createdAt)}`}</title>
          </circle>
        ))}

        {/* Date labels along the bottom */}
        {labelIndexes.map((index) => (
          <text key={index} x={xFor(index)} y={HEIGHT - 10} className="chart-axis" textAnchor="middle">
            {new Date(points[index].createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
          </text>
        ))}
      </svg>
    </div>
  );
}
