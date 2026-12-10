export const businessCalendarDay = value => {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error('Invalid date');
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
};

export function businessAnalyticsDates(startDate, endDate) {
  const firstDay = businessCalendarDay(startDate);
  const lastDay = businessCalendarDay(endDate);
  const start = new Date(`${firstDay}T00:00:00+05:30`);
  const end = new Date(`${lastDay}T23:59:59.999+05:30`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end
    || businessCalendarDay(start) !== firstDay || businessCalendarDay(end) !== lastDay) {
    throw new Error('Choose a valid From/To date range');
  }
  return { start, end };
}
