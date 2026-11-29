import { useState, useMemo } from 'react'
import TodoModal from './TodoModal'
import { getWeekDays, getCurrentRange, formatDateInputValue } from '../utils/dateUtils'

const TodoList = ({ todoItems, currentDate, currentView, onAdd, onToggle, onDelete, onUpdate }) => {
  const [showModal, setShowModal] = useState(false)
  const [targetDate, setTargetDate] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [editText, setEditText] = useState('')

  const weekDays = useMemo(() => {
    const baseDate = currentDate || new Date()
    if (currentView === 'current') {
      return getCurrentRange(baseDate).days
    }
    return getWeekDays(baseDate)
  }, [currentDate, currentView])

  const generalTodos = useMemo(() => {
    return todoItems.filter((todo) => !todo.todo_date)
  }, [todoItems])

  const todosByDate = useMemo(() => {
    const map = {}
    todoItems.forEach((todo) => {
      if (todo.todo_date) {
        if (!map[todo.todo_date]) map[todo.todo_date] = []
        map[todo.todo_date].push(todo)
      }
    })
    return map
  }, [todoItems])

  const openAddModal = (dateStr = null) => {
    setTargetDate(dateStr)
    setShowModal(true)
  }

  const handleEdit = (todo) => {
    setEditingId(todo.id)
    setEditText(todo.title)
  }

  const handleSaveEdit = () => {
    if (editText.trim()) {
      onUpdate(editingId, editText)
      setEditingId(null)
      setEditText('')
    }
  }

  const handleCancelEdit = () => {
    setEditingId(null)
    setEditText('')
  }

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      handleSaveEdit()
    } else if (e.key === 'Escape') {
      handleCancelEdit()
    }
  }

  const renderTodoItems = (items, emptyText) => (
    <div className="todo-list">
      {items.map((todo) => (
        <div key={todo.id} className={`todo-item ${todo.completed ? 'completed' : ''}`}>
          <input
            type="checkbox"
            checked={todo.completed || false}
            onChange={() => onToggle(todo.id, !todo.completed)}
            className="todo-checkbox"
          />
          {editingId === todo.id ? (
            <input
              type="text"
              className="todo-edit-input"
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              onBlur={handleSaveEdit}
              onKeyDown={handleKeyPress}
              autoFocus
            />
          ) : (
            <span
              className="todo-text"
              onClick={() => !todo.completed && handleEdit(todo)}
              title={todo.completed ? 'Complete todos cannot be edited' : 'Click to edit'}
            >
              {todo.title}
              {todo.is_recurring && <span className="todo-recurring-badge" title={`Recurring (${todo.recurrence_type})`}> ↻</span>}
            </span>
          )}
          {editingId === todo.id ? (
            <>
              <button className="save-todo-btn" onClick={handleSaveEdit}>✓</button>
              <button className="cancel-todo-btn" onClick={handleCancelEdit}>✕</button>
            </>
          ) : (
            <button className="delete-todo-btn" onClick={() => onDelete(todo.id)}>×</button>
          )}
        </div>
      ))}
      {items.length === 0 && (
        <div className="no-todos">{emptyText}</div>
      )}
    </div>
  )

  return (
    <>
      <div className="todo-section">
        <div className="todo-column todo-column-general">
          <div className="todo-header">
            <h3>To-Do List</h3>
            <button className="add-todo-btn" onClick={() => openAddModal(null)}>+ Add</button>
          </div>
          {renderTodoItems(generalTodos, 'No general items')}
        </div>

        {weekDays.map((day) => {
          const dateStr = formatDateInputValue(day)
          const dayTodos = todosByDate[dateStr] || []
          const isToday = day.toDateString() === new Date().toDateString()
          const dayLabel = `${day.toLocaleDateString('en-US', { weekday: 'short' })} ${day.getDate()}`

          return (
            <div key={dateStr} className={`todo-column ${isToday ? 'todo-column-today' : ''}`}>
              <div className="todo-header">
                <h3>{dayLabel}</h3>
                <button className="add-todo-btn" onClick={() => openAddModal(dateStr)} title={`Add to-do for ${dayLabel}`}>+</button>
              </div>
              {renderTodoItems(dayTodos, 'No tasks')}
            </div>
          )
        })}
      </div>

      <TodoModal
        show={showModal}
        onClose={() => setShowModal(false)}
        onAdd={onAdd}
        targetDate={targetDate}
      />
    </>
  )
}

export default TodoList