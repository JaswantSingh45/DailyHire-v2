const isProduction = process.env.NODE_ENV === 'production';

const jwtSecret = process.env.JWT_SECRET || (isProduction ? '' : 'dailyhire_jwt_secret_key_2026');
const adminEmail = (process.env.ADMIN_EMAIL || (isProduction ? '' : 'admin@dailyhire.com')).trim();
const adminPassword = process.env.ADMIN_PASSWORD || (isProduction ? '' : 'admin123');

if (isProduction && !jwtSecret) {
  throw new Error('JWT_SECRET must be configured in production.');
}
if (isProduction && jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters in production.');
}
if (isProduction && (!adminEmail || adminPassword.length < 12)) {
  throw new Error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters in production.');
}

module.exports = { adminEmail, adminPassword, isProduction, jwtSecret };
