// Driver names include the short forms used by Driver Settlement.
const routes = [
  { name: 'Jayanti Prajapati', drivers: ['Sanjay'], legacy: ['RS-Jayanti-Ready Stock'] },
  { name: 'Surendra Yadav', drivers: ['Sonu Forklift'], legacy: ['MGR-Surendar Yadav-CST'] },
  { name: 'Ajay Katker', drivers: ['Shailesh Salunke', 'Shailesh'], legacy: ['MGR Ajay-Marine Drive'] },
  { name: 'Satish Gautam', drivers: ['Prashant'] },
  { name: 'Salman Shaikh', drivers: ['Manoj', 'Manoj Gupta'] },
  { name: 'Vaishali Madam', drivers: ['Rajesh'], legacy: ['MGR-Vaishali-Pedder'] },
  { name: 'Suraj Ban', drivers: ['Ibad Ali', 'Ebaad Ali', 'Ibaad Ali'] },
  { name: 'Aman Kumar Prajapati', drivers: ['Sonu Punjabi', 'Sonu Punjab'] },
  { name: 'Vikas Mandavkar', drivers: ['Arun Sigh', 'Arun Singh', 'Arun'] },
  { name: 'Uday Dhobi Talav', drivers: ['Chaudhary', 'Choudhary', 'Chaudhari'], legacy: ['MGR Uday-Dhobi Talav'] }
];

export const CREDIT_MGR_OPTIONS = routes.map(route => route.name);

const normalize = name => String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();
const driverRoutes = new Map(routes.flatMap(({ name, drivers }) =>
  drivers.map(driver => [normalize(driver), name])));
const routeByName = new Map(routes.map(route => [normalize(route.name), route]));

export const getDriverCreditMgr = driver => driverRoutes.get(normalize(driver)) || '';

export function getCreditMgrSearchTerms(selection) {
  const managers = Array.isArray(selection) ? selection : String(selection || '').split(',');
  return [...new Set(managers.flatMap(manager => {
    if (!manager.trim()) return [];
    const route = routeByName.get(normalize(manager));
    return route ? [route.name, ...(route.legacy || [])] : [manager.trim()];
  }))];
}
