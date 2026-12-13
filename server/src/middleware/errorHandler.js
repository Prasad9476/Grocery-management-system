// Error Handling Middleware
export const errorHandler = (err, req, res, next) => {
  console.error('Error:', err);

  const status = err.status || 500;
  // Never leak raw DB/driver messages (e.g. SQLite CHECK constraints) to
  // clients. Only trusted AppError messages for 4xx; generic for 5xx.
  const message = status >= 500
    ? 'Internal Server Error'
    : (err.message || 'Request failed');

  res.status(status).json({
    success: false,
    error: message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
};

// Not Found Middleware
export const notFoundHandler = (req, res) => {
  res.status(404).json({
    success: false,
    error: 'Route not found'
  });
};

// Custom Error Class
export class AppError extends Error {
  constructor(message, status = 500) {
    super(message);
    this.status = status;
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
  }
}
