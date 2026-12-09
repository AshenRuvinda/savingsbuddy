import { toMinorUnits, fromMinorUnits } from './currency';

/**
 * Total Income = Received Salary + Received Additional Income.
 * Expected or pending income must NOT be included.
 */
export function calculateTotalIncome(incomeRecords = []) {
  const totalMinor = incomeRecords
    .filter((r) => r.status === 'received')
    .reduce((sum, r) => sum + toMinorUnits(r.amount), 0);
  return fromMinorUnits(totalMinor);
}

/**
 * Total Expenses = Sum of All Expense Transactions.
 * Task-related purchases are included exactly once.
 */
export function calculateTotalExpenses(transactions = []) {
  const totalMinor = transactions.reduce(
    (sum, t) => sum + toMinorUnits(t.amount),
    0
  );
  return fromMinorUnits(totalMinor);
}

/**
 * Task Actual Spending = Sum of Expense Transactions Linked to the Task.
 */
export function calculateTaskActualSpending(taskId, transactions = []) {
  const totalMinor = transactions
    .filter((t) => t.task_id === taskId)
    .reduce((sum, t) => sum + toMinorUnits(t.amount), 0);
  return fromMinorUnits(totalMinor);
}

/**
 * Remaining Task Budget = Allocated Budget - Actual Task Spending.
 */
export function calculateRemainingTaskBudget(allocatedBudget, actualSpending) {
  const remainingMinor =
    toMinorUnits(allocatedBudget) - toMinorUnits(actualSpending);
  return fromMinorUnits(remainingMinor);
}

/**
 * Outstanding Task Reservations = Sum of Remaining Allocations for Active Budgeted Tasks.
 * Only active tasks ('todo', 'in_progress') reserve unspent budget.
 * Completed, cancelled, and archived tasks must NOT continue reserving unused budget.
 * If a task's actual spending exceeds its allocated budget, its remaining reservation is 0 (not negative).
 */
export function calculateOutstandingTaskReservations(
  tasks = [],
  transactions = []
) {
  const activeStatuses = new Set(['todo', 'in_progress']);
  let totalMinor = 0;

  for (const task of tasks) {
    if (!activeStatuses.has(task.status)) continue;
    const allocatedMinor = toMinorUnits(task.allocated_budget);
    if (allocatedMinor <= 0) continue;

    const spentMinor = toMinorUnits(
      calculateTaskActualSpending(task.id, transactions)
    );
    const remainingMinor = Math.max(0, allocatedMinor - spentMinor);
    totalMinor += remainingMinor;
  }

  return fromMinorUnits(totalMinor);
}

/**
 * Savings Reserved = Sum of Savings Contributions.
 */
export function calculateSavingsReserved(savingsRecords = []) {
  const totalMinor = savingsRecords.reduce(
    (sum, r) => sum + toMinorUnits(r.amount),
    0
  );
  return fromMinorUnits(totalMinor);
}

/**
 * Available Balance = Total Received Income - Total Expenses - Outstanding Task Reservations - Savings Reserved.
 */
export function calculateAvailableBalance({
  incomeRecords = [],
  transactions = [],
  tasks = [],
  savingsRecords = [],
}) {
  const incomeMinor = toMinorUnits(calculateTotalIncome(incomeRecords));
  const expensesMinor = toMinorUnits(calculateTotalExpenses(transactions));
  const reservationsMinor = toMinorUnits(
    calculateOutstandingTaskReservations(tasks, transactions)
  );
  const savingsMinor = toMinorUnits(calculateSavingsReserved(savingsRecords));

  return fromMinorUnits(
    incomeMinor - expensesMinor - reservationsMinor - savingsMinor
  );
}
