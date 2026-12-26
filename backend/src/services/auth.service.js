const crypto = require('crypto');

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest();

const isAdminConfigured = () => {
  return typeof process.env.ADMIN_PASSWORD === 'string' && process.env.ADMIN_PASSWORD.trim().length > 0;
};

const verifyAdminPassword = (candidate) => {
  if (!isAdminConfigured()) return false;
  if (typeof candidate !== 'string' || candidate.length === 0) return false;
  return crypto.timingSafeEqual(sha256(candidate), sha256(process.env.ADMIN_PASSWORD));
};

const requireAdmin = (req, res, next) => {
  if (!isAdminConfigured()) {
    return res.status(503).json({
      error: 'ADMIN_PASSWORD não configurada no servidor (.env).'
    });
  }

  const password = req.body?.password ?? req.headers['x-admin-password'];
  if (!verifyAdminPassword(password)) {
    return res.status(401).json({ error: 'Senha de streamer incorreta ou ausente.' });
  }

  next();
};

module.exports = {
  isAdminConfigured,
  verifyAdminPassword,
  requireAdmin
};
