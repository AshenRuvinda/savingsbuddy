'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Receipt,
  Plus,
  Search,
  Pencil,
  Trash2,
  Tag,
  Filter,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { createClient } from '@/lib/supabase/client';
import { getProfile } from '@/services/profileService';
import {
  PAYMENT_METHODS,
  getCategories,
  createCategory,
  getTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
} from '@/services/expenseService';
import { calculateTotalExpenses } from '@/utils/calculations';
import { formatCurrency } from '@/utils/currency';
import { formatDate } from '@/utils/dateHelpers';
import { validatePositiveAmount } from '@/utils/validations';
import { useToast } from '@/context/ToastContext';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import EmptyState from '@/components/ui/EmptyState';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

const toLocalDatetimeInput = (isoString) => {
  const d = isoString ? new Date(isoString) : new Date();
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
};

export default function ExpensesPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState(null);
  const [currency, setCurrency] = useState('LKR');
  const [dateFormat, setDateFormat] = useState('YYYY-MM-DD');

  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [tasks, setTasks] = useState([]);

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [periodFilter, setPeriodFilter] = useState('monthly'); // daily | weekly | monthly | all

  // Expense Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    title: '',
    amount: '',
    category_id: '',
    task_id: '',
    payment_method: 'cash',
    date: toLocalDatetimeInput(),
    description: '',
  });

  // Category Modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [savingCat, setSavingCat] = useState(false);

  // Delete confirmation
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

      const [prof, cats, txs, taskRes] = await Promise.all([
        getProfile(supabase, user.id),
        getCategories(supabase, user.id),
        getTransactions(supabase, user.id),
        supabase
          .from('tasks')
          .select('id, title, allocated_budget, status')
          .eq('user_id', user.id)
          .in('status', ['todo', 'in_progress']),
      ]);

      setCurrency(prof?.currency || 'LKR');
      setDateFormat(prof?.date_format || 'YYYY-MM-DD');
      setCategories(cats);
      setTransactions(txs);
      setTasks(taskRes.data || []);
    } catch (err) {
      toast.error(err.message || 'Failed to load expenses.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredTransactions = useMemo(() => {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(startOfDay);
    startOfWeek.setDate(startOfDay.getDate() - startOfDay.getDay());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    return transactions.filter((tx) => {
      const txDate = new Date(tx.date);
      if (periodFilter === 'daily' && txDate < startOfDay) return false;
      if (periodFilter === 'weekly' && txDate < startOfWeek) return false;
      if (periodFilter === 'monthly' && txDate < startOfMonth) return false;

      if (categoryFilter !== 'all' && tx.category_id !== categoryFilter) {
        return false;
      }

      if (search.trim()) {
        const q = search.toLowerCase();
        const matchTitle = tx.title.toLowerCase().includes(q);
        const matchDesc = (tx.description || '').toLowerCase().includes(q);
        if (!matchTitle && !matchDesc) return false;
      }

      return true;
    });
  }, [transactions, periodFilter, categoryFilter, search]);

  const filteredTotal = useMemo(
    () => calculateTotalExpenses(filteredTransactions),
    [filteredTransactions]
  );

  const categoryChartData = useMemo(() => {
    const map = {};
    for (const tx of filteredTransactions) {
      const name = tx.categories?.name || 'Uncategorized';
      map[name] = (map[name] || 0) + Number(tx.amount);
    }
    return Object.entries(map)
      .map(([name, total]) => ({ name, total: Math.round(total * 100) / 100 }))
      .sort((a, b) => b.total - a.total);
  }, [filteredTransactions]);

  const openAddModal = () => {
    setEditingTx(null);
    setForm({
      title: '',
      amount: '',
      category_id: categories[0]?.id || '',
      task_id: '',
      payment_method: 'cash',
      date: toLocalDatetimeInput(),
      description: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (tx) => {
    setEditingTx(tx);
    setForm({
      title: tx.title,
      amount: String(tx.amount),
      category_id: tx.category_id || '',
      task_id: tx.task_id || '',
      payment_method: tx.payment_method || 'cash',
      date: toLocalDatetimeInput(tx.date),
      description: tx.description || '',
    });
    setModalOpen(true);
  };

  const handleSubmitTx = async (e) => {
    e.preventDefault();
    const err = validatePositiveAmount(form.amount, 'Amount');
    if (err) {
      toast.error(err);
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      if (editingTx) {
        const updated = await updateTransaction(supabase, userId, editingTx.id, form);
        setTransactions((prev) =>
          prev.map((t) => (t.id === updated.id ? updated : t))
        );
        toast.success('Expense updated.');
      } else {
        const created = await createTransaction(supabase, userId, form);
        setTransactions((prev) => [created, ...prev]);
        toast.success('Expense recorded.');
      }
      setModalOpen(false);
    } catch (error) {
      toast.error(error.message || 'Failed to save expense.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTx = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const supabase = createClient();
      await deleteTransaction(supabase, userId, deleteTarget.id);
      setTransactions((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast.success('Expense deleted.');
    } catch (error) {
      toast.error(error.message || 'Failed to delete expense.');
    } finally {
      setDeleting(false);
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setSavingCat(true);
    try {
      const supabase = createClient();
      const created = await createCategory(supabase, userId, newCatName);
      setCategories((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name))
      );
      setNewCatName('');
      setCatModalOpen(false);
      toast.success(`Category "${created.name}" added.`);
    } catch (error) {
      toast.error(error.message || 'Failed to create category.');
    } finally {
      setSavingCat(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading expenses..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Daily Expenses
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Record everyday spending, manage categories, and link purchases to task budgets
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setCatModalOpen(true)}>
            <Tag className="h-4 w-4" />
            New Category
          </Button>
          <Button onClick={openAddModal}>
            <Plus className="h-4 w-4" />
            Add Expense
          </Button>
        </div>
      </div>

      {/* Summary + Category Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-1">
          <CardContent className="p-6 flex flex-col justify-between h-full">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total ({periodFilter})
              </p>
              <p className="mt-2 text-3xl font-bold text-rose-600 dark:text-rose-400">
                {formatCurrency(filteredTotal, currency)}
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {filteredTransactions.length} transaction
                {filteredTransactions.length === 1 ? '' : 's'}
              </p>
            </div>
            {categoryChartData[0] && (
              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Top Spending Category
                </p>
                <p className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                  {categoryChartData[0].name} —{' '}
                  {formatCurrency(categoryChartData[0].total, currency)}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Category-wise Spending
            </h2>
          </CardHeader>
          <CardContent className="h-56">
            {categoryChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                No expense data for the selected filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(val) => formatCurrency(val, currency)}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                  />
                  <Bar dataKey="total" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Filters & Expense History */}
      <Card>
        <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {['daily', 'weekly', 'monthly', 'all'].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriodFilter(p)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium capitalize transition-colors cursor-pointer ${
                  periodFilter === p
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search expenses..."
                className="w-full sm:w-52 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <Filter className="h-4 w-4 text-slate-400 shrink-0" />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {filteredTransactions.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No expenses found"
              description="Record your first expense or adjust your filters."
              action={
                <Button size="sm" onClick={openAddModal}>
                  <Plus className="h-4 w-4" />
                  Add Expense
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500 dark:text-slate-400">
                    <th className="py-3 pr-4">Expense</th>
                    <th className="py-3 pr-4">Category</th>
                    <th className="py-3 pr-4">Linked Task</th>
                    <th className="py-3 pr-4">Method</th>
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 pr-4 text-right">Amount</th>
                    <th className="py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {filteredTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {tx.title}
                        </p>
                        {tx.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs">
                            {tx.description}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge>{tx.categories?.name || 'Uncategorized'}</Badge>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-300">
                        {tx.tasks?.title ? (
                          <Badge variant="info">{tx.tasks.title}</Badge>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 pr-4 capitalize text-slate-600 dark:text-slate-300">
                        {(tx.payment_method || 'cash').replace('_', ' ')}
                      </td>
                      <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                        {formatDate(tx.date, dateFormat)}
                      </td>
                      <td className="py-3 pr-4 text-right font-semibold text-rose-600 dark:text-rose-400">
                        {formatCurrency(tx.amount, currency)}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(tx)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                            aria-label="Edit expense"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(tx)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 cursor-pointer"
                            aria-label="Delete expense"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add/Edit Expense Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTx ? 'Edit Expense' : 'Add Expense'}
      >
        <form onSubmit={handleSubmitTx} className="space-y-4">
          <Input
            id="tx-title"
            label="Expense Title"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="e.g. Groceries at Keells"
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="tx-amount"
              type="number"
              min="0.01"
              step="0.01"
              label={`Amount (${currency})`}
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              required
            />

            <div className="space-y-1.5">
              <label
                htmlFor="tx-category"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Category
              </label>
              <select
                id="tx-category"
                value={form.category_id}
                onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="tx-date"
              type="datetime-local"
              label="Date & Time"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              required
            />

            <div className="space-y-1.5">
              <label
                htmlFor="tx-method"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Payment Method
              </label>
              <select
                id="tx-method"
                value={form.payment_method}
                onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tx-task"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Link to Active Task (Optional)
            </label>
            <select
              id="tx-task"
              value={form.task_id}
              onChange={(e) => setForm({ ...form, task_id: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            >
              <option value="">None (General Expense)</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({formatCurrency(t.allocated_budget, currency)})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tx-desc"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Description (Optional)
            </label>
            <textarea
              id="tx-desc"
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              {editingTx ? 'Update Expense' : 'Save Expense'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* New Category Modal */}
      <Modal
        isOpen={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Create Custom Category"
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleCreateCategory} className="space-y-4">
          <Input
            id="cat-name"
            label="Category Name"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="e.g. Subscriptions"
            required
          />
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setCatModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingCat}>
              Create
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteTx}
        title="Delete Expense"
        message={`Are you sure you want to delete "${deleteTarget?.title}"?`}
        confirmText="Delete"
        loading={deleting}
      />
    </div>
  );
}
