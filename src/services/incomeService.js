export const INCOME_TYPES = [
  { value: 'salary', label: 'Monthly Salary' },
  { value: 'freelance', label: 'Freelance' },
  { value: 'part_time', label: 'Part-Time Work' },
  { value: 'business', label: 'Business Income' },
  { value: 'gift', label: 'Gift' },
  { value: 'other', label: 'Other' },
];

export async function getSalarySettings(supabase, userId) {
  const { data, error } = await supabase
    .from('salary_settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function upsertSalarySettings(supabase, userId, settings) {
  const { data, error } = await supabase
    .from('salary_settings')
    .upsert(
      {
        user_id: userId,
        expected_monthly_salary: Number(settings.expected_monthly_salary) || 0,
        payment_day: Math.min(31, Math.max(1, Number(settings.payment_day) || 25)),
        description: settings.description?.trim() || null,
      },
      { onConflict: 'user_id' }
    )
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function getIncomeRecords(supabase, userId, { year } = {}) {
  let query = supabase
    .from('income_records')
    .select('*')
    .eq('user_id', userId)
    .order('received_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (year) {
    query = query
      .gte('received_date', `${year}-01-01`)
      .lte('received_date', `${year}-12-31`);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function createIncomeRecord(supabase, userId, record) {
  const { data, error } = await supabase
    .from('income_records')
    .insert({
      user_id: userId,
      type: record.type,
      title: record.title.trim(),
      amount: Number(record.amount),
      received_date: record.received_date,
      status: record.status || 'received',
      description: record.description?.trim() || null,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateIncomeRecord(supabase, userId, id, updates) {
  const { data, error } = await supabase
    .from('income_records')
    .update({
      type: updates.type,
      title: updates.title.trim(),
      amount: Number(updates.amount),
      received_date: updates.received_date,
      status: updates.status,
      description: updates.description?.trim() || null,
    })
    .eq('id', id)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteIncomeRecord(supabase, userId, id) {
  const { error } = await supabase
    .from('income_records')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) throw error;
}
