export async function getSavingsGoals(supabase, userId) {
  const { data, error } = await supabase
    .from('savings_goals')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function createSavingsGoal(supabase, userId, goal) {
  const { data, error } = await supabase
    .from('savings_goals')
    .insert({
      user_id: userId,
      title: goal.title.trim(),
      description: goal.description?.trim() || null,
      target_amount: Number(goal.target_amount),
      target_date: goal.target_date || null,
      status: goal.status || 'active',
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateSavingsGoal(supabase, userId, id, updates) {
  const { data, error } = await supabase
    .from('savings_goals')
    .update({
      title: updates.title.trim(),
      description: updates.description?.trim() || null,
      target_amount: Number(updates.target_amount),
      target_date: updates.target_date || null,
      status: updates.status || 'active',
    })
    .eq('id', id)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function getSavingsRecords(supabase, userId) {
  const { data, error } = await supabase
    .from('savings_records')
    .select('*, savings_goals(id, title)')
    .eq('user_id', userId)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function createSavingsContribution(supabase, userId, record) {
  const { data, error } = await supabase
    .from('savings_records')
    .insert({
      user_id: userId,
      goal_id: record.goal_id,
      amount: Number(record.amount),
      date: record.date || new Date().toISOString().split('T')[0],
      note: record.note?.trim() || null,
    })
    .select('*, savings_goals(id, title)')
    .single();

  if (error) throw error;
  return data;
}

export async function deleteSavingsContribution(supabase, userId, id) {
  const { error } = await supabase
    .from('savings_records')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) throw error;
}
