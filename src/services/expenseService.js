export const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'digital_wallet', label: 'Digital Wallet' },
  { value: 'other', label: 'Other' },
];

export async function getCategories(supabase, userId) {
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .eq('user_id', userId)
    .eq('type', 'expense')
    .order('name', { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function createCategory(supabase, userId, name) {
  const { data, error } = await supabase
    .from('categories')
    .insert({
      user_id: userId,
      name: name.trim(),
      type: 'expense',
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function getTransactions(supabase, userId) {
  const { data, error } = await supabase
    .from('transactions')
    .select('*, categories(id, name), tasks(id, title)')
    .eq('user_id', userId)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function createTransaction(supabase, userId, tx) {
  const { data, error } = await supabase
    .from('transactions')
    .insert({
      user_id: userId,
      title: tx.title.trim(),
      amount: Number(tx.amount),
      category_id: tx.category_id || null,
      task_id: tx.task_id || null,
      payment_method: tx.payment_method || 'cash',
      date: tx.date ? new Date(tx.date).toISOString() : new Date().toISOString(),
      description: tx.description?.trim() || null,
    })
    .select('*, categories(id, name), tasks(id, title)')
    .single();

  if (error) throw error;
  return data;
}

export async function updateTransaction(supabase, userId, id, updates) {
  const { data, error } = await supabase
    .from('transactions')
    .update({
      title: updates.title.trim(),
      amount: Number(updates.amount),
      category_id: updates.category_id || null,
      task_id: updates.task_id || null,
      payment_method: updates.payment_method || 'cash',
      date: updates.date ? new Date(updates.date).toISOString() : new Date().toISOString(),
      description: updates.description?.trim() || null,
    })
    .eq('id', id)
    .eq('user_id', userId)
    .select('*, categories(id, name), tasks(id, title)')
    .single();

  if (error) throw error;
  return data;
}

export async function deleteTransaction(supabase, userId, id) {
  const { error } = await supabase
    .from('transactions')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) throw error;
}
