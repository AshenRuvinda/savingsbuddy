'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, BarChart3 } from 'lucide-react';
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
import { getIncomeRecords } from '@/services/incomeService';
import { getTransactions } from '@/services/expenseService';
import { getTasks } from '@/services/taskService';
import { getSavingsRecords } from '@/services/savingsService';
import {
  calculateTotalIncome,
  calculateTotalExpenses,
  calculateTaskActualSpending,
  calculateSavingsReserved,
} from '@/utils/calculations';
import { formatCurrency } from '@/utils/currency';
import { useToast } from '@/context/ToastContext';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export default function ReportsPage() {
  const toast = useToast();
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [loading, setLoading] = useState(true);
  const [currency, setCurrency] = useState('LKR');

  const [incomeRecords, setIncomeRecords] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [savingsRecords, setSavingsRecords] = useState([]);

  const loadData = useCallback(async () => {
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const [prof, inc, txs, tsk, sav] = await Promise.all([
        getProfile(supabase, user.id),
        getIncomeRecords(supabase, user.id),
        getTransactions(supabase, user.id),
        getTasks(supabase, user.id),
        getSavingsRecords(supabase, user.id),
      ]);

      setCurrency(prof?.currency || 'LKR');
      setIncomeRecords(inc);
      setTransactions(txs);
      setTasks(tsk);
      setSavingsRecords(sav);
    } catch (err) {
      toast.error(err.message || 'Failed to load reports.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const monthlyComparisonData = useMemo(() => {
    return MONTHS.map((label, idx) => {
      const m = idx + 1;
      const mInc = incomeRecords.filter((r) => {
        const d = new Date(r.received_date);
        return d.getFullYear() === selectedYear && d.getMonth() + 1 === m;
      });
      const mExp = transactions.filter((t) => {
        const d = new Date(t.date);
        return d.getFullYear() === selectedYear && d.getMonth() + 1 === m;
      });
      return {
        month: label,
        Income: calculateTotalIncome(mInc),
        Expenses: calculateTotalExpenses(mExp),
      };
    });
  }, [incomeRecords, transactions, selectedYear]);

  const yearlyIncome = useMemo(
    () =>
      calculateTotalIncome(
        incomeRecords.filter((r) => new Date(r.received_date).getFullYear() === selectedYear)
      ),
    [incomeRecords, selectedYear]
  );

  const yearlyExpenses = useMemo(
    () =>
      calculateTotalExpenses(
        transactions.filter((t) => new Date(t.date).getFullYear() === selectedYear)
      ),
    [transactions, selectedYear]
  );

  const yearlySavings = useMemo(
    () =>
      calculateSavingsReserved(
        savingsRecords.filter((s) => new Date(s.date).getFullYear() === selectedYear)
      ),
    [savingsRecords, selectedYear]
  );

  const taskBudgetData = useMemo(() => {
    return tasks
      .filter((t) => Number(t.allocated_budget) > 0)
      .slice(0, 8)
      .map((t) => ({
        name: t.title.length > 14 ? `${t.title.slice(0, 12)}…` : t.title,
        Allocated: Number(t.allocated_budget),
        Actual: calculateTaskActualSpending(t.id, transactions),
      }));
  }, [tasks, transactions]);

  const handleExportCSV = () => {
    const rows = [
      ['Month', 'Year', `Income (${currency})`, `Expenses (${currency})`],
      ...monthlyComparisonData.map((row) => [
        row.month,
        selectedYear,
        row.Income.toFixed(2),
        row.Expenses.toFixed(2),
      ]),
    ];

    const csvContent = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `savingsbuddy-report-${selectedYear}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${selectedYear} financial report to CSV.`);
  };

  if (loading) return <LoadingSpinner label="Generating financial reports..." />;

  const years = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Reports & Analytics
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Yearly income vs expenses, task budget performance, and CSV export
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            aria-label="Select year"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <Button variant="outline" onClick={handleExportCSV}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Yearly Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
              {selectedYear} Total Income
            </p>
            <p className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {formatCurrency(yearlyIncome, currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
              {selectedYear} Total Expenses
            </p>
            <p className="mt-2 text-2xl font-bold text-rose-600 dark:text-rose-400">
              {formatCurrency(yearlyExpenses, currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase text-slate-500 dark:text-slate-400">
              {selectedYear} Savings Contributions
            </p>
            <p className="mt-2 text-2xl font-bold text-amber-600 dark:text-amber-400">
              {formatCurrency(yearlySavings, currency)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Monthly Income vs Expenses Chart */}
      <Card>
        <CardHeader>
          <h2 className="text-base font-semibold flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-emerald-600" />
            {selectedYear} Monthly Income vs Expenses
          </h2>
        </CardHeader>
        <CardContent className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyComparisonData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip formatter={(v) => formatCurrency(v, currency)} />
              <Bar dataKey="Income" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Expenses" fill="#f43f5e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Task Budget vs Actual Spending */}
      {taskBudgetData.length > 0 && (
        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold">
              Task Budget vs Actual Spending
            </h2>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={taskBudgetData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                <Bar dataKey="Allocated" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Actual" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
