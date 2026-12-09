'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Settings as SettingsIcon, Sun, Moon, Monitor } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getProfile, updateProfile } from '@/services/profileService';
import { SUPPORTED_CURRENCIES } from '@/utils/currency';
import { DATE_FORMATS } from '@/utils/dateHelpers';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

export default function SettingsPage() {
  const router = useRouter();
  const toast = useToast();
  const { theme, setTheme } = useTheme();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userId, setUserId] = useState(null);

  const [currency, setCurrency] = useState('LKR');
  const [monthlySavingsTarget, setMonthlySavingsTarget] = useState('0');
  const [dateFormat, setDateFormat] = useState('YYYY-MM-DD');
  const [expectedSalary, setExpectedSalary] = useState('0');
  const [paymentDay, setPaymentDay] = useState('25');

  useEffect(() => {
    async function load() {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;
        setUserId(user.id);

        const prof = await getProfile(supabase, user.id);
        setCurrency(prof.currency || 'LKR');
        setMonthlySavingsTarget(String(prof.monthly_savings_target ?? 0));
        setDateFormat(prof.date_format || 'YYYY-MM-DD');
        if (prof.theme) setTheme(prof.theme);

        const { data: salaryData } = await supabase
          .from('salary_settings')
          .select('*')
          .eq('user_id', user.id)
          .maybeSingle();

        if (salaryData) {
          setExpectedSalary(String(salaryData.expected_monthly_salary ?? 0));
          setPaymentDay(String(salaryData.payment_day ?? 25));
        }
      } catch (err) {
        toast.error(err.message || 'Failed to load settings.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [setTheme, toast]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!userId) return;
    setSaving(true);
    try {
      const supabase = createClient();
      await updateProfile(supabase, userId, {
        currency,
        monthly_savings_target: Number(monthlySavingsTarget) || 0,
        date_format: dateFormat,
        theme,
      });

      await supabase.from('salary_settings').upsert(
        {
          user_id: userId,
          expected_monthly_salary: Number(expectedSalary) || 0,
          payment_day: Math.min(31, Math.max(1, Number(paymentDay) || 25)),
        },
        { onConflict: 'user_id' }
      );

      toast.success('Financial preferences saved.');
      router.refresh();
    } catch (err) {
      toast.error(err.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading preferences..." />;

  const themeOptions = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Financial Preferences & Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Configure your default currency, salary expectations, savings target, and appearance
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <SettingsIcon className="h-4 w-4 text-emerald-600" />
              Currency & Formatting
            </h2>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="currency"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Default Currency
              </label>
              <select
                id="currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="dateFormat"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Preferred Date Format
              </label>
              <select
                id="dateFormat"
                value={dateFormat}
                onChange={(e) => setDateFormat(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
              >
                {DATE_FORMATS.map((df) => (
                  <option key={df.value} value={df.value}>
                    {df.label}
                  </option>
                ))}
              </select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Monthly Targets & Salary Defaults
            </h2>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              id="expectedSalary"
              type="number"
              min="0"
              step="0.01"
              label={`Expected Monthly Salary (${currency})`}
              value={expectedSalary}
              onChange={(e) => setExpectedSalary(e.target.value)}
            />
            <Input
              id="paymentDay"
              type="number"
              min="1"
              max="31"
              label="Salary Payment Day"
              value={paymentDay}
              onChange={(e) => setPaymentDay(e.target.value)}
            />
            <Input
              id="savingsTarget"
              type="number"
              min="0"
              step="0.01"
              label={`Monthly Savings Target (${currency})`}
              value={monthlySavingsTarget}
              onChange={(e) => setMonthlySavingsTarget(e.target.value)}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Theme Preference
            </h2>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-3">
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTheme(opt.value)}
                    className={`flex flex-col items-center justify-center gap-2 rounded-xl border p-4 text-sm font-medium transition-all cursor-pointer ${
                      active
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" size="lg" loading={saving}>
            Save Preferences
          </Button>
        </div>
      </form>
    </div>
  );
}
