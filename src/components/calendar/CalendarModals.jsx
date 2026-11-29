import React from 'react';
import TaskModal from '../TaskModal';
import VoiceInputModal from '../VoiceInputModal';
import HelpModal from '../HelpModal';

export default function CalendarModals({
  showModal,
  selectedDate,
  timeSlots,
  initialFromTime,
  initialToTime,
  editingTask,
  secretMode,
  showVoiceInput,
  showHelp,
  currentDate,
  onSaveTask,
  onDeleteTask,
  onCloseTaskModal,
  onCloseVoiceInput,
  onCloseHelp,
  onTasksCreated
}) {
  return (
    <>
      <TaskModal
        show={showModal}
        onClose={onCloseTaskModal}
        selectedDate={selectedDate}
        onSave={onSaveTask}
        timeSlots={timeSlots}
        initialFromTime={initialFromTime}
        initialToTime={initialToTime}
        editingTask={editingTask}
        secretMode={secretMode}
        onDelete={onDeleteTask}
      />

      <VoiceInputModal 
        show={showVoiceInput}
        onClose={onCloseVoiceInput}
        currentDate={currentDate}
        onTasksCreated={onTasksCreated}
      />

      {showHelp && <HelpModal onClose={onCloseHelp} />}
    </>
  );
}
