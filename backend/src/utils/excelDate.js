export const EXCEL_DATE_FORMAT = 'dd/mm/yyyy';

export const toExcelDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};
