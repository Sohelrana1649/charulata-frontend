export const ORDER_STATUSES = [
  'Pending',
  'Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for delivery',
  'Delivered',
  'Cancelled',
  'Returned',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STEPS = [
  'Pending',
  'Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for delivery',
  'Delivered',
] as const;

export const STATUS_BADGE_COLORS: Record<string, string> = {
  Pending: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25',
  Confirmed: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25',
  Processing: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/25',
  Packed: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25',
  Shipped: 'bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/25',
  'Out for delivery': 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/25',
  Delivered: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
  Cancelled: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25',
  Returned: 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30',
};

