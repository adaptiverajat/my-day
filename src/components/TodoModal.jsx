import { useState, useEffect } from 'react'
import { isRecurrenceEndDateValid, parseDateInputValue } from '../utils/dateUtils'

const TodoModal = ({ show, onClose, onAdd, targetDate = null }) => {
  const [newTodo, setNewTodo] = useState('')
  const [isRecurring, setIsRecurring] = useState(false)
  const [recurrenceType, setRecurrenceType] = useState('weekly')
  const [recurrenceEndDate, setRecurrenceEndDate] = useState('')
  const [recurrenceError, setRecurrenceError] = useState('')

  useEffect(() => {
    if (show) {
      setNewTodo('')
      setIsRecurring(false)
      setRecurrenceType('weekly')
      setRecurrenceEndDate('')
      setRecurrenceError('')
    }
  }, [show, targetDate])

  const handleSubmit = () => {
    if (!newTodo.trim()) return

    if (targetDate && isRecurring && recurrenceEndDate && !isRecurrenceEndDateValid(recurrenceEndDate, targetDate)) {
      setRecurrenceError('End date must be after the selected date.')
      return
    }

    onAdd({
      title: newTodo.trim(),
      todo_date: targetDate || null,
      is_recurring: Boolean(targetDate && isRecurring),
      recurrence_type: targetDate && isRecurring ? recurrenceType : 'none',
      recurrence_end_date: targetDate && isRecurring && recurrenceEndDate ? recurrenceEndDate : null
    })
    setNewTodo('')
    onClose()
  }

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      handleSubmit()
    }
  }

  if (!show) return null

  const formattedTargetDate = targetDate
    ? parseDateInputValue(targetDate).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
    : null

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content todo-modal" onClick={(e) => e.stopPropagation()}>
        <h3>{formattedTargetDate ? `Add To-Do for ${formattedTargetDate}` : 'Add To-Do Item'}</h3>
        <div className="form-group">
          <label>Task:</label>
          <input
            type="text"
            value={newTodo}
            onChange={(e) => setNewTodo(e.target.value)}
            placeholder="Enter to-do item"
            onKeyPress={handleKeyPress}
            autoFocus
          />
        </div>

        {targetDate && (
          <div className="form-group">
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => {
                  setIsRecurring(e.target.checked)
                  setRecurrenceError('')
                }}
              />
              Recurring To-Do
            </label>

            {isRecurring && (
              <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <select
                  value={recurrenceType}
                  onChange={(e) => setRecurrenceType(e.target.value)}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
                <div>
                  <label style={{ fontSize: '12px', color: '#666' }}>End Date (optional):</label>
                  <input
                    type="date"
                    value={recurrenceEndDate}
                    onChange={(e) => {
                      setRecurrenceEndDate(e.target.value)
                      if (e.target.value && !isRecurrenceEndDateValid(e.target.value, targetDate)) {
                        setRecurrenceError('End date must be after the selected date.')
                      } else {
                        setRecurrenceError('')
                      }
                    }}
                  />
                </div>
                {recurrenceError && (
                  <div style={{ color: '#dc3545', fontSize: '12px' }}>{recurrenceError}</div>
                )}
              </div>
            )}
          </div>
        )}

        <div className="modal-buttons">
          <button className="btn-cancel" onClick={onClose}>Cancel</button>
          <button className="btn-save" onClick={handleSubmit}>Add Item</button>
        </div>
      </div>
    </div>
  )
}

export default TodoModal