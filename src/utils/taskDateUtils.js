import { parseDateInputValue, formatDateInputValue } from './dateUtils';

export const isRecurrenceEndDateValid = (value, taskDate) => {
  if (!value) return true;

  const candidate = parseDateInputValue(value);
  candidate.setHours(0, 0, 0, 0);

  if (taskDate) {
    const startDate = parseDateInputValue(taskDate);
    startDate.setHours(0, 0, 0, 0);
    return candidate > startDate;
  }

  return true;
};

export const getTasksForDate = (tasks, date) => {
  if (!tasks || !date) return [];
  const localDateStr = formatDateInputValue(date);
  
  return tasks.filter(task => {
    const taskDate = parseDateInputValue(task.task_date);
    const taskLocalDateStr = formatDateInputValue(taskDate);
    return taskLocalDateStr === localDateStr;
  });
};

export const getTasksForMonth = (tasks, date) => {
  if (!tasks || !date) return [];
  const year = date.getFullYear();
  const month = date.getMonth();
  return tasks.filter(task => {
    const taskDate = parseDateInputValue(task.task_date);
    return taskDate.getFullYear() === year && taskDate.getMonth() === month;
  });
};
