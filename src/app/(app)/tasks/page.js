'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Plus,
  Search,
  Pencil,
  Trash2,
  Archive,
  AlertTriangle,
  Receipt,
  LayoutGrid,
  List,
  ArrowRight,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getProfile } from '@/services/profileService';
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  getTasks,
  createTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
} from '@/services/taskService';
import {
  PAYMENT_METHODS,
  getCategories,
  getTransactions,
  createTransaction,
} from '@/services/expenseService';
import {
  calculateTaskActualSpending,
  calculateRemainingTaskBudget,
  calculateOutstandingTaskReservations,
} from '@/utils/calculations';
import { formatCurrency } from '@/utils/currency';
import { formatDate } from '@/utils/dateHelpers';
import { validateNonNegativeAmount, validatePositiveAmount } from '@/utils/validations';
import { useToast } from '@/context/ToastContext';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import EmptyState from '@/components/ui/EmptyState';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

const EMPTY_TASK = {
  title: '',
  description: '',
  allocated_budget: '0',
  priority: 'medium',
  status: 'todo',
  due_date: '',
};

export default function TasksPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState(null);
  const [currency, setCurrency] = useState('LKR');
  const [dateFormat, setDateFormat] = useState('YYYY-MM-DD');

  const [tasks, setTasks] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);

  const [viewMode, setViewMode] = useState('list'); // list | kanban
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('active'); // active | all | completed | archived

  // Task Modal
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [taskForm, setTaskForm] = useState(EMPTY_TASK);
  const [savingTask, setSavingTask] = useState(false);

  // Quick Task Expense Modal
  const [expenseTask, setExpenseTask] = useState(null);
  const [expForm, setExpForm] = useState({
    title: '',
    amount: '',
    category_id: '',
    payment_method: 'cash',
    description: '',
  });
  const [savingExp, setSavingExp] = useState(false);

  // Delete / Archive confirmation
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setUserId(user.id);

      const [prof, taskList, txList, catList] = await Promise.all([
        getProfile(supabase, user.id),
        getTasks(supabase, user.id),
        getTransactions(supabase, user.id),
        getCategories(supabase, user.id),
      ]);

      setCurrency(prof?.currency || 'LKR');
      setDateFormat(prof?.date_format || 'YYYY-MM-DD');
      setTasks(taskList);
      setTransactions(txList);
      setCategories(catList);
    } catch (err) {
      toast.error(err.message || 'Failed to load tasks.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const outstandingReservations = useMemo(
    () => calculateOutstandingTaskReservations(tasks, transactions),
    [tasks, transactions]
  );

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (statusFilter === 'active' && !['todo', 'in_progress'].includes(t.status)) {
        return false;
      }
      if (statusFilter === 'completed' && t.status !== 'completed') return false;
      if (statusFilter === 'archived' && !['archived', 'cancelled'].includes(t.status)) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchTitle = t.title.toLowerCase().includes(q);
        const matchDesc = (t.description || '').toLowerCase().includes(q);
        if (!matchTitle && !matchDesc) return false;
      }
      return true;
    });
  }, [tasks, statusFilter, search]);

  const openAddTask = () => {
    setEditingTask(null);
    setTaskForm(EMPTY_TASK);
    setTaskModalOpen(true);
  };

  const openEditTask = (task) => {
    setEditingTask(task);
    setTaskForm({
      title: task.title,
      description: task.description || '',
      allocated_budget: String(task.allocated_budget ?? 0),
      priority: task.priority || 'medium',
      status: task.status || 'todo',
      due_date: task.due_date || '',
    });
    setTaskModalOpen(true);
  };

  const handleSaveTask = async (e) => {
    e.preventDefault();
    const err = validateNonNegativeAmount(taskForm.allocated_budget, 'Allocated budget');
    if (err) {
      toast.error(err);
      return;
    }

    setSavingTask(true);
    try {
      const supabase = createClient();
      if (editingTask) {
        const updated = await updateTask(supabase, userId, editingTask.id, taskForm);
        setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        toast.success('Task updated.');
      } else {
        const created = await createTask(supabase, userId, taskForm);
        setTasks((prev) => [created, ...prev]);
        toast.success('Task created.');
      }
      setTaskModalOpen(false);
    } catch (error) {
      toast.error(error.message || 'Failed to save task.');
    } finally {
      setSavingTask(false);
    }
  };

  const handleMoveStatus = async (task, newStatus) => {
    try {
      const supabase = createClient();
      const updated = await updateTaskStatus(supabase, userId, task.id, newStatus);
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      if (newStatus === 'completed' || newStatus === 'cancelled') {
        toast.info('Task updated. Any unused allocated budget has been released.');
      } else {
        toast.success(`Moved to ${newStatus.replace('_', ' ')}.`);
      }
    } catch (error) {
      toast.error(error.message || 'Failed to update task status.');
    }
  };

  const handleDeleteOrArchive = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const hasExpenses = transactions.some((tx) => tx.task_id === deleteTarget.id);

    try {
      const supabase = createClient();
      if (hasExpenses) {
        const updated = await updateTaskStatus(
          supabase,
          userId,
          deleteTarget.id,
          'archived'
        );
        setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        toast.info('Task has linked expenses, so it was archived instead of deleted.');
      } else {
        await deleteTask(supabase, userId, deleteTarget.id);
        setTasks((prev) => prev.filter((t) => t.id !== deleteTarget.id));
        toast.success('Task deleted.');
      }
      setDeleteTarget(null);
    } catch (error) {
      toast.error(error.message || 'Failed to remove task.');
    } finally {
      setDeleting(false);
    }
  };

  const openTaskExpenseModal = (task) => {
    setExpenseTask(task);
    setExpForm({
      title: '',
      amount: '',
      category_id: categories[0]?.id || '',
      payment_method: 'cash',
      description: '',
    });
  };

  const handleAddTaskExpense = async (e) => {
    e.preventDefault();
    const err = validatePositiveAmount(expForm.amount, 'Amount');
    if (err) {
      toast.error(err);
      return;
    }

    setSavingExp(true);
    try {
      const supabase = createClient();
      const created = await createTransaction(supabase, userId, {
        ...expForm,
        task_id: expenseTask.id,
        date: new Date().toISOString(),
      });
      setTransactions((prev) => [created, ...prev]);
      toast.success(`Expense linked to "${expenseTask.title}".`);
      setExpenseTask(null);
    } catch (error) {
      toast.error(error.message || 'Failed to record task expense.');
    } finally {
      setSavingExp(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading tasks & budgets..." />;

  const renderBudgetBar = (task) => {
    const allocated = Number(task.allocated_budget || 0);
    if (allocated <= 0) return null;

    const spent = calculateTaskActualSpending(task.id, transactions);
    const remaining = calculateRemainingTaskBudget(allocated, spent);
    const pct = Math.min(100, Math.round((spent / allocated) * 100));
    const rawPct = Math.round((spent / allocated) * 100);

    let barColor = 'bg-emerald-500';
    let warningText = null;
    if (rawPct > 100) {
      barColor = 'bg-rose-500';
      warningText = `Over budget by ${formatCurrency(Math.abs(remaining), currency)}`;
    } else if (rawPct >= 90) {
      barColor = 'bg-rose-500';
      warningText = `${rawPct}% of budget used`;
    } else if (rawPct >= 75) {
      barColor = 'bg-amber-500';
      warningText = `${rawPct}% of budget used`;
    }

    return (
      <div className="mt-3 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            Spent: <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(spent, currency)}</strong> / {formatCurrency(allocated, currency)}
          </span>
          <span className={remaining < 0 ? 'font-semibold text-rose-600' : 'text-emerald-600 dark:text-emerald-400 font-medium'}>
            {remaining >= 0 ? `${formatCurrency(remaining, currency)} left` : `-${formatCurrency(Math.abs(remaining), currency)}`}
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
        </div>
        {warningText && (
          <p className="flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-3.5 w-3.5" />
            {warningText}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Tasks & Budget Allocation
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Organize tasks, allocate budgets, and track spending against each task
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Budgets
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                viewMode === 'kanban'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Kanban
            </button>
          </div>
          <Button onClick={openAddTask}>
            <Plus className="h-4 w-4" />
            New Task
          </Button>
        </div>
      </div>

      {/* Summary Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Reserved Task Budget
            </p>
            <p className="mt-2 text-2xl font-bold text-sky-600 dark:text-sky-400">
              {formatCurrency(outstandingReservations, currency)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Active unspent allocations
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active Tasks
            </p>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {tasks.filter((t) => ['todo', 'in_progress'].includes(t.status)).length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Completed Tasks
            </p>
            <p className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {tasks.filter((t) => t.status === 'completed').length}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          />
        </div>
        {viewMode === 'list' && (
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'active', label: 'Active' },
              { id: 'completed', label: 'Completed' },
              { id: 'archived', label: 'Archived / Cancelled' },
              { id: 'all', label: 'All' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
                  statusFilter === f.id
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* View Content */}
      {viewMode === 'list' ? (
        filteredTasks.length === 0 ? (
          <EmptyState
            icon={CheckSquare}
            title="No tasks found"
            description="Create a task with an optional budget to track spending and progress."
            action={
              <Button size="sm" onClick={openAddTask}>
                <Plus className="h-4 w-4" />
                New Task
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredTasks.map((task) => {
              const priorityObj =
                TASK_PRIORITIES.find((p) => p.value === task.priority) || TASK_PRIORITIES[1];
              const hasExpenses = transactions.some((tx) => tx.task_id === task.id);

              return (
                <Card key={task.id}>
                  <CardContent className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                            {task.title}
                          </h3>
                          <Badge variant={priorityObj.variant}>{priorityObj.label}</Badge>
                          <Badge>{task.status.replace('_', ' ')}</Badge>
                        </div>
                        {task.description && (
                          <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-2">
                            {task.description}
                          </p>
                        )}
                        {task.due_date && (
                          <p className="mt-1 text-xs text-slate-400">
                            Due: {formatDate(task.due_date, dateFormat)}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {['todo', 'in_progress'].includes(task.status) && (
                          <button
                            type="button"
                            onClick={() => openTaskExpenseModal(task)}
                            className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                            title="Record task expense"
                          >
                            <Receipt className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditTask(task)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                          title="Edit task"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(task)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 cursor-pointer"
                          title={hasExpenses ? 'Archive task' : 'Delete task'}
                        >
                          {hasExpenses ? (
                            <Archive className="h-4 w-4" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {renderBudgetBar(task)}

                    {['todo', 'in_progress'].includes(task.status) && (
                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
                        {task.status === 'todo' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleMoveStatus(task, 'in_progress')}
                          >
                            Start
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleMoveStatus(task, 'completed')}
                        >
                          Mark Completed
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : (
        /* Kanban Board */
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { id: 'todo', title: 'To Do', next: 'in_progress', nextLabel: 'In Progress' },
            { id: 'in_progress', title: 'In Progress', next: 'completed', nextLabel: 'Complete' },
            { id: 'completed', title: 'Completed', next: null, nextLabel: null },
          ].map((col) => {
            const colTasks = tasks.filter((t) => {
              if (t.status !== col.id) return false;
              if (search.trim()) {
                return t.title.toLowerCase().includes(search.toLowerCase());
              }
              return true;
            });

            return (
              <div
                key={col.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/40 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {col.title}
                  </h3>
                  <Badge>{colTasks.length}</Badge>
                </div>

                {colTasks.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    No tasks in {col.title}
                  </p>
                ) : (
                  colTasks.map((task) => {
                    const priorityObj =
                      TASK_PRIORITIES.find((p) => p.value === task.priority) ||
                      TASK_PRIORITIES[1];
                    return (
                      <Card key={task.id}>
                        <CardContent className="p-4 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">
                              {task.title}
                            </p>
                            <Badge variant={priorityObj.variant}>{priorityObj.label}</Badge>
                          </div>
                          {Number(task.allocated_budget) > 0 && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Budget: {formatCurrency(task.allocated_budget, currency)}
                            </p>
                          )}
                          <div className="flex items-center justify-between pt-2">
                            <button
                              type="button"
                              onClick={() => openEditTask(task)}
                              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                            >
                              Edit
                            </button>
                            {col.next && (
                              <button
                                type="button"
                                onClick={() => handleMoveStatus(task, col.next)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 cursor-pointer"
                              >
                                {col.nextLabel}
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Task Modal */}
      <Modal
        isOpen={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        title={editingTask ? 'Edit Task' : 'New Task'}
      >
        <form onSubmit={handleSaveTask} className="space-y-4">
          <Input
            id="task-title"
            label="Task Title"
            value={taskForm.title}
            onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
            placeholder="e.g. Purchase a new laptop"
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="task-budget"
              type="number"
              min="0"
              step="0.01"
              label={`Allocated Budget (${currency})`}
              value={taskForm.allocated_budget}
              onChange={(e) =>
                setTaskForm({ ...taskForm, allocated_budget: e.target.value })
              }
            />
            <Input
              id="task-due"
              type="date"
              label="Due Date"
              value={taskForm.due_date}
              onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="task-priority"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Priority
              </label>
              <select
                id="task-priority"
                value={taskForm.priority}
                onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              >
                {TASK_PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="task-status"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Status
              </label>
              <select
                id="task-status"
                value={taskForm.status}
                onChange={(e) => setTaskForm({ ...taskForm, status: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              >
                {TASK_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="task-desc"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Description (Optional)
            </label>
            <textarea
              id="task-desc"
              rows={2}
              value={taskForm.description}
              onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setTaskModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingTask}>
              {editingTask ? 'Update Task' : 'Create Task'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Quick Task Expense Modal */}
      <Modal
        isOpen={Boolean(expenseTask)}
        onClose={() => setExpenseTask(null)}
        title={`Record Expense for "${expenseTask?.title}"`}
      >
        <form onSubmit={handleAddTaskExpense} className="space-y-4">
          <Input
            id="exp-title"
            label="Expense Title"
            value={expForm.title}
            onChange={(e) => setExpForm({ ...expForm, title: e.target.value })}
            placeholder="e.g. Laptop charger"
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="exp-amount"
              type="number"
              min="0.01"
              step="0.01"
              label={`Amount (${currency})`}
              value={expForm.amount}
              onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
              required
            />
            <div className="space-y-1.5">
              <label
                htmlFor="exp-cat"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Category
              </label>
              <select
                id="exp-cat"
                value={expForm.category_id}
                onChange={(e) => setExpForm({ ...expForm, category_id: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="exp-method"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Payment Method
            </label>
            <select
              id="exp-method"
              value={expForm.payment_method}
              onChange={(e) => setExpForm({ ...expForm, payment_method: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setExpenseTask(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingExp}>
              Record Expense
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete / Archive Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteOrArchive}
        title={
          transactions.some((tx) => tx.task_id === deleteTarget?.id)
            ? 'Archive Task'
            : 'Delete Task'
        }
        message={
          transactions.some((tx) => tx.task_id === deleteTarget?.id)
            ? `"${deleteTarget?.title}" has linked expenses. Archiving will preserve all historical spending and release any unused budget.`
            : `Are you sure you want to permanently delete "${deleteTarget?.title}"?`
        }
        confirmText={
          transactions.some((tx) => tx.task_id === deleteTarget?.id)
            ? 'Archive'
            : 'Delete'
        }
        loading={deleting}
      />
    </div>
  );
}
