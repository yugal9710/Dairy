import assert from 'assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.join(__dirname, '..');
const SERVER_ENTRY = path.join(ROOT_DIR, 'server', 'server.js');
const TEST_PORT = 5199;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

async function waitForHealth(timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return await res.json();
    } catch (_) {}
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error('Backend server did not become healthy in time.');
}

function startIsolatedServer(dataDir, extraEnv = {}) {
  const child = spawn(process.execPath, [SERVER_ENTRY], {
    cwd: path.join(ROOT_DIR, 'server'),
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      DATA_DIR: dataDir,
      NODE_ENV: 'test',
      ...extraEnv
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let logs = '';
  child.stdout.on('data', d => { logs += d.toString(); });
  child.stderr.on('data', d => { logs += d.toString(); });
  return {
    child,
    getLogs: () => logs,
    stop: () => new Promise(resolve => {
      if (child.exitCode !== null || child.killed) return resolve();
      child.once('exit', () => resolve());
      child.kill('SIGTERM');
      setTimeout(() => {
        if (child.exitCode === null) {
          try { child.kill('SIGKILL'); } catch (_) {}
        }
        resolve();
      }, 2000);
    })
  };
}

async function runTests() {
  const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dairy-erp-test-'));
  let srv = null;

  try {
    console.log('====================================================');
    console.log('🧪 TESTING USER PERSISTENCE, SESSION EXPIRY & COOP DURABILITY');
    console.log('====================================================\n');
    console.log(`Using isolated DATA_DIR: ${tempDataDir}`);

    srv = startIsolatedServer(tempDataDir);
    const health = await waitForHealth();
    assert.strictEqual(health.status, 'healthy');
    assert.strictEqual(health.storage.durable, true, 'Custom DATA_DIR should be marked durable');
    assert.strictEqual(health.storage.mode, 'persistent-disk');
    console.log('  [PASS] 1. Isolated server booted with durable DATA_DIR');

    // Verify unauthenticated /api/auth/session and /user return 401 (never fall back to users[0])
    const unauthSession = await fetch(`${BASE_URL}/api/auth/session`);
    assert.strictEqual(unauthSession.status, 401, '/api/auth/session must reject unauthenticated calls');
    const unauthUser = await fetch(`${BASE_URL}/user`);
    assert.strictEqual(unauthUser.status, 401, '/user must reject unauthenticated calls');
    console.log('  [PASS] 2. Unauthenticated session checks return 401 (no auto-login to admin)');

    // Authenticate as non-default admin (@developer or @sfacl.admin) and verify exact user preserved even when switching active x-tenant-id
    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'sfacl.admin', password: 'Admin@123' })
    });
    assert.strictEqual(loginRes.status, 200);
    const loginData = await loginRes.json();
    assert.strictEqual(loginData.user.username, 'sfacl.admin');
    assert(loginData.token && loginData.token.includes('.'), 'Expected signed token');

    // Simulate reload after switching cooperative to tenant 2 while keeping user sfacl.admin
    const sessionCheck = await fetch(`${BASE_URL}/api/auth/session`, {
      headers: {
        Authorization: `Bearer ${loginData.token}`,
        'x-tenant-id': '2',
        'x-username': 'ramdayal' // mismatched header must NOT override verified token user
      }
    });
    assert.strictEqual(sessionCheck.status, 200);
    const sessionPayload = await sessionCheck.json();
    assert.strictEqual(sessionPayload.user.id, loginData.user.id);
    assert.strictEqual(sessionPayload.user.username, 'sfacl.admin');
    console.log('  [PASS] 3. Session reload preserves exact signed-in user (@sfacl.admin)');

    // Verify expired token triggers 401 SESSION_EXPIRED
    const { generateToken } = await import('../server/auth.js');
    const expiredToken = generateToken(loginData.user, loginData.user.tenantId, { ttlMs: 1 });
    await new Promise(r => setTimeout(r, 25));
    const expiredRes = await fetch(`${BASE_URL}/api/auth/session`, {
      headers: { Authorization: `Bearer ${expiredToken}` }
    });
    assert.strictEqual(expiredRes.status, 401);
    const expiredBody = await expiredRes.json();
    assert.strictEqual(expiredBody.error, 'SESSION_EXPIRED');
    console.log('  [PASS] 4. Expired session token is rejected with 401 SESSION_EXPIRED');

    // Provision a new cooperative via Add Cooperative (/api/platform/tenants)
    const testSlug = `persist-coop-${Date.now().toString().slice(-4)}`;
    const createRes = await fetch(`${BASE_URL}/api/platform/tenants`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginData.token}`,
        'x-tenant-id': '1'
      },
      body: JSON.stringify({
        name: 'Test Persistent Cooperative',
        slug: testSlug,
        address: 'Pokhara-8, Kaski',
        phone: '9846001122',
        planId: 'plan-professional',
        billingCycle: 'Yearly',
        totalAmountDue: 75000,
        initialPayment: 15000,
        adminUsername: `coopadmin_${Date.now().toString().slice(-4)}`,
        adminPassword: 'CoopPass@123',
        managerName: 'Test Coop Manager'
      })
    });
    assert.strictEqual(createRes.status, 201, `Create coop failed: ${await createRes.clone().text()}`);
    const created = await createRes.json();
    assert(created.tenant?.id, 'Created cooperative must have an ID');
    assert(created.adminUser?.username, 'Created cooperative admin must exist');
    console.log(`  [PASS] 5. Provisioned cooperative #${created.tenant.id} (${created.tenant.name})`);

    // Restart backend server completely to simulate server restart / spin-up
    await srv.stop();
    srv = startIsolatedServer(tempDataDir);
    await waitForHealth();

    const listAfterRestart = await fetch(`${BASE_URL}/api/platform/tenants`, {
      headers: { Authorization: `Bearer ${loginData.token}`, 'x-tenant-id': '1' }
    });
    assert.strictEqual(listAfterRestart.status, 200);
    const tenantsAfter = await listAfterRestart.json();
    const persistedTenant = tenantsAfter.find(t => t.id === created.tenant.id && t.slug === testSlug);
    assert(persistedTenant, 'Cooperative must remain on server after restart');

    // Verify new cooperative admin user survived restart and stays exact user on /api/auth/session
    const coopLogin = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: created.adminUser.username,
        password: 'CoopPass@123'
      })
    });
    assert.strictEqual(coopLogin.status, 200);
    const coopLoginData = await coopLogin.json();
    assert.strictEqual(coopLoginData.user.username, created.adminUser.username);
    assert.strictEqual(coopLoginData.user.tenantId, created.tenant.id);

    const coopSession = await fetch(`${BASE_URL}/api/auth/session`, {
      headers: { Authorization: `Bearer ${coopLoginData.token}` }
    });
    assert.strictEqual(coopSession.status, 200);
    const coopSessionData = await coopSession.json();
    assert.strictEqual(coopSessionData.user.username, created.adminUser.username);
    assert.strictEqual(coopSessionData.user.tenantId, created.tenant.id);
    console.log('  [PASS] 6. Added cooperative & admin survived server restart cleanly');

    // Verify PostgreSQL storage error handling gracefully falls back if DATABASE_URL unreachable/unset
    const { PersistentDocumentStore } = await import('../server/persistentStore.js');
    const store = new PersistentDocumentStore();
    const noDbInit = await store.init();
    assert.strictEqual(noDbInit.enabled, false);
    assert.strictEqual(noDbInit.mode, 'filesystem');
    console.log('  [PASS] 7. PersistentDocumentStore safely initializes in filesystem mode when DATABASE_URL is unset');

    console.log('\n====================================================');
    console.log('🎉 ALL SESSION & COOPERATIVE PERSISTENCE CHECKS PASSED!');
    console.log('====================================================');
  } finally {
    if (srv) {
      await srv.stop();
    }
    try {
      fs.rmSync(tempDataDir, { recursive: true, force: true });
    } catch (_) {}
  }
}

runTests().catch(err => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
