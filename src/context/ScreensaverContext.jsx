import { createContext, useContext, useState, useEffect } from 'react';
import { useIdleScreensaver } from '../hooks/useIdleScreensaver';
import ScreensaverModal from '../components/ScreensaverModal';
import { formatDateInputValue } from '../utils/dateUtils';

const API_URL = 'http://localhost:3001/api';

const ScreensaverContext = createContext({
  isLecturePlaying: false,
  setIsLecturePlaying: () => {},
});

export function ScreensaverProvider({ children }) {
  const [isLecturePlaying, setIsLecturePlaying] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const { showScreensaver } = useIdleScreensaver(60000, isLecturePlaying);

  useEffect(() => {
    if (!showScreensaver) return;

    const today = new Date();
    setCurrentDate(today);

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const dayAfter = new Date(today);
    dayAfter.setDate(dayAfter.getDate() + 2);

    const startDate = formatDateInputValue(yesterday);
    const endDate = formatDateInputValue(dayAfter);

    let cancelled = false;
    fetch(`${API_URL}/calendar-tasks?startDate=${startDate}&endDate=${endDate}`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.success && Array.isArray(data.tasks)) {
          setTasks(data.tasks);
        }
      })
      .catch(() => {
        // Keep existing or empty tasks if backend is unavailable
      });

    return () => {
      cancelled = true;
    };
  }, [showScreensaver]);

  return (
    <ScreensaverContext.Provider value={{ isLecturePlaying, setIsLecturePlaying }}>
      {children}
      <ScreensaverModal
        show={showScreensaver}
        tasks={tasks}
        currentDate={currentDate}
      />
    </ScreensaverContext.Provider>
  );
}

export function useScreensaver() {
  return useContext(ScreensaverContext);
}
