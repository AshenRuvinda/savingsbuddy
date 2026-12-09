export const TASK_PRIORITIES = [
  { value: 'low', label: 'Low', variant: 'default' },
  { value: 'medium', label: 'Medium', variant: 'info' },
  { value: 'high', label: 'High', variant: 'warning' },
  { value: 'urgent', label: 'Urgent', variant: 'danger' },
];

export const TASK_STATUSES = [
  { value: 'todo', label: 'To Do' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'archived', label: 'Archived' },
];

export async function getTasks(supabase, userId) {
  const { data, error } = await supabase
    .from('tasks')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function createTask(supabase, userId, task) {
  const { data, error } = await supabase
    .from('tasks')
    .insert({
      user_id: userId,
      title: task.title.trim(),
      description: task.description?.trim() || null,
      allocated_budget: Number(task.allocated_budget) || 0,
      priority: task.priority || 'medium',
      status: task.status || 'todo',
      due_date: task.due_date || null,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateTask(supabase, userId, id, updates) {
  const { data, error } = await supabase
    .from('tasks')
    .update({
      title: updates.title.trim(),
      description: updates.description?.trim() || null,
      allocated_budget: Number(updates.allocated_budget) || 0,
      priority: updates.priority || 'medium',
      status: updates.status || 'todo',
      due_date: updates.due_date || null,
    })
    .eq('id', id)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateTaskStatus(supabase, userId, id, status) {
  const { data, error } = await supabase
    .from('tasks')
    .update({ status })
    .eq('id', id)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteTask(supabase, userId, id) {
  const { error } = await supabase
    .from('tasks')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) throw error;
}
