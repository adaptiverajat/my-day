import React, { useEffect, useRef } from 'react';
import { formatDateStr } from '../mobileCalendarApi';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const HOUR_HEIGHT = 52;

function toMinutes(timeStr) {
  if (!timeStr) return 0;
  const [h, m] = String(timeStr).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function formatHourLabel(hour) {
  if (hour === 0) return '12 AM';
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return '12 PM';
  return `${hour - 12} PM`;
}

export default function MobileDayView({ selectedDate, tasks, now, onTaskClick, onSlotClick }) {
  const scrollRef = useRef(null);
  const todayStr = formatDateStr(now);
  const isToday = selectedDate === todayStr;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  useEffect(() => {
    if (!scrollRef.current) return;
    const targetMinutes = isToday ? Math.max(0, nowMinutes - 120) : 7 * 60;
    scrollRef.current.scrollTop = (targetMinutes / 60) * HOUR_HEIGHT;
  }, [selectedDate, isToday]);

  const dayTasks = tasks.filter((t) => t.task_date === selectedDate && !t.is_hidden);

  return (
    <div className="m-day-view" ref={scrollRef}>
      <div className="m-day-grid" style={{ height: `${24 * HOUR_HEIGHT}px` }}>
        {HOURS.map((hour) => (
          <div
            key={hour}
            className="m-hour-row"
            style={{ top: `${hour * HOUR_HEIGHT}px`, height: `${HOUR_HEIGHT}px` }}
            onClick={() => onSlotClick(selectedDate, `${String(hour).padStart(2, '0')}:00`)}
          >
            <span className="m-hour-label">{formatHourLabel(hour)}</span>
            <div className="m-hour-line" />
          </div>
        ))}

        {isToday && (
          <div
            className="m-now-line"
            style={{ top: `${(nowMinutes / 60) * HOUR_HEIGHT}px` }}
          >
            <span className="m-now-dot" />
          </div>
        )}

        <div className="m-day-events-layer">
          {dayTasks.map((task) => {
            const startMin = toMinutes(task.from_time);
            const endMin = Math.max(startMin + 25, toMinutes(task.to_time));
            const top = (startMin / 60) * HOUR_HEIGHT;
            const height = Math.max(24, ((endMin - startMin) / 60) * HOUR_HEIGHT);
            return (
              <div
                key={task.id}
                className="m-grid-event"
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
                <div className="m-grid-event-title">
                  {task.is_recurring ? '🔁 ' : ''}
                  {task.title}
                </div>
                {height >= 38 && (
                  <div className="m-grid-event-time">
                    {String(task.from_time).slice(0, 5)} – {String(task.to_time).slice(0, 5)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
