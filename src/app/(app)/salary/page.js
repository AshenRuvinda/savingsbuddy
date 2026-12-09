'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Plus,
  CheckCircle2,
  Pencil,
  Trash2,
  Calendar,
  TrendingUp,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getProfile } from '@/services/profileService';
import {
  INCOME_TYPES,
  getSalarySettings,
  upsertSalarySettings,
  getIncomeRecords,
  createIncomeRecord,
  updateIncomeRecord,
  deleteIncomeRecord,
} from '@/services/incomeService';
import { calculateTotalIncome } from '@/utils/calculations';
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

const EMPTY_FORM = {
  title: '',
  type: 'freelance',
  amount: '',
  received_date: new Date().toISOString().split('T')[0],
  status: 'received',
  description: '',
};

export default function SalaryPage() {
  const toast = useToast();
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState(null);
  const [currency, setCurrency] = useState('LKR');
  const [dateFormat, setDateFormat] = useState('YYYY-MM-DD');

  // Salary settings state
  const [expectedSalary, setExpectedSalary] = useState('');
  const [paymentDay, setPaymentDay] = useState('25');
  const [salaryDesc, setSalaryDesc] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // Income records state
  const [records, setRecords] = useState([]);
  const [activeTab, setActiveTab] = useState('all'); // all | salary | additional

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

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

      const [prof, settings, incomeList] = await Promise.all([
        getProfile(supabase, user.id),
        getSalarySettings(supabase, user.id),
        getIncomeRecords(supabase, user.id),
      ]);

      setCurrency(prof?.currency || 'LKR');
      setDateFormat(prof?.date_format || 'YYYY-MM-DD');

      if (settings) {
        setExpectedSalary(String(settings.expected_monthly_salary ?? ''));
        setPaymentDay(String(settings.payment_day ?? 25));
        setSalaryDesc(settings.description || '');
      }

      setRecords(incomeList);
    } catch (err) {
      toast.error(err.message || 'Failed to load income data.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const monthlyRecords = useMemo(() => {
    return records.filter((r) => {
      const d = new Date(r.received_date);
      return d.getFullYear() === currentYear && d.getMonth() + 1 === currentMonth;
    });
  }, [records, currentYear, currentMonth]);

  const yearlyRecords = useMemo(() => {
    return records.filter((r) => new Date(r.received_date).getFullYear() === currentYear);
  }, [records, currentYear]);

  const monthlyIncomeTotal = useMemo(
    () => calculateTotalIncome(monthlyRecords),
    [monthlyRecords]
  );

  const yearlyIncomeTotal = useMemo(
    () => calculateTotalIncome(yearlyRecords),
    [yearlyRecords]
  );

  const salaryConfirmedThisMonth = useMemo(() => {
    return monthlyRecords.some((r) => r.type === 'salary' && r.status === 'received');
  }, [monthlyRecords]);

  const filteredRecords = useMemo(() => {
    if (activeTab === 'salary') return records.filter((r) => r.type === 'salary');
    if (activeTab === 'additional') return records.filter((r) => r.type !== 'salary');
    return records;
  }, [records, activeTab]);

  const handleSaveSalarySettings = async (e) => {
    e.preventDefault();
    if (!userId) return;
    setSavingSettings(true);
    try {
      const supabase = createClient();
      await upsertSalarySettings(supabase, userId, {
        expected_monthly_salary: Number(expectedSalary) || 0,
        payment_day: Number(paymentDay) || 25,
        description: salaryDesc,
      });
      toast.success('Salary settings saved.');
    } catch (err) {
      toast.error(err.message || 'Failed to save salary settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleConfirmMonthlySalary = async () => {
    const amount = Number(expectedSalary);
    if (!amount || amount <= 0) {
      toast.warning('Please set your expected monthly salary first.');
      return;
    }

    const monthName = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    setSubmitting(true);
    try {
      const supabase = createClient();
      const created = await createIncomeRecord(supabase, userId, {
        type: 'salary',
        title: `Monthly Salary — ${monthName}`,
        amount,
        received_date: now.toISOString().split('T')[0],
        status: 'received',
        description: salaryDesc || 'Confirmed monthly salary receipt',
      });
      setRecords((prev) => [created, ...prev]);
      toast.success('Monthly salary confirmed and added to received income!');
    } catch (err) {
      toast.error(err.message || 'Failed to confirm salary.');
    } finally {
      setSubmitting(false);
    }
  };

  const openAddModal = () => {
    setEditingRecord(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (record) => {
    setEditingRecord(record);
    setForm({
      title: record.title,
      type: record.type,
      amount: String(record.amount),
      received_date: record.received_date,
      status: record.status,
      description: record.description || '',
    });
    setModalOpen(true);
  };

  const handleSubmitRecord = async (e) => {
    e.preventDefault();
    const amountErr = validatePositiveAmount(form.amount, 'Amount');
    if (amountErr) {
      toast.error(amountErr);
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      if (editingRecord) {
        const updated = await updateIncomeRecord(
          supabase,
          userId,
          editingRecord.id,
          form
        );
        setRecords((prev) =>
          prev.map((r) => (r.id === updated.id ? updated : r))
        );
        toast.success('Income record updated.');
      } else {
        const created = await createIncomeRecord(supabase, userId, form);
        setRecords((prev) => [created, ...prev]);
        toast.success('Income record added.');
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(err.message || 'Failed to save income record.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRecord = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const supabase = createClient();
      await deleteIncomeRecord(supabase, userId, deleteTarget.id);
      setRecords((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast.success('Income record deleted.');
    } catch (err) {
      toast.error(err.message || 'Failed to delete income record.');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading salary & income..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Salary & Income
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Configure your expected salary, confirm monthly receipts, and track additional income
          </p>
        </div>
        <Button onClick={openAddModal}>
          <Plus className="h-4 w-4" />
          Add Income
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                This Month&apos;s Received Income
              </p>
              <Banknote className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {formatCurrency(monthlyIncomeTotal, currency)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {currentYear} Received Income
              </p>
              <TrendingUp className="h-4 w-4 text-sky-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {formatCurrency(yearlyIncomeTotal, currency)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Expected Monthly Salary
              </p>
              <Calendar className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {formatCurrency(expectedSalary || 0, currency)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {salaryConfirmedThisMonth
                ? 'Confirmed for this month'
                : 'Not counted until confirmed'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Monthly Salary Configuration */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Monthly Salary Configuration
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Expected salary is only counted as actual income once you confirm it is received.
            </p>
          </div>
          {!salaryConfirmedThisMonth && Number(expectedSalary) > 0 && (
            <Button
              variant="primary"
              size="sm"
              onClick={handleConfirmMonthlySalary}
              loading={submitting}
            >
              <CheckCircle2 className="h-4 w-4" />
              Confirm This Month&apos;s Salary
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSaveSalarySettings}
            className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end"
          >
            <Input
              id="expectedSalary"
              type="number"
              min="0"
              step="0.01"
              label={`Expected Salary (${currency})`}
              value={expectedSalary}
              onChange={(e) => setExpectedSalary(e.target.value)}
              placeholder="150000"
            />
            <Input
              id="paymentDay"
              type="number"
              min="1"
              max="31"
              label="Payment Day (1-31)"
              value={paymentDay}
              onChange={(e) => setPaymentDay(e.target.value)}
            />
            <Input
              id="salaryDesc"
              label="Description"
              value={salaryDesc}
              onChange={(e) => setSalaryDesc(e.target.value)}
              placeholder="Primary employment"
            />
            <Button type="submit" variant="outline" loading={savingSettings}>
              Save Salary Settings
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Income History */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Income History
          </h2>
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            {[
              { id: 'all', label: 'All' },
              { id: 'salary', label: 'Salary' },
              { id: 'additional', label: 'Additional' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {filteredRecords.length === 0 ? (
            <EmptyState
              icon={Banknote}
              title="No income records yet"
              description="Confirm your monthly salary or add freelance, business, or other income."
              action={
                <Button size="sm" onClick={openAddModal}>
                  <Plus className="h-4 w-4" />
                  Add Income
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500 dark:text-slate-400">
                    <th className="py-3 pr-4">Title</th>
                    <th className="py-3 pr-4">Type</th>
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 pr-4 text-right">Amount</th>
                    <th className="py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {filteredRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {rec.title}
                        </p>
                        {rec.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs">
                            {rec.description}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-4 capitalize text-slate-600 dark:text-slate-300">
                        {rec.type.replace('_', ' ')}
                      </td>
                      <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                        {formatDate(rec.received_date, dateFormat)}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={rec.status === 'received' ? 'success' : 'warning'}>
                          {rec.status}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(rec.amount, currency)}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(rec)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                            aria-label="Edit income"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rec)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 cursor-pointer"
                            aria-label="Delete income"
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

      {/* Add / Edit Income Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRecord ? 'Edit Income Record' : 'Add Income Record'}
      >
        <form onSubmit={handleSubmitRecord} className="space-y-4">
          <Input
            id="income-title"
            label="Title"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="e.g. Web Design Project"
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="income-type"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Income Type
              </label>
              <select
                id="income-type"
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              >
                {INCOME_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <Input
              id="income-amount"
              type="number"
              min="0.01"
              step="0.01"
              label={`Amount (${currency})`}
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="income-date"
              type="date"
              label="Received Date"
              value={form.received_date}
              onChange={(e) => setForm({ ...form, received_date: e.target.value })}
              required
            />

            <div className="space-y-1.5">
              <label
                htmlFor="income-status"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Status
              </label>
              <select
                id="income-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              >
                <option value="received">Received</option>
                <option value="pending">Pending (Not counted yet)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="income-desc"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Description (Optional)
            </label>
            <textarea
              id="income-desc"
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
              {editingRecord ? 'Update Income' : 'Save Income'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteRecord}
        title="Delete Income Record"
        message={`Are you sure you want to delete "${deleteTarget?.title}"?`}
        confirmText="Delete"
        loading={deleting}
      />
    </div>
  );
}
