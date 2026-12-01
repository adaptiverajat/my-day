import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import AppLogoMenu from './AppLogoMenu';
import DigitalClock from './DigitalClock';
import './TagReport.css';

function formatYMD(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatHoursMinutes(totalMins) {
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

function getPeriodRange(period, anchorDate) {
  if (period === 'week') {
    const start = new Date(anchorDate);
    start.setDate(start.getDate() - start.getDay());
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const label = `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
    return { startDate: formatYMD(start), endDate: formatYMD(end), label };
  }

  const start = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
  const end = new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 0);
  const label = start.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  return { startDate: formatYMD(start), endDate: formatYMD(end), label };
}

export default function TagReport() {
  const navigate = useNavigate();
  const [period, setPeriod] = useState('week');
  const [anchorDate, setAnchorDate] = useState(() => new Date());
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expandedTag, setExpandedTag] = useState(null);

  const { startDate, endDate, label } = useMemo(
    () => getPeriodRange(period, anchorDate),
    [period, anchorDate]
  );

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(
        `http://localhost:3001/api/calendar-tasks/tag-report?startDate=${startDate}&endDate=${endDate}`
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to load tag report');
      }
      setReport(data.report);
    } catch (err) {
      setError(err.message || 'Could not load report');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const shiftPeriod = (delta) => {
    setAnchorDate((prev) => {
      const next = new Date(prev);
      if (period === 'week') {
        next.setDate(next.getDate() + delta * 7);
      } else {
        next.setMonth(next.getMonth() + delta);
      }
      return next;
    });
  };

  const taggedRows = (report?.breakdown || []).filter((r) => r.tag !== 'Untagged');

  return (
    <div className="tr-page">
      <header className="tr-header">
        <AppLogoMenu
          title="Activity Tag Report"
          subtitle="Weekly & Monthly Consolidated Hours"
          currentScreen="tagReport"
        />
        <div className="tr-header-actions">
          <DigitalClock />
          <button type="button" className="tr-back-btn" onClick={() => navigate('/')}>
            ← Calendar
          </button>
        </div>
      </header>

      <main className="tr-container">
        <section className="tr-controls-card">
          <div className="tr-period-tabs">
            <button
              type="button"
              className={`tr-period-tab ${period === 'week' ? 'active' : ''}`}
              onClick={() => setPeriod('week')}
            >
              Weekly
            </button>
            <button
              type="button"
              className={`tr-period-tab ${period === 'month' ? 'active' : ''}`}
              onClick={() => setPeriod('month')}
            >
              Monthly
            </button>
          </div>

          <div className="tr-nav-row">
            <button type="button" className="tr-nav-btn" onClick={() => shiftPeriod(-1)}>
              ←
            </button>
            <span className="tr-period-label">{label}</span>
            <button type="button" className="tr-nav-btn" onClick={() => shiftPeriod(1)}>
              →
            </button>
            <button
              type="button"
              className="tr-current-btn"
              onClick={() => setAnchorDate(new Date())}
            >
              Current
            </button>
          </div>
        </section>

        {error && <div className="tr-error">⚠️ {error}</div>}

        {report && (
          <>
            <section className="tr-stats-grid">
              <div className="tr-stat-card">
                <span>Total Logged</span>
                <strong>{formatHoursMinutes(report.totalMinutes)}</strong>
                <small>{report.totalHours} hrs</small>
              </div>
              <div className="tr-stat-card">
                <span>Tagged Hours</span>
                <strong>{formatHoursMinutes(report.taggedMinutes)}</strong>
                <small>{report.taggedHours} hrs</small>
              </div>
              <div className="tr-stat-card">
                <span>Activities</span>
                <strong>{report.taskCount}</strong>
                <small>in this {period}</small>
              </div>
              <div className="tr-stat-card">
                <span>Active Tags</span>
                <strong>{taggedRows.length}</strong>
                <small>distinct tags</small>
              </div>
            </section>

            <section className="tr-table-card">
              <div className="tr-table-header">
                <h3>Consolidated Hours by Tag</h3>
                {loading && <span className="tr-loading-tag">Updating…</span>}
              </div>

              {report.breakdown.length === 0 ? (
                <div className="tr-empty">No scheduled activities found in this {period}.</div>
              ) : (
                <div className="tr-rows">
                  {report.breakdown.map((row) => {
                    const isExpanded = expandedTag === row.tag;
                    return (
                      <div key={row.tag} className="tr-tag-group">
                        <button
                          type="button"
                          className={`tr-tag-row ${row.tag === 'Untagged' ? 'untagged' : ''}`}
                          onClick={() => setExpandedTag(isExpanded ? null : row.tag)}
                        >
                          <div className="tr-tag-name-col">
                            <span className="tr-tag-pill">{row.tag}</span>
                            <span className="tr-tag-count">
                              {row.taskCount} {row.taskCount === 1 ? 'task' : 'tasks'}
                            </span>
                          </div>

                          <div className="tr-bar-col">
                            <div className="tr-bar-track">
                              <div
                                className="tr-bar-fill"
                                style={{ width: `${row.percent}%` }}
                              />
                            </div>
                          </div>

                          <div className="tr-hours-col">
                            <strong>{formatHoursMinutes(row.minutes)}</strong>
                            <span>
                              {row.hours}h ({row.percent}%)
                            </span>
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="tr-tasks-sublist">
                            {row.tasks.map((t) => (
                              <div key={t.id} className="tr-subtask-item">
                                <span
                                  className="tr-subtask-dot"
                                  style={{ backgroundColor: t.color }}
                                />
                                <span className="tr-subtask-date">{t.task_date}</span>
                                <span className="tr-subtask-time">
                                  {String(t.from_time).slice(0, 5)}–{String(t.to_time).slice(0, 5)}
                                </span>
                                <span className="tr-subtask-title">{t.title}</span>
                                <span className="tr-subtask-dur">
                                  {formatHoursMinutes(t.durationMinutes)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
