export const SUPPORTED_CURRENCIES = [
  { code: 'LKR', symbol: 'LKR', name: 'Sri Lankan Rupee' },
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
];

export function formatCurrency(amount, currencyCode = 'LKR') {
  const num = Number(amount || 0);
  const safeNum = Number.isFinite(num) ? num : 0;

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeNum);
  } catch {
    return `${currencyCode} ${safeNum.toFixed(2)}`;
  }
}

export function toMinorUnits(amount) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromMinorUnits(minorUnits) {
  return Math.round(Number(minorUnits || 0)) / 100;
}
