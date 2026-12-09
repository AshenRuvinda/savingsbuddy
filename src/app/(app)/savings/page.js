'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  PiggyBank,
  Plus,
  Pencil,
  Trash2,
  Target,
  TrendingUp,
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
  getSavingsGoals,
  createSavingsGoal,
  updateSavingsGoal,
  getSavingsRecords,
  createSavingsContribution,
  deleteSavingsContribution,
} from '@/services/savingsService';
import { calculateSavingsReserved } from '@/utils/calculations';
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

const EMPTY_GOAL = {
  title: '',
  description: '',
  target_amount: '',
  target_date: '',
  status: 'active',
};

export default function SavingsPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState(null);
  const [currency, setCurrency] = useState('LKR');
  const [dateFormat, setDateFormat] = useState('YYYY-MM-DD');
  const [monthlyTarget, setMonthlyTarget] = useState(0);

  const [goals, setGoals] = useState([]);
  const [records, setRecords] = useState([]);

  // Goal Modal
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [goalForm, setGoalForm] = useState(EMPTY_GOAL);
  const [savingGoal, setSavingGoal] = useState(false);

  // Contribution Modal
  const [contribGoal, setContribGoal] = useState(null);
  const [contribForm, setContribForm] = useState({
    amount: '',
    date: new Date().toISOString().split('T')[0],
    note: '',
  });
  const [savingContrib, setSavingContrib] = useState(false);

  // Delete contribution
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

      const [prof, goalList, recordList] = await Promise.all([
        getProfile(supabase, user.id),
        getSavingsGoals(supabase, user.id),
        getSavingsRecords(supabase, user.id),
      ]);

      setCurrency(prof?.currency || 'LKR');
      setDateFormat(prof?.date_format || 'YYYY-MM-DD');
      setMonthlyTarget(Number(prof?.monthly_savings_target || 0));
      setGoals(goalList);
      setRecords(recordList);
    } catch (err) {
      toast.error(err.message || 'Failed to load savings.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalSaved = useMemo(() => calculateSavingsReserved(records), [records]);

  const goalTotalsMap = useMemo(() => {
    const map = {};
    for (const r of records) {
      map[r.goal_id] = (map[r.goal_id] || 0) + Number(r.amount);
    }
    return map;
  }, [records]);

  const chartData = useMemo(() => {
    return goals
      .filter((g) => g.status !== 'archived')
      .map((g) => ({
        name: g.title.length > 16 ? `${g.title.slice(0, 14)}…` : g.title,
        Saved: Math.round((goalTotalsMap[g.id] || 0) * 100) / 100,
        Target: Math.round(Number(g.target_amount) * 100) / 100,
      }));
  }, [goals, goalTotalsMap]);

  const openAddGoal = () => {
    setEditingGoal(null);
    setGoalForm(EMPTY_GOAL);
    setGoalModalOpen(true);
  };

  const openEditGoal = (goal) => {
    setEditingGoal(goal);
    setGoalForm({
      title: goal.title,
      description: goal.description || '',
      target_amount: String(goal.target_amount),
      target_date: goal.target_date || '',
      status: goal.status || 'active',
    });
    setGoalModalOpen(true);
  };

  const handleSaveGoal = async (e) => {
    e.preventDefault();
    const err = validatePositiveAmount(goalForm.target_amount, 'Target amount');
    if (err) {
      toast.error(err);
      return;
    }

    setSavingGoal(true);
    try {
      const supabase = createClient();
      if (editingGoal) {
        const updated = await updateSavingsGoal(supabase, userId, editingGoal.id, goalForm);
        setGoals((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
        toast.success('Savings goal updated.');
      } else {
        const created = await createSavingsGoal(supabase, userId, goalForm);
        setGoals((prev) => [created, ...prev]);
        toast.success('Savings goal created.');
      }
      setGoalModalOpen(false);
    } catch (error) {
      toast.error(error.message || 'Failed to save goal.');
    } finally {
      setSavingGoal(false);
    }
  };

  const openContribModal = (goal) => {
    setContribGoal(goal);
    setContribForm({
      amount: '',
      date: new Date().toISOString().split('T')[0],
      note: '',
    });
  };

  const handleAddContrib = async (e) => {
    e.preventDefault();
    const err = validatePositiveAmount(contribForm.amount, 'Contribution amount');
    if (err) {
      toast.error(err);
      return;
    }

    setSavingContrib(true);
    try {
      const supabase = createClient();
      const created = await createSavingsContribution(supabase, userId, {
        ...contribForm,
        goal_id: contribGoal.id,
      });
      setRecords((prev) => [created, ...prev]);
      toast.success(`Added contribution to "${contribGoal.title}".`);
      setContribGoal(null);
    } catch (error) {
      toast.error(error.message || 'Failed to add contribution.');
    } finally {
      setSavingContrib(false);
    }
  };

  const handleDeleteContrib = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const supabase = createClient();
      await deleteSavingsContribution(supabase, userId, deleteTarget.id);
      setRecords((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast.success('Contribution removed.');
    } catch (error) {
      toast.error(error.message || 'Failed to remove contribution.');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading savings goals..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Savings Goals
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Create savings targets, record contributions, and track your reserved savings
          </p>
        </div>
        <Button onClick={openAddGoal}>
          <Plus className="h-4 w-4" />
          New Savings Goal
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total Savings Reserved
              </p>
              <PiggyBank className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {formatCurrency(totalSaved, currency)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Active Goals
              </p>
              <Target className="h-4 w-4 text-sky-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {goals.filter((g) => g.status === 'active').length}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Monthly Savings Target
              </p>
              <TrendingUp className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {formatCurrency(monthlyTarget, currency)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Progress Chart */}
      {chartData.length > 0 && (
        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Goal Progress Overview
            </h2>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                <Bar dataKey="Saved" fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Target" fill="#cbd5e1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Goals Grid */}
      {goals.length === 0 ? (
        <EmptyState
          icon={PiggyBank}
          title="No savings goals yet"
          description="Set a goal like Emergency Fund or New Laptop and start contributing."
          action={
            <Button size="sm" onClick={openAddGoal}>
              <Plus className="h-4 w-4" />
              New Savings Goal
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {goals.map((goal) => {
            const saved = goalTotalsMap[goal.id] || 0;
            const target = Number(goal.target_amount);
            const remaining = Math.max(0, target - saved);
            const pct = Math.min(100, Math.round((saved / target) * 100));

            return (
              <Card key={goal.id}>
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                          {goal.title}
                        </h3>
                        <Badge variant={goal.status === 'active' ? 'success' : 'default'}>
                          {goal.status}
                        </Badge>
                      </div>
                      {goal.description && (
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                          {goal.description}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditGoal(goal)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                      aria-label="Edit goal"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-300">
                        Saved: <strong>{formatCurrency(saved, currency)}</strong> ({pct}%)
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Target: {formatCurrency(target, currency)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>Remaining: {formatCurrency(remaining, currency)}</span>
                      {goal.target_date && (
                        <span>Target Date: {formatDate(goal.target_date, dateFormat)}</span>
                      )}
                    </div>
                  </div>

                  {goal.status === 'active' && (
                    <div className="flex justify-end pt-1">
                      <Button size="sm" onClick={() => openContribModal(goal)}>
                        <Plus className="h-3.5 w-3.5" />
                        Add Contribution
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Recent Contributions */}
      {records.length > 0 && (
        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Contribution History
            </h2>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500 dark:text-slate-400">
                    <th className="py-3 pr-4">Goal</th>
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 pr-4">Note</th>
                    <th className="py-3 pr-4 text-right">Amount</th>
                    <th className="py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {records.map((rec) => (
                    <tr key={rec.id}>
                      <td className="py-3 pr-4 font-medium text-slate-900 dark:text-slate-100">
                        {rec.savings_goals?.title || 'Goal'}
                      </td>
                      <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                        {formatDate(rec.date, dateFormat)}
                      </td>
                      <td className="py-3 pr-4 text-slate-500 dark:text-slate-400">
                        {rec.note || '—'}
                      </td>
                      <td className="py-3 pr-4 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(rec.amount, currency)}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rec)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 cursor-pointer"
                          aria-label="Delete contribution"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Goal Modal */}
      <Modal
        isOpen={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title={editingGoal ? 'Edit Savings Goal' : 'New Savings Goal'}
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          <Input
            id="goal-title"
            label="Goal Title"
            value={goalForm.title}
            onChange={(e) => setGoalForm({ ...goalForm, title: e.target.value })}
            placeholder="e.g. Emergency Fund"
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="goal-target"
              type="number"
              min="1"
              step="0.01"
              label={`Target Amount (${currency})`}
              value={goalForm.target_amount}
              onChange={(e) => setGoalForm({ ...goalForm, target_amount: e.target.value })}
              required
            />
            <Input
              id="goal-date"
              type="date"
              label="Target Date (Optional)"
              value={goalForm.target_date}
              onChange={(e) => setGoalForm({ ...goalForm, target_date: e.target.value })}
            />
          </div>
          {editingGoal && (
            <div className="space-y-1.5">
              <label
                htmlFor="goal-status"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Status
              </label>
              <select
                id="goal-status"
                value={goalForm.status}
                onChange={(e) => setGoalForm({ ...goalForm, status: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
              >
                <option value="active">Active</option>
                <option value="completed">Completed</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          )}
          <div className="space-y-1.5">
            <label
              htmlFor="goal-desc"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Description (Optional)
            </label>
            <textarea
              id="goal-desc"
              rows={2}
              value={goalForm.description}
              onChange={(e) => setGoalForm({ ...goalForm, description: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setGoalModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingGoal}>
              {editingGoal ? 'Update Goal' : 'Create Goal'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Contribution Modal */}
      <Modal
        isOpen={Boolean(contribGoal)}
        onClose={() => setContribGoal(null)}
        title={`Add Contribution — ${contribGoal?.title}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddContrib} className="space-y-4">
          <Input
            id="contrib-amount"
            type="number"
            min="0.01"
            step="0.01"
            label={`Amount (${currency})`}
            value={contribForm.amount}
            onChange={(e) => setContribForm({ ...contribForm, amount: e.target.value })}
            required
          />
          <Input
            id="contrib-date"
            type="date"
            label="Date"
            value={contribForm.date}
            onChange={(e) => setContribForm({ ...contribForm, date: e.target.value })}
            required
          />
          <Input
            id="contrib-note"
            label="Note (Optional)"
            value={contribForm.note}
            onChange={(e) => setContribForm({ ...contribForm, note: e.target.value })}
            placeholder="Monthly deposit"
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setContribGoal(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingContrib}>
              Save Contribution
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Contribution Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteContrib}
        title="Delete Contribution"
        message="Are you sure you want to remove this savings contribution?"
        confirmText="Delete"
        loading={deleting}
      />
    </div>
  );
}
