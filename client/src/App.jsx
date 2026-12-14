import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import DairyDashboard from './components/Dashboard/DairyDashboard';
import MilkCollectionManager from './components/MilkCollection/MilkCollectionManager';
import MilkFatSnfConfigModal from './components/MilkCollection/MilkFatSnfConfigModal';
import FatSnfPricingManager from './components/MilkCollection/FatSnfPricingManager';
import FarmerPaymentManager from './components/FarmerPayments/FarmerPaymentManager';
import InstantSalePOS from './components/Sales/InstantSalePOS';
import OrderManager from './components/Orders/OrderManager';
import InventoryManager from './components/Inventory/InventoryManager';
import ProductionManager from './components/Production/ProductionManager';
import PurchaseManager from './components/Purchases/PurchaseManager';
import FinanceManager from './components/Finance/FinanceManager';
import CustomerManager from './components/Customers/CustomerManager';
import ReportsManager from './components/Reports/ReportsManager';
import SettingsManager from './components/Settings/SettingsManager';
import AuditLogViewer from './components/Audit/AuditLogViewer';
import DeveloperControlPanel from './components/Developer/DeveloperControlPanel';
import { isTabAllowed, isOwnerUser } from './utils/rbac';
import {
  syncFetchAuthContext,
  getDerivedUsername,
  clearAuthSession,
  clearLegacyLocalAuthStorage
} from './utils/fetchAuth';

import LoginModal from './components/Auth/LoginModal';
import NepaliCalendarModal from './components/Common/NepaliCalendarModal';
import SlipPrintModal from './components/Common/SlipPrintModal';
import FarmerProfileModal from './components/Common/FarmerProfileModal';
import ErrorBoundary from './components/Common/ErrorBoundary';
import { LanguageProvider, useLanguage } from './context/LanguageContext';

const ACTIVE_TENANT_STORAGE_KEY = 'dairy_active_tenant';
const ACTIVE_TAB_STORAGE_KEY = 'dairy_active_tab';

const DEFAULT_FALLBACK_TENANT = {
  id: 2,
  name: 'sfacl',
  organizationName: 'साना किसान कृषि सहकारी सस्था लि.',
  address: 'गौशाला-१२ महोत्तरी नेपाल',
  timezone: 'Asia/Kathmandu',
  host: 'sfacl.dairynepal.com',
  expirationDateTimeUtms: Date.now() + 365 * 24 * 3600 * 1000
};

function readSessionUserFromStorage() {
  clearLegacyLocalAuthStorage();
  try {
    const rawToken = sessionStorage.getItem('dairy_token') || '';
    const rawUser = sessionStorage.getItem('dairy_user');
    if (!rawToken || !rawUser) return null;
    const parsed = JSON.parse(rawUser);
    return parsed && parsed.id ? parsed : null;
  } catch {
    return null;
  }
}

function loadInitialActiveTenant(user) {
  try {
    const rawSaved = sessionStorage.getItem(ACTIVE_TENANT_STORAGE_KEY);
    const savedTenant = rawSaved ? JSON.parse(rawSaved) : null;

    if (user && !isOwnerUser(user, { id: user.tenantId })) {
      const userTid = Number(user.tenantId);
      if (savedTenant && Number(savedTenant.id) === userTid) {
        return savedTenant;
      }
      return {
        id: userTid || 1,
        name: user.tenantName || '',
        organizationName: user.organizationName || 'Dairy Cooperative',
        address: '',
        timezone: 'Asia/Kathmandu',
        host: user.tenantName ? `${user.tenantName}.dairynepal.com` : '',
        expirationDateTimeUtms: Date.now() + 365 * 24 * 3600 * 1000
      };
    }

    if (savedTenant && savedTenant.id) {
      return savedTenant;
    }

    if (user?.tenantId) {
      return {
        id: Number(user.tenantId),
        name: user.tenantName || '',
        organizationName: user.organizationName || 'Dairy Cooperative',
        address: '',
        timezone: 'Asia/Kathmandu',
        host: user.tenantName ? `${user.tenantName}.dairynepal.com` : '',
        expirationDateTimeUtms: Date.now() + 365 * 24 * 3600 * 1000
      };
    }
  } catch (_) {}
  return DEFAULT_FALLBACK_TENANT;
}

function saveActiveTenantToStorage(tenantObj) {
  if (!tenantObj || !tenantObj.id) return;
  try {
    sessionStorage.setItem(ACTIVE_TENANT_STORAGE_KEY, JSON.stringify(tenantObj));
  } catch (_) {}
}

function DairyMainApp() {
  const { lang, t } = useLanguage();
  const [currentUser, setCurrentUser] = useState(() => readSessionUserFromStorage());

  const [activeTenant, setActiveTenant] = useState(() => {
    const u = readSessionUserFromStorage();
    return loadInitialActiveTenant(u);
  });

  const applyActiveTenant = useCallback((nextTenant) => {
    if (!nextTenant || !nextTenant.id) return;
    setActiveTenant(nextTenant);
    saveActiveTenantToStorage(nextTenant);
  }, []);

  // Make Developer Console the PRIMARY landing page for the owner, while preserving tab across refreshes
  const [activeTab, setActiveTab] = useState(() => {
    try {
      const u = readSessionUserFromStorage();
      const initialTenant = loadInitialActiveTenant(u);
      const savedTab = sessionStorage.getItem(ACTIVE_TAB_STORAGE_KEY);
      if (savedTab && u && isTabAllowed(savedTab, u.roles || ['User'], initialTenant, u)) {
        return savedTab;
      }
      const isOwner = u ? isOwnerUser(u, initialTenant) : true;
      return isOwner ? 'platform' : 'dashboard';
    } catch {
      return 'platform';
    }
  });
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsSubTab, setSettingsSubTab] = useState('units');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('dairy_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleSidebar = () => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setSidebarCollapsed(prev => {
        const next = !prev;
        try { localStorage.setItem('dairy_sidebar_collapsed', String(next)); } catch (_) {}
        return next;
      });
    } else {
      setSidebarOpen(prev => !prev);
    }
  };

  const handleNavigateTab = (tab, subTab) => {
    const roles = currentUser?.roles || ['User'];
    if (!isTabAllowed(tab, roles, activeTenant, currentUser)) return;
    setActiveTab(tab);
    if (subTab) setSettingsSubTab(subTab);
    setSidebarOpen(false);
  };

  // Modals
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [calendarModalOpen, setCalendarModalOpen] = useState(false);
  const [fatSnfConfigModalOpen, setFatSnfConfigModalOpen] = useState(false);
  const [slipModalOpen, setSlipModalOpen] = useState(false);
  const [slipModalData, setSlipModalData] = useState({ type: '', data: null });
  const [farmerProfileState, setFarmerProfileState] = useState({ isOpen: false, farmer: null, tab: 'all' });

  // Auth & Tenant State
  const [authToken, setAuthToken] = useState(() => {
    try {
      return readSessionUserFromStorage() ? (sessionStorage.getItem('dairy_token') || '') : '';
    } catch {
      return '';
    }
  });

  const [availableTenants, setAvailableTenants] = useState([]);

  // Core Data States
  const [analytics, setAnalytics] = useState(null);
  const [cashBank, setCashBank] = useState({ cashBalance: 0, bankBalance: 0, totalBalance: 0 });
  const [collections, setCollections] = useState([]);
  const [orders, setOrders] = useState([]);
  const [futureOrders, setFutureOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [inventorySummary, setInventorySummary] = useState([]);
  const [stockMovements, setStockMovements] = useState([]);
  const [units, setUnits] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [batches, setBatches] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [users, setUsers] = useState([]);
  const [fatSnfConfig, setFatSnfConfig] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);

  // Fetch all core system data
  const fetchData = useCallback(async () => {
    if (!currentUser) {
      setLoading(false);
      return;
    }
    try {
      syncFetchAuthContext({
        user: currentUser,
        token: authToken,
        tenantId: activeTenant?.id || 1
      });
      const tenantHeaders = {
        'x-tenant-id': String(activeTenant?.id || 1),
        'x-user-name': encodeURIComponent(currentUser?.name || 'System Admin'),
        'x-username': encodeURIComponent(getDerivedUsername(currentUser)),
        'x-user-id': String(currentUser?.id || 1),
        'x-user-email': currentUser?.email || ''
      };

      const [
        sessionRes,
        tenantsRes,
        analyticsRes,
        cashBankRes,
        collectionsRes,
        ordersRes,
        futureOrdersRes,
        productsRes,
        invRes,
        movementsRes,
        unitsRes,
        custRes,
        paymentsRes,
        purchasesRes,
        batchesRes,
        expensesRes,
        ledgerRes,
        usersRes,
        configRes,
        auditRes
      ] = await Promise.all([
        fetch('/api/auth/session', { headers: tenantHeaders }),
        fetch('/api/Tenant'),
        fetch('/api/Reports/dashboard', { headers: tenantHeaders }),
        fetch('/api/Finance/cash-bank-summary', { headers: tenantHeaders }),
        fetch('/api/MilkCollection', { headers: tenantHeaders }),
        fetch('/api/Order', { headers: tenantHeaders }),
        fetch('/api/Order/future-orders', { headers: tenantHeaders }),
        fetch('/api/Product', { headers: tenantHeaders }),
        fetch('/api/Inventory/summary', { headers: tenantHeaders }),
        fetch('/api/Inventory/movements', { headers: tenantHeaders }),
        fetch('/api/Unit', { headers: tenantHeaders }),
        fetch('/api/Customer?maxResultCount=10000', { headers: tenantHeaders }),
        fetch('/api/MilkCollectionPayment', { headers: tenantHeaders }),
        fetch('/api/Purchase', { headers: tenantHeaders }),
        fetch('/api/Production', { headers: tenantHeaders }),
        fetch('/api/Finance/expenses', { headers: tenantHeaders }),
        fetch('/api/Finance/ledger', { headers: tenantHeaders }),
        fetch('/api/UserManager', { headers: tenantHeaders }),
        fetch('/api/MilkFatAndSnfConfiguration', { headers: tenantHeaders }),
        fetch('/api/AuditLog?maxResultCount=500', { headers: tenantHeaders })
      ]);

      if (sessionRes.status === 401) {
        return;
      }

      if (sessionRes.ok) {
        const sessionData = await sessionRes.json().catch(() => null);
        const verifiedUser = sessionData?.user;
        if (verifiedUser && verifiedUser.id) {
          if (Number(verifiedUser.id) !== Number(currentUser.id)) {
            clearAuthSession({ markDateReset: true });
            setCurrentUser(null);
            setAuthToken('');
            return;
          }
          const mergedUser = {
            ...currentUser,
            ...verifiedUser,
            username: getDerivedUsername(verifiedUser)
          };
          if (
            mergedUser.name !== currentUser.name ||
            mergedUser.username !== currentUser.username ||
            mergedUser.email !== currentUser.email ||
            Number(mergedUser.tenantId) !== Number(currentUser.tenantId) ||
            JSON.stringify(mergedUser.roles) !== JSON.stringify(currentUser.roles)
          ) {
            setCurrentUser(mergedUser);
            try { sessionStorage.setItem('dairy_user', JSON.stringify(mergedUser)); } catch (_) {}
          }
        }
      }

      if (tenantsRes.ok) {
        const d = await tenantsRes.json();
        const list = d.items || [];
        setAvailableTenants(list);
        if (list.length > 0) {
          const isPlatformOwner = currentUser && isOwnerUser(currentUser, { id: currentUser.tenantId });
          const desiredTid = !isPlatformOwner && currentUser?.tenantId
            ? Number(currentUser.tenantId)
            : Number(activeTenant?.id);
          const matched = list.find(t => Number(t.id) === desiredTid) ||
            (currentUser?.tenantId ? list.find(t => Number(t.id) === Number(currentUser.tenantId)) : null) ||
            list[0];
          if (matched) {
            const changed =
              Number(matched.id) !== Number(activeTenant?.id) ||
              matched.organizationName !== activeTenant?.organizationName ||
              matched.name !== activeTenant?.name ||
              matched.address !== activeTenant?.address ||
              matched.status !== activeTenant?.status ||
              !activeTenant?.modules ||
              JSON.stringify(matched.modules) !== JSON.stringify(activeTenant?.modules);
            if (changed) {
              applyActiveTenant({ ...activeTenant, ...matched });
            }
          }
        }
      }
      if (analyticsRes.ok) setAnalytics(await analyticsRes.json());
      if (cashBankRes.ok) setCashBank(await cashBankRes.json());
      if (collectionsRes.ok) {
        const d = await collectionsRes.json();
        setCollections(d.items || []);
      }
      if (ordersRes.ok) {
        const d = await ordersRes.json();
        setOrders(d.items || []);
      }
      if (futureOrdersRes.ok) {
        const d = await futureOrdersRes.json();
        setFutureOrders(d.items || []);
      }
      if (productsRes.ok) {
        const d = await productsRes.json();
        setProducts(d.items || []);
      }
      if (invRes.ok) setInventorySummary(await invRes.json());
      if (movementsRes.ok) {
        const d = await movementsRes.json();
        setStockMovements(d.items || []);
      }
      if (unitsRes.ok) {
        const d = await unitsRes.json();
        setUnits(d.items || []);
      }
      if (custRes.ok) {
        const d = await custRes.json();
        setCustomers(d.items || []);
      }
      if (paymentsRes.ok) {
        const d = await paymentsRes.json();
        setPayments(d.items || []);
      }
      if (purchasesRes.ok) {
        const d = await purchasesRes.json();
        setPurchases(d.items || []);
      }
      if (batchesRes.ok) {
        const d = await batchesRes.json();
        setBatches(d.items || []);
      }
      if (expensesRes.ok) {
        const d = await expensesRes.json();
        setExpenses(d.items || []);
      }
      if (ledgerRes.ok) {
        const d = await ledgerRes.json();
        setLedger(d.items || []);
      }
      if (usersRes.ok) {
        const d = await usersRes.json();
        setUsers(d.items || []);
      }
      if (configRes.ok) setFatSnfConfig(await configRes.json());
      if (auditRes.ok) {
        const d = await auditRes.json();
        setAuditLogs(d.items || []);
      }
    } catch (err) {
      console.error('Error fetching dairy data:', err);
    } finally {
      setLoading(false);
    }
  }, [activeTenant?.id, currentUser?.name, currentUser?.id, currentUser?.email]);

  useEffect(() => {
    syncFetchAuthContext({
      user: currentUser,
      token: authToken,
      tenantId: activeTenant?.id || 1
    });
  }, [currentUser, authToken, activeTenant?.id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const roles = currentUser?.roles || ['User'];
    if (!isTabAllowed(activeTab, roles, activeTenant, currentUser)) {
      setActiveTab(isOwnerUser(currentUser, activeTenant) ? 'platform' : 'dashboard');
    } else if (currentUser) {
      try { sessionStorage.setItem(ACTIVE_TAB_STORAGE_KEY, activeTab); } catch (_) {}
    }
  }, [activeTab, currentUser, activeTenant]);

  // Handle Session Expiration: clear auth & date lock, prompt login
  useEffect(() => {
    const onSessionExpired = () => {
      clearAuthSession({ markDateReset: true });
      setCurrentUser(null);
      setAuthToken('');
      setActiveTenant(DEFAULT_FALLBACK_TENANT);
      setLoginModalOpen(false);
    };

    window.addEventListener('dairy:session_expired', onSessionExpired);
    return () => window.removeEventListener('dairy:session_expired', onSessionExpired);
  }, []);

  const handleTenantUpdated = useCallback(async () => {
    await fetchData();
    try {
      const res = await fetch(`/api/Tenant/${activeTenant?.id || 1}`);
      if (res.ok) {
        const fresh = await res.json();
        applyActiveTenant(fresh);
      }
    } catch (_) {}
  }, [fetchData, activeTenant?.id, applyActiveTenant]);

  const handleSwitchTenant = async (tOrId) => {
    if (!tOrId) return;
    let switchedTenant = null;
    if (typeof tOrId === 'object') {
      switchedTenant = tOrId;
      applyActiveTenant(tOrId);
    } else {
      const numId = Number(tOrId);
      const found = availableTenants.find(t => Number(t.id) === numId);
      if (found) {
        switchedTenant = found;
        applyActiveTenant(found);
      } else {
        try {
          const res = await fetch(`/api/Tenant/${numId}`);
          if (res.ok) {
            const fresh = await res.json();
            switchedTenant = fresh;
            applyActiveTenant(fresh);
          }
        } catch (err) {
          console.error('Error switching cooperative:', err);
        }
      }
    }
    // If switched away from owner tenant, exit Developer Console immediately
    const nextTid = Number(switchedTenant?.id || (typeof tOrId === 'number' ? tOrId : 1));
    if (nextTid !== 1 || !isOwnerUser(currentUser, switchedTenant)) {
      if (activeTab === 'platform') {
        setActiveTab('dashboard');
      }
    }
  };

  const handleLoginSuccess = (data) => {
    const loggedUser = data.user ? {
      ...data.user,
      username: getDerivedUsername(data.user)
    } : null;
    const nextTenant = data.activeTenant || activeTenant;
    const nextTenantId = nextTenant?.id || 1;
    syncFetchAuthContext({
      user: loggedUser,
      token: data.token || '',
      tenantId: nextTenantId
    });
    setCurrentUser(loggedUser);
    if (data.token) {
      setAuthToken(data.token);
      try { sessionStorage.setItem('dairy_token', data.token); } catch (e) {}
    } else {
      setAuthToken('');
      try { sessionStorage.removeItem('dairy_token'); } catch (e) {}
    }
    if (data.activeTenant) {
      applyActiveTenant(data.activeTenant);
    } else if (nextTenant?.id) {
      saveActiveTenantToStorage(nextTenant);
    }
    clearLegacyLocalAuthStorage();
    try {
      sessionStorage.setItem('dairy_user', JSON.stringify(loggedUser));
      sessionStorage.removeItem(ACTIVE_TAB_STORAGE_KEY);
      // Reset collection date and time lock upon next login
      sessionStorage.removeItem('dairy_milk_collection_date_lock');
      sessionStorage.removeItem('dairy_reset_datetime_on_next_login');
    } catch (e) {}

    // Dispatch reset event so collection date and time resets to current
    window.dispatchEvent(new CustomEvent('dairy:reset_collection_datetime'));

    // Developer Console is PRIMARY landing page for Platform Owner
    if (isOwnerUser(loggedUser, nextTenant)) {
      setActiveTab('platform');
    } else {
      setActiveTab('dashboard');
    }
    setLoginModalOpen(false);
    fetchData();
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (_) {}
    clearAuthSession({ markDateReset: true });
    setCurrentUser(null);
    setAuthToken('');
    setActiveTenant(DEFAULT_FALLBACK_TENANT);
    setLoginModalOpen(false);

    // Dispatch reset event
    window.dispatchEvent(new CustomEvent('dairy:reset_collection_datetime'));
  };

  const handleOpenPrintSlip = (type, data) => {
    setSlipModalData({ type, data });
    setSlipModalOpen(true);
  };

  const handleInspectFarmer = (farmerOrRef, tab = 'all') => {
    if (!farmerOrRef) return;
    const matched = customers.find(
      c => Number(c.id) === Number(farmerOrRef.id) ||
        (farmerOrRef.code && String(c.code) === String(farmerOrRef.code))
    ) || farmerOrRef;
    setFarmerProfileState({ isOpen: true, farmer: matched, tab: tab || 'all' });
  };

  const subscriptionWarning = activeTenant?.expirationDateTimeUtms && activeTenant.expirationDateTimeUtms < Date.now() + 30 * 86400000 ? {
    isExpired: activeTenant.expirationDateTimeUtms < Date.now(),
    message: activeTenant.expirationDateTimeUtms < Date.now()
      ? (lang === 'en' ? 'Warning: Software subscription expired. Please renew.' : 'सावधानी: यो संस्थाको सफ्टवेयर सदस्यता समाप्त भएको छ । कृपया तुरुन्त नवीकरण गर्नुहोस् ।')
      : (lang === 'en' ? 'Notice: Software subscription expires soon. Please renew on time.' : 'सूचना: सफ्टवेयर सदस्यता चाँडै समाप्त हुँदैछ । कृपया समयमै नवीकरण गर्नुहोस् ।')
  } : null;

  if (!currentUser) {
    return (
      <ErrorBoundary>
        <LoginModal
          isOpen={true}
          isFullScreen={true}
          onClose={null}
          currentUser={null}
          activeTenant={activeTenant}
          onLoginSuccess={handleLoginSuccess}
          onLogout={handleLogout}
        />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="h-screen print:h-auto bg-slate-100 dark:bg-slate-950 flex flex-col overflow-hidden print:overflow-visible text-slate-800 dark:text-slate-100 antialiased font-sans">
        {/* Top Navbar */}
        <Navbar
          currentUser={currentUser}
          activeTenant={activeTenant}
          availableTenants={availableTenants}
          onSwitchTenant={handleSwitchTenant}
          onOpenLogin={() => setLoginModalOpen(true)}
          onLogout={handleLogout}
          onOpenCalendar={() => setCalendarModalOpen(true)}
          subscriptionWarning={subscriptionWarning}
          onToggleSidebar={handleToggleSidebar}
          isSidebarOpen={sidebarOpen}
          onNavigateTab={handleNavigateTab}
          onOpenFatSnfConfig={() => setFatSnfConfigModalOpen(true)}
        />

        {/* Body Layout: Sidebar + Main Content */}
        <div className="flex-1 min-h-0 flex overflow-hidden print:overflow-visible">
          <Sidebar
            activeTab={activeTab}
            onTabChange={handleNavigateTab}
            currentUser={currentUser}
            activeTenant={activeTenant}
            isCollapsed={sidebarCollapsed}
            onToggleCollapse={() => {
              setSidebarCollapsed(prev => {
                const next = !prev;
                try { localStorage.setItem('dairy_sidebar_collapsed', String(next)); } catch (_) {}
                return next;
              });
            }}
            isOpen={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
            counts={{
              'milk-collection': collections.length,
              'future-orders': futureOrders.length,
              'inventory': inventorySummary.filter(i => i.isLowStock).length,
              'audit-logs': auditLogs.length
            }}
          />

          <main className="flex-1 min-h-0 p-4 lg:p-6 overflow-y-auto print:overflow-visible">
            {activeTab === 'dashboard' && (
              <DairyDashboard
                analytics={analytics}
                cashBank={cashBank}
                inventorySummary={inventorySummary}
                recentCollections={collections}
                recentOrders={orders}
                onNavigateTab={setActiveTab}
                onOpenAddMilk={() => setActiveTab('milk-collection')}
                onOpenPos={() => setActiveTab('pos-sales')}
                onOpenRecordExpense={() => setActiveTab('finance')}
                onOpenFarmerPayment={() => setActiveTab('farmer-payments')}
                onInspectFarmer={handleInspectFarmer}
              />
            )}

            {activeTab === 'milk-collection' && (
              <MilkCollectionManager
                collections={collections}
                farmers={customers.filter(c => c.customerType === 1 || c.customerType === 3)}
                config={fatSnfConfig}
                tenant={activeTenant}
                currentUser={currentUser}
                onRefresh={fetchData}
                onPrintSlip={(col) => handleOpenPrintSlip('milk-collection', col)}
                onInspectFarmer={handleInspectFarmer}
              />
            )}

            {activeTab === 'fat-snf-config' && (
              <FatSnfPricingManager
                config={fatSnfConfig}
                onOpenEditModal={() => setFatSnfConfigModalOpen(true)}
              />
            )}

            {activeTab === 'farmer-payments' && (
              <FarmerPaymentManager
                farmers={customers}
                payments={payments}
                collections={collections}
                auditLogs={auditLogs}
                tenant={activeTenant}
                onRefresh={fetchData}
                onPrintSlip={(farmer) => handleOpenPrintSlip('farmer-statement', farmer)}
                onPrintPaymentSlip={(payment) => handleOpenPrintSlip('farmer-slip', payment)}
                onPrintMilkSlip={(col) => handleOpenPrintSlip('milk-collection', col)}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'pos-sales' && (
              <InstantSalePOS
                products={products}
                inventorySummary={inventorySummary}
                customers={customers}
                orders={orders}
                units={units}
                tenant={activeTenant}
                onRefresh={fetchData}
                onPrintReceipt={(ord) => handleOpenPrintSlip('sale-slip', ord)}
              />
            )}

            {activeTab === 'future-orders' && (
              <OrderManager
                futureOrders={futureOrders}
                customers={customers}
                products={products}
                units={units}
                tenant={activeTenant}
                onRefresh={fetchData}
                onPrintSlip={(ord) => handleOpenPrintSlip('sale-slip', ord)}
              />
            )}

            {activeTab === 'inventory' && (
              <InventoryManager
                products={products}
                inventorySummary={inventorySummary}
                units={units}
                movements={stockMovements}
                onRefresh={fetchData}
              />
            )}

            {activeTab === 'production' && (
              <ProductionManager
                batches={batches}
                products={products}
                onRefresh={fetchData}
              />
            )}

            {activeTab === 'purchases' && (
              <PurchaseManager
                purchases={purchases}
                products={products}
                onRefresh={fetchData}
              />
            )}

            {activeTab === 'finance' && (
              <FinanceManager
                cashBank={cashBank}
                ledger={ledger}
                expenses={expenses}
                customers={customers}
                onRefresh={fetchData}
              />
            )}

            {activeTab === 'customers' && (
              <CustomerManager
                customers={customers}
                collections={collections}
                payments={payments}
                auditLogs={auditLogs}
                onRefresh={fetchData}
                onOpenRecordMilk={() => setActiveTab('milk-collection')}
                onOpenRecordPayment={() => setActiveTab('farmer-payments')}
                onPrintFarmerReport={(f) => handleOpenPrintSlip('farmer-statement', f)}
                onPrintSlip={(data) => handleOpenPrintSlip('milk-collection', data)}
              />
            )}

            {activeTab === 'reports' && (
              <ReportsManager
                analytics={analytics}
                collections={collections}
                orders={orders}
                tenant={activeTenant}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsManager
                tenant={activeTenant}
                units={units}
                users={users}
                currentUser={currentUser}
                onRefresh={fetchData}
                initialTab={settingsSubTab}
              />
            )}

            {activeTab === 'audit-logs' && (
              <AuditLogViewer
                auditLogs={auditLogs}
                onRefresh={fetchData}
                activeTenant={activeTenant}
              />
            )}

            {activeTab === 'platform' && isOwnerUser(currentUser, activeTenant) && (
              <DeveloperControlPanel
                authToken={authToken}
                currentUser={currentUser}
                onTenantUpdated={handleTenantUpdated}
                onSwitchTenant={handleSwitchTenant}
              />
            )}
          </main>
        </div>

        {/* Global Modals */}
        <LoginModal
          isOpen={loginModalOpen}
          onClose={() => setLoginModalOpen(false)}
          currentUser={currentUser}
          activeTenant={activeTenant}
          onLoginSuccess={handleLoginSuccess}
          onLogout={handleLogout}
        />

        <NepaliCalendarModal
          isOpen={calendarModalOpen}
          onClose={() => setCalendarModalOpen(false)}
        />

        <MilkFatSnfConfigModal
          isOpen={fatSnfConfigModalOpen}
          onClose={() => setFatSnfConfigModalOpen(false)}
          config={fatSnfConfig}
          onSaveSuccess={(cfg) => {
            setFatSnfConfig(cfg);
            fetchData();
          }}
        />

        <FarmerProfileModal
          isOpen={farmerProfileState.isOpen}
          farmer={farmerProfileState.farmer}
          onClose={() => setFarmerProfileState({ isOpen: false, farmer: null, tab: 'all' })}
          defaultTab={farmerProfileState.tab}
          initialCollections={collections}
          initialPayments={payments}
          initialAuditLogs={auditLogs}
          tenant={activeTenant}
          onOpenRecordMilk={() => {
            setFarmerProfileState({ isOpen: false, farmer: null, tab: 'all' });
            handleNavigateTab('milk-collection');
          }}
          onOpenRecordPayment={() => {
            setFarmerProfileState({ isOpen: false, farmer: null, tab: 'all' });
            handleNavigateTab('farmer-payments');
          }}
          onPrintStatement={(f) => handleOpenPrintSlip('farmer-statement', f)}
          onPrintMilkSlip={(col) => handleOpenPrintSlip('milk-collection', col)}
          onPrintPaymentSlip={(p) => handleOpenPrintSlip('farmer-slip', p)}
          refreshTrigger={collections.length + payments.length + auditLogs.length}
        />

        <SlipPrintModal
          isOpen={slipModalOpen}
          onClose={() => setSlipModalOpen(false)}
          slipType={slipModalData.type}
          data={slipModalData.data}
          tenant={activeTenant}
          customers={customers}
        />
      </div>
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <DairyMainApp />
    </LanguageProvider>
  );
}
