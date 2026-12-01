import React, { useEffect, useRef } from 'react';
import { formatDateStr } from '../mobileCalendarApi';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const HOUR_HEIGHT = 44;
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function toMinutes(timeStr) {
  if (!timeStr) return 0;
  const [h, m] = String(timeStr).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export default function MobileWeekView({
  weekDays,
  selectedDate,
  tasks,
  now,
  onSelectDay,
  onTaskClick,
  onSlotClick
}) {
  const scrollRef = useRef(null);
  const todayStr = formatDateStr(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  useEffect(() => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollTop = 7 * HOUR_HEIGHT;
  }, [weekDays]);

  return (
    <div className="m-week-view">
      <div className="m-week-header-grid">
        <div className="m-week-time-gutter" />
        {weekDays.map((d) => {
          const ds = formatDateStr(d);
          const isToday = ds === todayStr;
          const isSelected = ds === selectedDate;
          return (
            <button
              key={ds}
              type="button"
              className={`m-week-col-head ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}`}
              onClick={() => onSelectDay(ds)}
            >
              <span>{DAY_SHORT[d.getDay()]}</span>
              <strong>{d.getDate()}</strong>
            </button>
          );
        })}
      </div>

      <div className="m-week-scroll" ref={scrollRef}>
        <div className="m-week-body-grid" style={{ height: `${24 * HOUR_HEIGHT}px` }}>
          <div className="m-week-time-col">
            {HOURS.map((h) => (
              <div key={h} className="m-week-hour-label" style={{ height: `${HOUR_HEIGHT}px` }}>
                {String(h).padStart(2, '0')}
              </div>
            ))}
          </div>

          {weekDays.map((d) => {
            const ds = formatDateStr(d);
            const isToday = ds === todayStr;
            const colTasks = tasks.filter((t) => t.task_date === ds && !t.is_hidden);
            return (
              <div key={ds} className={`m-week-day-col ${isToday ? 'today' : ''}`}>
                {HOURS.map((h) => (
                  <div
                    key={h}
                    className="m-week-slot"
                    style={{ height: `${HOUR_HEIGHT}px` }}
                    onClick={() => onSlotClick(ds, `${String(h).padStart(2, '0')}:00`)}
                  />
                ))}

                {isToday && (
                  <div
                    className="m-week-now-line"
                    style={{ top: `${(nowMinutes / 60) * HOUR_HEIGHT}px` }}
                  />
                )}

                {colTasks.map((task) => {
                  const startMin = toMinutes(task.from_time);
                  const endMin = Math.max(startMin + 30, toMinutes(task.to_time));
                  const top = (startMin / 60) * HOUR_HEIGHT;
                  const height = Math.max(18, ((endMin - startMin) / 60) * HOUR_HEIGHT);
                  return (
                    <div
                      key={task.id}
                      className="m-week-event"
                      style={{
                        top: `${top}px`,
                        height: `${height}px`,
                        backgroundColor: task.color || '#e3f2fd'
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onTaskClick(task);
                      }}
                    >
                      {task.title}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
