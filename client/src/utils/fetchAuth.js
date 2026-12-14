const SESSION_AUTH_KEYS = [
  'dairy_user',
  'dairy_token',
  'dairy_active_tenant',
  'dairy_active_tab',
  'dairy_milk_collection_date_lock',
  'dairy_reset_datetime_on_next_login'
];

let authContext = {
  user: null,
  token: '',
  tenantId: 1
};

export function clearLegacyLocalAuthStorage() {
  if (typeof window === 'undefined') return;
  try {
    for (const key of SESSION_AUTH_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch (_) {}
}

export function clearAuthSession({ markDateReset = true } = {}) {
  authContext = {
    user: null,
    token: '',
    tenantId: 1
  };
  if (typeof window === 'undefined') return;
  clearLegacyLocalAuthStorage();
  try {
    window.sessionStorage.removeItem('dairy_user');
    window.sessionStorage.removeItem('dairy_token');
    window.sessionStorage.removeItem('dairy_active_tenant');
    window.sessionStorage.removeItem('dairy_active_tab');
    window.sessionStorage.removeItem('dairy_milk_collection_date_lock');
    if (markDateReset) {
      window.sessionStorage.setItem('dairy_reset_datetime_on_next_login', 'true');
    } else {
      window.sessionStorage.removeItem('dairy_reset_datetime_on_next_login');
    }
  } catch (_) {}
}

function readInitialAuthFromStorage() {
  if (typeof window === 'undefined') return;
  // Never restore previous session credentials persisted in localStorage across app restarts
  clearLegacyLocalAuthStorage();
  try {
    const rawUser = window.sessionStorage.getItem('dairy_user');
    const rawToken = window.sessionStorage.getItem('dairy_token') || '';
    const rawTenant = window.sessionStorage.getItem('dairy_active_tenant');
    const parsedUser = rawUser ? JSON.parse(rawUser) : null;
    const parsedTenant = rawTenant ? JSON.parse(rawTenant) : null;
    if (parsedUser && rawToken) {
      authContext.user = parsedUser;
      authContext.token = rawToken;
    } else {
      authContext.user = null;
      authContext.token = '';
    }
    if (parsedTenant?.id && parsedUser) {
      authContext.tenantId = Number(parsedTenant.id) || 1;
    } else if (parsedUser?.tenantId) {
      authContext.tenantId = Number(parsedUser.tenantId) || 1;
    } else {
      authContext.tenantId = 1;
    }
  } catch (_) {}
}

readInitialAuthFromStorage();

export function getDerivedUsername(user) {
  if (!user) return 'guest';
  if (user.username && String(user.username).trim()) {
    return String(user.username).trim().toLowerCase();
  }
  if (user.email && String(user.email).includes('@')) {
    return String(user.email).split('@')[0].trim().toLowerCase();
  }
  if (user.name && String(user.name).trim()) {
    return String(user.name).trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '.').replace(/^\.+|\.+$/g, '') || 'user';
  }
  return 'admin';
}

export function syncFetchAuthContext({ user, token, tenantId } = {}) {
  if (user !== undefined) authContext.user = user;
  if (token !== undefined) authContext.token = token || '';
  if (tenantId !== undefined) authContext.tenantId = Number(tenantId) || 1;
}

export function installAuthFetchInterceptor() {
  if (typeof window === 'undefined') return;
  readInitialAuthFromStorage();
  if (window.__dairyAuthFetchInstalled) return;
  window.__dairyAuthFetchInstalled = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = (input, init = {}) => {
    const rawUrl = typeof input === 'string'
      ? input
      : (input instanceof URL ? input.toString() : (input?.url || ''));

    const isApiCall =
      rawUrl.startsWith('/api/') ||
      rawUrl.startsWith('/user/') ||
      rawUrl.includes('/api/') ||
      rawUrl.includes('/user/');

    if (!isApiCall) {
      return originalFetch(input, init);
    }

    const baseHeaders = new Headers(
      init?.headers || (typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined) || {}
    );

    if (!baseHeaders.has('x-tenant-id')) {
      baseHeaders.set('x-tenant-id', String(authContext.tenantId || 1));
    }

    if (authContext.token && !baseHeaders.has('authorization')) {
      baseHeaders.set('Authorization', `Bearer ${authContext.token}`);
    }

    if (authContext.user) {
      const u = authContext.user;
      if (!baseHeaders.has('x-user-id')) {
        baseHeaders.set('x-user-id', String(u.id || 1));
      }
      if (!baseHeaders.has('x-user-name')) {
        baseHeaders.set('x-user-name', encodeURIComponent(u.name || u.username || 'User'));
      }
      if (!baseHeaders.has('x-username')) {
        baseHeaders.set('x-username', encodeURIComponent(getDerivedUsername(u)));
      }
      if (!baseHeaders.has('x-user-email')) {
        baseHeaders.set('x-user-email', u.email || '');
      }
    }

    const handleResponse = (res) => {
      if (
        res &&
        res.status === 401 &&
        !rawUrl.includes('/api/auth/login') &&
        !rawUrl.includes('/api/auth/logout')
      ) {
        // Session expired or unauthorized: clear session storage and return to sign-in
        clearAuthSession({ markDateReset: true });
        window.dispatchEvent(new CustomEvent('dairy:session_expired'));
        window.dispatchEvent(new CustomEvent('dairy:reset_collection_datetime'));
      }
      return res;
    };

    if (typeof Request !== 'undefined' && input instanceof Request) {
      const nextReq = new Request(input, { ...init, headers: baseHeaders });
      return originalFetch(nextReq).then(handleResponse);
    }

    return originalFetch(input, { ...init, headers: baseHeaders }).then(handleResponse);
  };
}

installAuthFetchInterceptor();
