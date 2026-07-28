/**
 * Format a date explicitly as day/month/year for Excel exports.
 * Keeping this as a string prevents Excel from reinterpreting it using the
 * computer's regional month/day ordering.
 */
export const formatDateDMY = (value, fallback = '') => {
  if (!value) return fallback;

  let date;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    date = new Date(year, month - 1, day);
  } else {
    date = value instanceof Date ? value : new Date(value);
  }

  if (Number.isNaN(date.getTime())) return fallback;

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
};

export default formatDateDMY;
