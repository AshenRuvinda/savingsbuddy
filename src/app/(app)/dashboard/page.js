'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Banknote,
  Receipt,
  Wallet,
  CheckSquare,
  PiggyBank,
  Target,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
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
import { getSavingsGoals, getSavingsRecords } from '@/services/savingsService';
import {
  calculateTotalIncome,
  calculateTotalExpenses,
  calculateOutstandingTaskReservations,
  calculateSavingsReserved,
  calculateAvailableBalance,
  calculateTaskActualSpending,
} from '@/utils/calculations';
import { formatCurrency } from '@/utils/currency';
import { formatDate } from '@/utils/dateHelpers';
import { useToast } from '@/context/ToastContext';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export default function DashboardPage() {
  const toast = useToast();
  const now = new Date();

  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [loading, setLoading] = useState(true);

  const [currency, setCurrency] = useState('LKR');
  const [dateFormat, setDateFormat] = useState('YYYY-MM-DD');
  const [monthlySavingsTarget, setMonthlySavingsTarget] = useState(0);

  const [incomeRecords, setIncomeRecords] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [savingsGoals, setSavingsGoals] = useState([]);
  const [savingsRecords, setSavingsRecords] = useState([]);

  const loadAll = useCallback(async () => {
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const [prof, inc, txs, tsk, goals, savRecs] = await Promise.all([
        getProfile(supabase, user.id),
        getIncomeRecords(supabase, user.id),
        getTransactions(supabase, user.id),
        getTasks(supabase, user.id),
        getSavingsGoals(supabase, user.id),
        getSavingsRecords(supabase, user.id),
      ]);

      setCurrency(prof?.currency || 'LKR');
      setDateFormat(prof?.date_format || 'YYYY-MM-DD');
      setMonthlySavingsTarget(Number(prof?.monthly_savings_target || 0));
      setIncomeRecords(inc);
      setTransactions(txs);
      setTasks(tsk);
      setSavingsGoals(goals);
      setSavingsRecords(savRecs);
    } catch (err) {
      toast.error(err.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const monthIncome = useMemo(
    () =>
      incomeRecords.filter((r) => {
        const d = new Date(r.received_date);
        return d.getFullYear() === selectedYear && d.getMonth() + 1 === selectedMonth;
      }),
    [incomeRecords, selectedYear, selectedMonth]
  );

  const monthTransactions = useMemo(
    () =>
      transactions.filter((t) => {
        const d = new Date(t.date);
        return d.getFullYear() === selectedYear && d.getMonth() + 1 === selectedMonth;
      }),
    [transactions, selectedYear, selectedMonth]
  );

  const totalMonthlyIncome = useMemo(
    () => calculateTotalIncome(monthIncome),
    [monthIncome]
  );
  const totalMonthlyExpenses = useMemo(
    () => calculateTotalExpenses(monthTransactions),
    [monthTransactions]
  );
  const reservedTaskBudget = useMemo(
    () => calculateOutstandingTaskReservations(tasks, transactions),
    [tasks, transactions]
  );
  const totalSavings = useMemo(
    () => calculateSavingsReserved(savingsRecords),
    [savingsRecords]
  );
  const availableBalance = useMemo(
    () =>
      calculateAvailableBalance({
        incomeRecords,
        transactions,
        tasks,
        savingsRecords,
      }),
    [incomeRecords, transactions, tasks, savingsRecords]
  );

  const incomeVsExpenseData = useMemo(
    () => [
      {
        name: `${MONTHS[selectedMonth - 1].slice(0, 3)} ${selectedYear}`,
        Income: totalMonthlyIncome,
        Expenses: totalMonthlyExpenses,
      },
    ],
    [selectedMonth, selectedYear, totalMonthlyIncome, totalMonthlyExpenses]
  );

  const dailySpendingData = useMemo(() => {
    const map = {};
    for (const tx of monthTransactions) {
      const day = new Date(tx.date).getDate();
      map[day] = (map[day] || 0) + Number(tx.amount);
    }
    return Object.entries(map)
      .map(([day, amount]) => ({
        day: `Day ${day}`,
        dayNum: Number(day),
        amount: Math.round(amount * 100) / 100,
      }))
      .sort((a, b) => a.dayNum - b.dayNum);
  }, [monthTransactions]);

  const categoryBreakdown = useMemo(() => {
    const map = {};
    for (const tx of monthTransactions) {
      const name = tx.categories?.name || 'Uncategorized';
      map[name] = (map[name] || 0) + Number(tx.amount);
    }
    return Object.entries(map)
      .map(([name, total]) => ({ name, total: Math.round(total * 100) / 100 }))
      .sort((a, b) => b.total - a.total);
  }, [monthTransactions]);

  const taskWarnings = useMemo(() => {
    return tasks
      .filter((t) => ['todo', 'in_progress'].includes(t.status) && Number(t.allocated_budget) > 0)
      .map((t) => {
        const spent = calculateTaskActualSpending(t.id, transactions);
        const pct = Math.round((spent / Number(t.allocated_budget)) * 100);
        return { ...t, spent, pct };
      })
      .filter((t) => t.pct >= 75);
  }, [tasks, transactions]);

  if (loading) return <LoadingSpinner label="Loading your financial dashboard..." />;

  const summaryCards = [
    {
      title: 'Total Monthly Income',
      value: formatCurrency(totalMonthlyIncome, currency),
      icon: Banknote,
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-50 dark:bg-emerald-950/60',
    },
    {
      title: 'Total Monthly Expenses',
      value: formatCurrency(totalMonthlyExpenses, currency),
      icon: Receipt,
      color: 'text-rose-600 dark:text-rose-400',
      bg: 'bg-rose-50 dark:bg-rose-950/60',
    },
    {
      title: 'Available Balance',
      value: formatCurrency(availableBalance, currency),
      icon: Wallet,
      color: availableBalance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600',
      bg: 'bg-emerald-50 dark:bg-emerald-950/60',
    },
    {
      title: 'Reserved Task Budget',
      value: formatCurrency(reservedTaskBudget, currency),
      icon: CheckSquare,
      color: 'text-sky-600 dark:text-sky-400',
      bg: 'bg-sky-50 dark:bg-sky-950/60',
    },
    {
      title: 'Total Savings',
      value: formatCurrency(totalSavings, currency),
      icon: PiggyBank,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-50 dark:bg-amber-950/60',
    },
    {
      title: 'Monthly Savings Target',
      value: formatCurrency(monthlySavingsTarget, currency),
      icon: Target,
      color: 'text-indigo-600 dark:text-indigo-400',
      bg: 'bg-indigo-50 dark:bg-indigo-950/60',
    },
  ];

  const years = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Financial Dashboard
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Real-time overview of your income, expenses, task reservations, and savings
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            aria-label="Select month"
          >
            {MONTHS.map((m, idx) => (
              <option key={m} value={idx + 1}>
                {m}
              </option>
            ))}
          </select>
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
        </div>
      </div>

      {/* 6 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {summaryCards.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.title}>
              <CardContent className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {c.title}
                  </p>
                  <p className={`mt-1.5 text-2xl font-bold ${c.color}`}>{c.value}</p>
                </div>
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${c.bg} ${c.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Task Budget Warnings */}
      {taskWarnings.length > 0 && (
        <Card className="border-amber-300 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20">
          <CardContent className="p-4 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-semibold text-sm">
              <AlertTriangle className="h-4 w-4" />
              Task Budget Warnings
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {taskWarnings.map((t) => (
                <div key={t.id} className="text-xs text-slate-700 dark:text-slate-300 flex items-center justify-between bg-white/70 dark:bg-slate-900/60 rounded-lg px-3 py-2">
                  <span className="font-medium truncate">{t.title}</span>
                  <Badge variant={t.pct >= 90 ? 'danger' : 'warning'}>{t.pct}% used</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Income vs Expenses
            </h2>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={incomeVsExpenseData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                <Bar dataKey="Income" fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Expenses" fill="#f43f5e" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Daily Spending Trend
            </h2>
          </CardHeader>
          <CardContent className="h-64">
            {dailySpendingData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                No expenses recorded for {MONTHS[selectedMonth - 1]} {selectedYear}.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailySpendingData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    stroke="#f43f5e"
                    fill="#fda4af"
                    fillOpacity={0.35}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Grid: Recent Transactions, Upcoming Tasks, Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Recent Transactions</h2>
            <Link href="/expenses" className="text-xs text-emerald-600 hover:underline inline-flex items-center gap-1">
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {monthTransactions.slice(0, 5).length === 0 ? (
              <p className="text-sm text-slate-400">No transactions this month.</p>
            ) : (
              monthTransactions.slice(0, 5).map((tx) => (
                <div key={tx.id} className="flex items-center justify-between text-sm">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{tx.title}</p>
                    <p className="text-xs text-slate-400">
                      {tx.categories?.name || 'Uncategorized'} • {formatDate(tx.date, dateFormat)}
                    </p>
                  </div>
                  <span className="font-semibold text-rose-600 dark:text-rose-400 shrink-0">
                    -{formatCurrency(tx.amount, currency)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Upcoming Tasks</h2>
            <Link href="/tasks" className="text-xs text-emerald-600 hover:underline inline-flex items-center gap-1">
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {tasks.filter((t) => ['todo', 'in_progress'].includes(t.status)).slice(0, 5).length === 0 ? (
              <p className="text-sm text-slate-400">No active tasks.</p>
            ) : (
              tasks
                .filter((t) => ['todo', 'in_progress'].includes(t.status))
                .slice(0, 5)
                .map((t) => (
                  <div key={t.id} className="flex items-center justify-between text-sm">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{t.title}</p>
                      <p className="text-xs text-slate-400">
                        {t.due_date ? `Due ${formatDate(t.due_date, dateFormat)}` : 'No due date'}
                      </p>
                    </div>
                    <Badge>{t.priority}</Badge>
                  </div>
                ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Expense Categories</h2>
            <Link href="/reports" className="text-xs text-emerald-600 hover:underline inline-flex items-center gap-1">
              Reports <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {categoryBreakdown.length === 0 ? (
              <p className="text-sm text-slate-400">No category spending this month.</p>
            ) : (
              categoryBreakdown.slice(0, 5).map((cat) => (
                <div key={cat.name} className="flex items-center justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-300">{cat.name}</span>
                  <span className="font-semibold">{formatCurrency(cat.total, currency)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
