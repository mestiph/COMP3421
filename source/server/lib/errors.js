// A single error type the route handlers throw; the error middleware turns it into
//   { "error": { "code": "...", "message": "...", "fields": { ... } } }
class HttpError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    if (fields) this.fields = fields;
  }
}

const badRequest = (message, fields) => new HttpError(400, 'VALIDATION_ERROR', message, fields);
const unauthorized = (message = 'Log in to continue.') => new HttpError(401, 'UNAUTHORIZED', message);
const forbidden = (message = 'You do not have permission to do that.') => new HttpError(403, 'FORBIDDEN', message);
const notFound = (what = 'Resource') => new HttpError(404, 'NOT_FOUND', `${what} not found.`);
const conflict = (message, fields) => new HttpError(409, 'CONFLICT', message, fields);

module.exports = { HttpError, badRequest, unauthorized, forbidden, notFound, conflict };
