/**
 * CACHE BUST FIX - Add timestamp to API response headers to prevent cache
 * Add this to cashCollectionController.js getCashCollectionById
 */

// BEFORE (current code):
// export const getCashCollectionById = async (req, res, next) => {
//   ...
//   res.status(200).json({...});
// }

// AFTER (add cache-control headers):
// In getCashCollectionById function, change res.json to res.set + res.json:

// res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
// res.set('Pragma', 'no-cache');
// res.set('Expires', '0');
// res.status(200).json({...});

// ACTION: Update controller at backend/src/controllers/cashCollectionController.js line ~63-78
