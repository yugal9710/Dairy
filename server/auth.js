import crypto from 'crypto';

const AUTH_SECRET = process.env.AUTH_SECRET || 'dairy_erp_session_hmac_secret_2026';
const DEFAULT_SESSION_TTL_MS = Math.max(
  60 * 1000,
  Number(process.env.SESSION_TTL_MS) || 12 * 60 * 60 * 1000
);

// Password hashing helper (PBKDF2 SHA-256)
export function hashPassword(password) {
  const salt = 'dairy_nepal_salt_2026';
  return crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha256').toString('hex');
}

export function verifyPassword(password, hash) {
  if (!password || !hash) return false;
  // Fallback check if plaintext matches directly (legacy dev support)
  if (password === hash) return true;
  return hashPassword(password) === hash;
}

function signPayload(encodedPayload) {
  return crypto
    .createHmac('sha256', AUTH_SECRET)
    .update(encodedPayload)
    .digest('base64url');
}

export function generateToken(user, tenantId, options = {}) {
  const derivedUsername = user.username || (user.email ? String(user.email).split('@')[0].trim().toLowerCase() : String(user.name || 'user').toLowerCase());
  const now = Date.now();
  const ttlMs = Number(options.ttlMs) > 0 ? Number(options.ttlMs) : DEFAULT_SESSION_TTL_MS;
  const payload = {
    userId: user.id,
    username: derivedUsername,
    email: user.email || '',
    name: user.name,
    roles: user.roles || [user.role || 'User'],
    tenantId: tenantId,
    timestamp: now,
    iat: now,
    exp: now + ttlMs
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signPayload(encoded);
  return `${encoded}.${signature}`;
}

export function parseToken(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const trimmed = token.trim();
    if (!trimmed) return null;

    if (trimmed.includes('.')) {
      const parts = trimmed.split('.');
      if (parts.length !== 2) return null;
      const [encoded, providedSig] = parts;
      const expectedSig = signPayload(encoded);
      const a = Buffer.from(providedSig, 'utf8');
      const b = Buffer.from(expectedSig, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return null;
      }
      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
      if (payload?.exp && Date.now() > Number(payload.exp)) {
        return { expired: true, payload };
      }
      return payload;
    }

    // Backward-compatible legacy base64 token parsing (if unexpired)
    const json = Buffer.from(trimmed, 'base64').toString('utf8');
    const payload = JSON.parse(json);
    if (!payload || !payload.userId) return null;
    if (payload.exp && Date.now() > Number(payload.exp)) {
      return { expired: true, payload };
    }
    return payload;
  } catch (err) {
    return null;
  }
}

// Authentication middleware
export function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : (req.headers['x-auth-token'] || req.query.token || '').toString().trim();

  req.user = null;
  req.authError = null;

  if (!token) {
    return next();
  }

  const parsed = parseToken(token);
  if (!parsed) {
    req.authError = 'INVALID_TOKEN';
    if (
      (req.path.startsWith('/api/') || req.path === '/user' || req.path.startsWith('/user/')) &&
      !req.path.startsWith('/api/auth/login') &&
      !req.path.startsWith('/api/auth/logout') &&
      !req.path.startsWith('/api/health')
    ) {
      return res.status(401).json({
        error: 'SESSION_INVALID',
        message: 'Invalid session token. Please sign in again.'
      });
    }
    return next();
  }

  if (parsed.expired) {
    req.authError = 'SESSION_EXPIRED';
    if (
      (req.path.startsWith('/api/') || req.path === '/user' || req.path.startsWith('/user/')) &&
      !req.path.startsWith('/api/auth/login') &&
      !req.path.startsWith('/api/auth/logout') &&
      !req.path.startsWith('/api/health')
    ) {
      return res.status(401).json({
        error: 'SESSION_EXPIRED',
        message: 'Your session has expired. Please sign in again.'
      });
    }
    return next();
  }

  req.user = parsed;
  next();
}

// Role checking middleware
export function requireRole(allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required' });
    }

    const userRoles = req.user.roles || [req.user.role || 'User'];
    // SuperAdmin always has access
    if (userRoles.includes('SuperAdmin')) {
      return next();
    }

    const hasRole = allowedRoles.some(r => userRoles.includes(r));
    if (!hasRole) {
      return res.status(403).json({ error: 'FORBIDDEN', message: 'Insufficient permissions' });
    }

    next();
  };
}

// Tenant resolution helper
export function resolveTenantId(req) {
  if (req.headers['x-tenant-id']) {
    return Number(req.headers['x-tenant-id']) || 1;
  }
  if (req.query.tenantId) {
    return Number(req.query.tenantId) || 1;
  }
  if (req.user && req.user.tenantId) {
    return Number(req.user.tenantId) || 1;
  }
  return 1; // Default to Tenant 1
}
