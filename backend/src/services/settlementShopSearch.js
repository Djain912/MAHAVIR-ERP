import Retailer from '../models/Retailer.js';
import Wholesaler from '../models/Wholesaler.js';

const RESULT_LIMIT = 20;
const wordSeparator = '[^\\p{L}\\p{N}]';
const match = (input, regex) => ({ $regexMatch: { input, regex, options: 'i' } });
const textField = field => ({ $convert: { input: `$${field}`, to: 'string', onError: '', onNull: '' } });

export async function searchSettlementShops(search) {
  // Build patterns from letters and digits only, so punctuation in a shop
  // name is treated as a separator and cannot become a regex operator.
  const text = String(search || '').trim().slice(0, 200);
  const words = text.match(/[\p{L}\p{N}]+/gu) || [];
  if (!words.length) return [];

  const phrase = words.join(`${wordSeparator}+`);
  const names = ['name', 'shopName', 'businessName'].map(textField);
  const matchAnyName = pattern => ({ $or: names.map(name => match(name, pattern)) });
  const termsMatch = { $and: words.map(word => matchAnyName(word)) };
  const digits = /^[+\d\s().-]+$/.test(text) ? text.replace(/\D/g, '') : '';
  const phoneMatches = digits.length >= 3
    ? match(textField('phone'), digits.split('').join('[^0-9]*'))
    : false;
  const find = (model, type) => model.aggregate([
    { $match: { $expr: { $or: [termsMatch, phoneMatches] } } },
    { $project: {
      name: 1, shopName: 1, businessName: 1, phone: 1, address: 1, isPremium: 1, active: 1,
      type: { $literal: type },
      rank: { $switch: {
        branches: [
          { case: matchAnyName(`^${wordSeparator}*${phrase}${wordSeparator}*$`), then: 0 },
          { case: matchAnyName(`^${wordSeparator}*${phrase}`), then: 1 },
          { case: { $or: [matchAnyName(phrase), phoneMatches] }, then: 2 }
        ],
        default: 3
      } }
    } },
    { $sort: { rank: 1, active: -1, name: 1, _id: 1 } },
    { $limit: RESULT_LIMIT }
  ]);
  const [retailers, wholesalers] = await Promise.all([find(Retailer, 'Retailer'), find(Wholesaler, 'Wholesaler')]);
  return [...retailers, ...wholesalers].sort((a, b) =>
    a.rank - b.rank || Number(b.active !== false) - Number(a.active !== false) ||
    (a.shopName || a.businessName || a.name || '').localeCompare(b.shopName || b.businessName || b.name || '')
  ).slice(0, RESULT_LIMIT);
}
