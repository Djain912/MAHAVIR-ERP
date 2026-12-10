import { errorResponse } from '../utils/response.js';

export function requireActionPassword(req, res, next) {
  if (req.body?.actionPassword !== 'maha') {
    return errorResponse(res, 403, 'Incorrect admin password');
  }
  delete req.body.actionPassword;
  next();
}
