import { useEmployee } from '../context/employee-context'
import { useApiResource } from '../hooks/useApiResource'
import { employeeService } from '../services/employee.service'
import AppIcon from '../components/AppIcon'
import DataState from '../components/DataState'
import type { TaskItem } from '../types/employee'
import './MyActivity.css'

// Read the same task shape the Dashboard renders. Legacy payloads carry
// different key spellings, so accept any of a small list per field.
const normKey = (k: string) => k.toLowerCase().replace(/[^a-z0-9]/g, '')
const pickString = (row: Record<string, unknown>, keys: string[]): string | null => {
  const idx = new Map<string, unknown>()
  for (const [k, v] of Object.entries(row)) idx.set(normKey(k), v)
  for (const key of keys) {
    const value = idx.get(normKey(key))
    if (typeof value === 'string' && value.trim().length > 0) return value.trim()
    if (typeof value === 'number') return String(value)
  }
  return null
}
const DONE_STATUS = /^(completed|complete|closed|approved|done|processed)$/
interface TodoRow {
  text: string
  due: string
  status: string
  done: boolean
}
const toTodos = (rows: TaskItem[]): TodoRow[] =>
  rows.map((row) => {
    const status = pickString(row, ['cstatus', 'taskstatus', 'status', 'task_status']) ?? ''
    return {
      text: pickString(row, ['task_name', 'task_desc', 'description', 'docid']) ?? 'Task',
      due: pickString(row, ['duedate', 'due_date', 'target_date'])?.slice(0, 10) ?? '',
      status,
      done: DONE_STATUS.test(status.trim().toLowerCase()),
    }
  })

export default function MyActivity() {
  const { companyCode, employeeMainId } = useEmployee()
  const scopeReady = Boolean(companyCode) && employeeMainId !== null

  // Employee Tasks — same endpoint the Dashboard's To-Do list uses.
  const {
    data: taskData,
    loading: tasksLoading,
    error: tasksError,
    reload: reloadTasks,
  } = useApiResource<TaskItem[]>(
    () =>
      employeeService.tasks({
        char_companycode: companyCode as string,
        num_employeemainid: employeeMainId as number,
      }),
    [companyCode, employeeMainId],
    scopeReady,
  )
  const todos = toTodos(taskData ?? [])
  const openTodos = todos.filter((t) => !t.done)
  const doneTodos = todos.filter((t) => t.done)

  return (
    <div className="my-activity">
      <div className="view-head">
        <h1 className="view-title">My Activity</h1>
      </div>

      {/* To-Do — GET /employees/tasks (same as the Dashboard card). */}
      <div className="activity-card">
        <div className="activity-card-head">
          <span className="glass-card-label">To-Do</span>
          <span className="glass-card-tag">
            {openTodos.length} open · {doneTodos.length} done
          </span>
        </div>
        <div className="activity-list activity-list--scroll">
          <DataState
            loading={tasksLoading}
            error={tasksError}
            isEmpty={!tasksLoading && !tasksError && todos.length === 0}
            onRetry={reloadTasks}
            loadingText="Loading tasks…"
            emptyText="Nothing pending — you're all caught up."
          />
          {!tasksLoading && !tasksError && todos.length > 0 && (
            <>
              {openTodos.map((t, i) => (
                <div className="activity-todo-row" key={`open-${i}`}>
                  <span className="activity-todo-icon"><AppIcon name="pin" size={14} /></span>
                  <span className="activity-todo-text">{t.text}</span>
                  {t.due && (
                    <span className="activity-todo-due">Due {t.due}</span>
                  )}
                </div>
              ))}
              {doneTodos.length > 0 && (
                <div className="activity-todo-sep">Completed</div>
              )}
              {doneTodos.map((t, i) => (
                <div className="activity-todo-row is-done" key={`done-${i}`}>
                  <span className="activity-todo-icon"><AppIcon name="check-circle" size={14} /></span>
                  <span className="activity-todo-text">{t.text}</span>
                  {t.status && (
                    <span className="activity-todo-status">{t.status}</span>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
