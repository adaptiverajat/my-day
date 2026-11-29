import React, { useState, useEffect } from 'react';

export default function DigitalClock({ time }) {
  const [localTime, setLocalTime] = useState(() => new Date());

  useEffect(() => {
    if (time) return undefined;
    const timer = setInterval(() => {
      setLocalTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, [time]);

  const displayTime = time || localTime;

  return (
    <div className="digital-clock">
      {displayTime.toLocaleTimeString('en-US', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      })}
    </div>
  );
}
