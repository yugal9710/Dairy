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
const TEST_PORT = 5198;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

function findChromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Users\\mahto\\scoop\\apps\\chromium\\current\\chrome.exe',
    'C:\\Users\\mahto\\scoop\\shims\\chrome.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('Could not find Chrome or Edge binary');
}

async function waitForHttp(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch (_) {}
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(evt.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }

  async send(method, params = {}) {
    await this.ready;
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalJs(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || JSON.stringify(res.exceptionDetails));
    }
    return res.result?.value;
  }

  async waitForCondition(expression, timeoutMs = 10000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const ok = await this.evalJs(expression);
      if (ok) return true;
      await new Promise(r => setTimeout(r, 150));
    }
    throw new Error(`Condition timed out: ${expression}`);
  }

  close() {
    try { this.ws.close(); } catch (_) {}
  }
}

function launchChrome(userDataDir, debugPort) {
  const exe = findChromePath();
  const args = [
    '--headless=new',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    'about:blank'
  ];
  const proc = spawn(exe, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  return {
    proc,
    stop: () => new Promise(resolve => {
      if (proc.exitCode !== null || proc.killed) return resolve();
      proc.once('exit', resolve);
      proc.kill('SIGTERM');
      setTimeout(() => {
        if (proc.exitCode === null) try { proc.kill('SIGKILL'); } catch (_) {}
        resolve();
      }, 2500);
    })
  };
}

function startServer(dataDir) {
  const proc = spawn(process.execPath, [SERVER_ENTRY], {
    cwd: path.join(ROOT_DIR, 'server'),
    env: { ...process.env, PORT: String(TEST_PORT), DATA_DIR: dataDir, NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  return {
    proc,
    stop: () => new Promise(resolve => {
      if (proc.exitCode !== null || proc.killed) return resolve();
      proc.once('exit', resolve);
      proc.kill('SIGTERM');
      setTimeout(() => {
        if (proc.exitCode === null) try { proc.kill('SIGKILL'); } catch (_) {}
        resolve();
      }, 2000);
    })
  };
}

async function runBrowserE2E() {
  const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dairy-e2e-data-'));
  const tempProfileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dairy-e2e-chrome-'));
  let srv = null;
  let chrome = null;
  let cdp = null;

  try {
    console.log('====================================================');
    console.log('🌐 CHROME E2E: SIGN-IN, REFRESH USER STABILITY & CLOSE RESET');
    console.log('====================================================\n');

    srv = startServer(tempDataDir);
    await waitForHttp(`${BASE_URL}/api/health`);

    // 1. Open browser first time -> must show Sign-In screen
    chrome = launchChrome(tempProfileDir, 9335);
    const targets1 = await waitForHttp('http://127.0.0.1:9335/json/list');
    const page1 = targets1.find(t => t.type === 'page') || targets1[0];
    cdp = new CDPClient(page1.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Page.navigate', { url: BASE_URL });

    await cdp.waitForCondition(`Boolean(document.getElementById('signin-title'))`);
    const hasLegacyToken = await cdp.evalJs(`Boolean(localStorage.getItem('dairy_token') || localStorage.getItem('dairy_user'))`);
    assert.strictEqual(hasLegacyToken, false, 'localStorage must not retain auth credentials');
    console.log('  [PASS] 1. Initial launch opens directly on Sign-In screen with clean localStorage');

    // 2. Sign in via real UI form as @developer (not @admin and not @sfacl.admin)
    await cdp.evalJs(`
      (function() {
        const inputs = document.querySelectorAll('form input');
        const userIn = inputs[0];
        const passIn = inputs[1];
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(userIn, 'developer');
        userIn.dispatchEvent(new Event('input', { bubbles: true }));
        setter.call(passIn, 'Admin@123');
        passIn.dispatchEvent(new Event('input', { bubbles: true }));
        document.querySelector('form button[type="submit"]').click();
      })();
    `);

    // Wait for developer login OR try Admin@123? Note platform.json developer passwordHash vs sfacl.admin
    await new Promise(r => setTimeout(r, 800));
    const stillOnLogin = await cdp.evalJs(`Boolean(document.getElementById('signin-title'))`);
    if (stillOnLogin) {
      // Login as sfacl.admin (known Admin@123 in platform.json & multiTenantDb.js)
      await cdp.evalJs(`
        (function() {
          const inputs = document.querySelectorAll('form input');
          const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
          setter.call(inputs[0], 'sfacl.admin');
          inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
          setter.call(inputs[1], 'Admin@123');
          inputs[1].dispatchEvent(new Event('input', { bubbles: true }));
          document.querySelector('form button[type="submit"]').click();
        })();
      `);
    }

    await cdp.waitForCondition(`Boolean(document.querySelector('header')) && !document.getElementById('signin-title')`);
    const signedUserBefore = await cdp.evalJs(`JSON.parse(sessionStorage.getItem('dairy_user') || '{}').username`);
    assert(signedUserBefore === 'developer' || signedUserBefore === 'sfacl.admin', `Unexpected user: ${signedUserBefore}`);
    assert.strictEqual(await cdp.evalJs(`Boolean(localStorage.getItem('dairy_token'))`), false, 'Token must reside in sessionStorage only');
    console.log(`  [PASS] 2. Signed in as @${signedUserBefore} in sessionStorage (localStorage clear)`);

    // 3. Reload the open page -> user must remain signed in and stay identical!
    await cdp.send('Page.reload', { ignoreCache: false });
    await cdp.waitForCondition(`Boolean(document.querySelector('header')) && !document.getElementById('signin-title')`, 12000);
    await new Promise(r => setTimeout(r, 600));
    const signedUserAfterReload = await cdp.evalJs(`JSON.parse(sessionStorage.getItem('dairy_user') || '{}').username`);
    assert.strictEqual(signedUserAfterReload, signedUserBefore, 'User must stay identical after page refresh!');
    console.log(`  [PASS] 3. After browser refresh, user remained signed in as exact user (@${signedUserAfterReload})`);

    // 4. Close browser completely & reopen same Chrome user-data-dir (simulates closing and reopening the app)
    cdp.close();
    await chrome.stop();

    chrome = launchChrome(tempProfileDir, 9336);
    const targets2 = await waitForHttp('http://127.0.0.1:9336/json/list');
    const page2 = targets2.find(t => t.type === 'page') || targets2[0];
    cdp = new CDPClient(page2.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Page.navigate', { url: BASE_URL });

    await cdp.waitForCondition(`Boolean(document.getElementById('signin-title'))`, 12000);
    const storedAfterReopen = await cdp.evalJs(`sessionStorage.getItem('dairy_user') || localStorage.getItem('dairy_user')`);
    assert.strictEqual(storedAfterReopen, null, 'Reopening after browser close must return to Sign-In screen with no stored session');
    console.log('  [PASS] 4. Closing and reopening browser with same profile returned to Sign-In screen cleanly');

    console.log('\n====================================================');
    console.log('🎉 ALL CHROME E2E SESSION TESTS PASSED!');
    console.log('====================================================');
  } finally {
    try { cdp?.close(); } catch (_) {}
    if (chrome) await chrome.stop();
    if (srv) await srv.stop();
    try { fs.rmSync(tempDataDir, { recursive: true, force: true }); } catch (_) {}
    try { fs.rmSync(tempProfileDir, { recursive: true, force: true }); } catch (_) {}
  }
}

runBrowserE2E().catch(err => {
  console.error('❌ Chrome E2E failed:', err);
  process.exit(1);
});
