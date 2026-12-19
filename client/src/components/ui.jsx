/**
 * components/ui.jsx
 * -----------------------------------------------------------------------------
 * Purpose: the small set of building blocks every page is made from, so the
 * pages read like layout and the styling lives in one place.
 *
 * Nothing here knows about the API. These are pure presentation components that
 * take props and render markup.
 */

/** A white panel with an optional heading and right-hand actions. */
export function Card({ title, subtitle, actions, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-head">
          <div>
            {title && <h2 className="card-title">{title}</h2>}
            {subtitle && <p className="card-subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

/** One number with a label, used across the dashboards. */
export function StatCard({ label, value, hint, tone = 'default' }) {
  return (
    <div className={`stat stat-${tone}`}>
      <p className="stat-label">{label}</p>
      <p className="stat-value">{value}</p>
      {hint && <p className="stat-hint">{hint}</p>}
    </div>
  );
}

/**
 * A button in one of three looks: primary (teal), ghost (outlined), danger.
 * `loading` disables it and shows "Working…", which also stops a double submit.
 */
export function Button({ variant = 'primary', loading = false, children, className = '', ...props }) {
  return (
    <button className={`btn btn-${variant} ${className}`} disabled={loading || props.disabled} {...props}>
      {loading ? 'Working…' : children}
    </button>
  );
}

/** A labelled form row. `error` is the message the server sent for this field. */
export function Field({ label, htmlFor, error, hint, children }) {
  return (
    <div className={`field ${error ? 'field-error' : ''}`}>
      <label className="field-label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint && !error && <p className="field-hint">{hint}</p>}
      {error && <p className="field-message">{error}</p>}
    </div>
  );
}

/** A thin wrapper so every input gets the same class. */
export function Input({ className = '', ...props }) {
  return <input className={`input ${className}`} {...props} />;
}

/** Multi-line input for notes. */
export function Textarea({ className = '', ...props }) {
  return <textarea className={`input textarea ${className}`} {...props} />;
}

/** Dropdown. Pass <option> children. */
export function Select({ className = '', children, ...props }) {
  return (
    <select className={`input ${className}`} {...props}>
      {children}
    </select>
  );
}

/** A coloured message box. Tones: info, success, warning, danger. */
export function Alert({ tone = 'info', title, children }) {
  return (
    <div className={`alert alert-${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
      {title && <p className="alert-title">{title}</p>}
      {children && <div className="alert-body">{children}</div>}
    </div>
  );
}

/** The severity number as a coloured pill: green 1-3, amber 4-6, red 7-10. */
export function SeverityPill({ value }) {
  const tone = value >= 7 ? 'high' : value >= 4 ? 'medium' : 'low';
  return <span className={`pill pill-${tone}`}>{value}/10</span>;
}

/**
 * One bar in a list of counts, scaled against the largest value in the list.
 * Used for symptom frequency and the severity mix, so the two portals draw the
 * same picture.
 */
export function Bar({ value, max, tone = 'default' }) {
  const percent = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className={`mini-bar mini-bar-${tone}`}>
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}

/** A small status chip. */
export function Badge({ tone = 'neutral', children }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

/** A horizontal bar showing a 0-1 score. */
export function ScoreBar({ value }) {
  const percent = Math.round((value || 0) * 100);
  return (
    <div className="score">
      <div className="score-track">
        <div className="score-fill" style={{ width: `${percent}%` }} />
      </div>
      <span className="score-value">{percent}%</span>
    </div>
  );
}

/**
 * The model's vote share is often low on real entries, because a person types two
 * words where a training row has ten symptoms. When fewer than half the trees
 * agree, say so plainly instead of letting a number look like a conclusion.
 */
export function ConfidenceNote({ score }) {
  if (score === null || score === undefined || score >= 0.5) return null;
  return (
    <p className="low-confidence">
      Fewer than half the trees agree on this pattern, so treat it as a weak signal rather than a likely condition.
    </p>
  );
}

/** Shown while a page is fetching. */
export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="spinner-wrap" role="status">
      <div className="spinner" />
      <span>{label}</span>
    </div>
  );
}

/** Shown when a list is empty, with an optional action. */
export function EmptyState({ title, children, action }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {children && <p className="empty-body">{children}</p>}
      {action}
    </div>
  );
}
