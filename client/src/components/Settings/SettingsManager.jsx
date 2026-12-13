import React, { useState, useEffect } from 'react';
import {
  Trash2,
  Building,
  Plus,
  Edit,
  Check,
  X,
  Lock,
  MapPin,
  Phone,
  User,
  Star,
  CheckCircle2,
  AlertCircle,
  Shield,
  ShieldCheck,
  UserCog
} from 'lucide-react';
import { formatNepaliCurrency } from '../../utils/nepaliDate';
import { useLanguage } from '../../context/LanguageContext';
import { sanitizePhoneInput, MAX_PHONE_DIGITS } from '../../utils/numberInput';
import {
  TENANT_USER_ROLES,
  getRoleMetadata,
  getPrimaryUserRoleKey
} from '../../utils/rbac';

/**
 * Shared role picker for tenant-end user creation & role assignment.
 * Only allows Counter Staff ('User') and Dairy Manager ('Admin');
 * Software Administrator ('SuperAdmin') is excluded from the user end.
 */
function RoleSelectorCards({ value, onChange, lang, currentUser }) {
  const assignerName = currentUser?.name || currentUser?.username || (lang === 'en' ? 'Dairy Manager' : 'डेरी व्यवस्थापक');
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-bold text-slate-700">
          {lang === 'en' ? 'Assign Role & Permissions *' : 'भूमिका तथा अधिकार छनौट *'}
        </label>
        <span className="text-[10px] font-semibold text-slate-500">
          {lang === 'en' ? `Assigned by: ${assignerName}` : `भूमिका तोक्ने: ${assignerName}`}
        </span>
      </div>
      <div className="space-y-2">
        {TENANT_USER_ROLES.map((roleDef) => {
          const selected = value === roleDef.id;
          const perms = lang === 'en' ? roleDef.permissionsEn : roleDef.permissionsNe;
          return (
            <button
              key={roleDef.id}
              type="button"
              onClick={() => onChange(roleDef.id)}
              className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                selected
                  ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/20'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                    selected ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white'
                  }`}>
                    {selected && <Check className="w-2.5 h-2.5" />}
                  </span>
                  <span className="font-extrabold text-xs text-slate-800">
                    {lang === 'en' ? roleDef.labelEn : roleDef.labelNe}
                  </span>
                </div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  roleDef.canAssignRoles
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-100 text-slate-600'
                }`}>
                  {lang === 'en' ? roleDef.canAssignEn : roleDef.canAssignNe}
                </span>
              </div>
              <div className="mt-2 pl-6 flex flex-wrap gap-1.5">
                {perms.map((p, idx) => (
                  <span
                    key={idx}
                    className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600"
                  >
                    {p}
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function SettingsManager({
  tenant,
  units = [],
  users = [],
  currentUser,
  onRefresh,
  initialTab = 'units'
}) {
  const { lang, t } = useLanguage();
  const [activeTab, setActiveTab] = useState(initialTab || 'units');

  React.useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);
  const [unitName, setUnitName] = useState('');
  const [unitNepali, setUnitNepali] = useState('');
  const [unitCode, setUnitCode] = useState('');

  // Branches Management State
  const [branches, setBranches] = useState([]);
  const [loadingBranches, setLoadingBranches] = useState(false);
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState(null);
  const [branchForm, setBranchForm] = useState({
    name: '',
    nameInNepali: '',
    code: '',
    address: '',
    phone: '',
    inCharge: '',
    isActive: true,
    isDefault: false
  });
  const [branchError, setBranchError] = useState('');

  const isMultiBranchEnabled = Boolean(tenant?.modules?.multiBranch);

  const fetchBranches = async () => {
    try {
      setLoadingBranches(true);
      const res = await fetch('/api/Branch');
      if (res.ok) {
        const data = await res.json();
        setBranches(data.items || []);
      }
    } catch (e) {
      console.error('Error fetching branches:', e);
    } finally {
      setLoadingBranches(false);
    }
  };

  useEffect(() => {
    fetchBranches();
  }, [tenant?.id]);

  const handleOpenBranchModal = (branch = null) => {
    setBranchError('');
    if (branch) {
      setEditingBranch(branch);
      setBranchForm({
        name: branch.name || '',
        nameInNepali: branch.nameInNepali || '',
        code: branch.code || '',
        address: branch.address || '',
        phone: branch.phone || '',
        inCharge: branch.inCharge || '',
        isActive: branch.isActive !== false,
        isDefault: Boolean(branch.isDefault)
      });
    } else {
      if (!isMultiBranchEnabled && branches.length >= 1) {
        alert(lang === 'en'
          ? 'Multiple branches is disabled for this dairy. Please enable "Multiple Branches" in the Developer Console to add more branches.'
          : 'यस सहकारीका लागि बहु-शाखा सुविधा निष्क्रिय छ। थप शाखा थप्न डेभलपर कन्सोलबाट सुचारु गर्नुहोस्।');
        return;
      }
      setEditingBranch(null);
      const nextNum = branches.length + 1;
      setBranchForm({
        name: '',
        nameInNepali: '',
        code: `BR-0${nextNum}`,
        address: tenant?.address || '',
        phone: '',
        inCharge: '',
        isActive: true,
        isDefault: branches.length === 0
      });
    }
    setBranchModalOpen(true);
  };

  const handleSaveBranch = async (e) => {
    e.preventDefault();
    setBranchError('');
    if (!branchForm.name.trim()) {
      setBranchError(lang === 'en' ? 'Branch name is required' : 'शाखाको नाम आवश्यक छ');
      return;
    }

    try {
      setLoading(true);
      const url = editingBranch ? `/api/Branch/${editingBranch.id}` : '/api/Branch';
      const method = editingBranch ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(branchForm)
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save branch');
      }
      setBranchModalOpen(false);
      await fetchBranches();
      if (onRefresh) onRefresh();
    } catch (err) {
      setBranchError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteBranch = async (branchId, branchName) => {
    if (!confirm(lang === 'en' ? `Are you sure you want to delete branch "${branchName}"?` : `के तपाईं "${branchName}" शाखा मेटाउन निश्चित हुनुहुन्छ?`)) return;
    try {
      const res = await fetch(`/api/Branch/${branchId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to delete branch');
        return;
      }
      await fetchBranches();
      if (onRefresh) onRefresh();
    } catch (e) {
      console.error(e);
      alert('Error deleting branch');
    }
  };

  // User Form
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userUsername, setUserUsername] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userName, setUserName] = useState('');
  const [userPassword, setUserPassword] = useState('Password123');
  const [userRole, setUserRole] = useState('User');
  const [userError, setUserError] = useState('');

  // Assign / Update Role Modal
  const [assignRoleModalOpen, setAssignRoleModalOpen] = useState(false);
  const [assignRoleTarget, setAssignRoleTarget] = useState(null);
  const [assignRoleValue, setAssignRoleValue] = useState('User');
  const [assignRoleError, setAssignRoleError] = useState('');
  const [assignRoleLoading, setAssignRoleLoading] = useState(false);

  // Renewal Modal
  const [renewModalOpen, setRenewModalOpen] = useState(false);
  const [renewMonths, setRenewMonths] = useState(12);
  const [renewAmount, setRenewAmount] = useState(35000);
  const [loading, setLoading] = useState(false);

  const handleAddUnit = async (e) => {
    e.preventDefault();
    if (!unitName) return;

    try {
      const res = await fetch('/api/Unit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: unitName, nameInNepali: unitNepali, code: unitCode })
      });
      if (res.ok) {
        setUnitName('');
        setUnitNepali('');
        setUnitCode('');
        if (onRefresh) onRefresh();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteUnit = async (id) => {
    const confirmMsg = lang === 'en' ? 'Are you sure you want to delete this unit?' : 'के तपाईं यो एकाइ मेटाउन निश्चित हुनुहुन्छ?';
    if (!confirm(confirmMsg)) return;
    try {
      const res = await fetch(`/api/Unit/${id}`, { method: 'DELETE' });
      if (res.ok && onRefresh) onRefresh();
    } catch (e) {
      console.error(e);
    }
  };

  const handleAddUser = async (e) => {
    e.preventDefault();
    if (!userUsername || !userName) return;
    setUserError('');

    try {
      const safeRole = userRole === 'Admin' ? 'Admin' : 'User';
      const res = await fetch('/api/UserManager', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: userUsername,
          email: userEmail,
          name: userName,
          password: userPassword,
          roles: [safeRole],
          tenantId: tenant?.id || 1
        })
      });
      const data = await res.json();

      if (res.ok) {
        setUserModalOpen(false);
        setUserUsername('');
        setUserEmail('');
        setUserName('');
        setUserRole('User');
        setUserError('');
        if (onRefresh) onRefresh();
      } else {
        setUserError(data.error || data.message || 'Failed to create user');
      }
    } catch (e) {
      console.error(e);
      setUserError('Unable to reach server');
    }
  };

  const handleToggleUserStatus = async (userId) => {
    try {
      const res = await fetch('/api/UserManager/toggle-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error || 'Unable to change account status');
        return;
      }
      if (onRefresh) onRefresh();
    } catch (e) {
      console.error(e);
    }
  };

  const handleOpenAssignRole = (user) => {
    setAssignRoleError('');
    setAssignRoleTarget(user);
    const currentKey = getPrimaryUserRoleKey(user?.roles);
    setAssignRoleValue(currentKey === 'Admin' ? 'Admin' : 'User');
    setAssignRoleModalOpen(true);
  };

  const handleSaveAssignedRole = async (e) => {
    e.preventDefault();
    if (!assignRoleTarget) return;
    setAssignRoleError('');
    setAssignRoleLoading(true);
    try {
      const safeRole = assignRoleValue === 'Admin' ? 'Admin' : 'User';
      const res = await fetch(`/api/UserManager/${assignRoleTarget.id}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roles: [safeRole] })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Failed to update role');
      }
      setAssignRoleModalOpen(false);
      setAssignRoleTarget(null);
      if (onRefresh) onRefresh();
    } catch (err) {
      setAssignRoleError(err.message);
    } finally {
      setAssignRoleLoading(false);
    }
  };

  const handleRenewSubscription = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await fetch('/api/Tenant/renew', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: tenant?.id,
          extendedMonths: Number(renewMonths),
          amountPaid: Number(renewAmount),
          remarks: lang === 'en' ? `Subscription renewal (${renewMonths} months)` : `सदस्यता नवीकरण (${renewMonths} महिना)`
        })
      });

      if (res.ok) {
        setRenewModalOpen(false);
        if (onRefresh) onRefresh();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const isExpired = tenant?.expirationDateTimeUtms && tenant.expirationDateTimeUtms < Date.now();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 lg:p-6 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <h2 className="text-xl font-black text-slate-800 leading-tight">
            {t('settingsTitle')}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {t('settingsSubtitle')}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('units')}
          className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition ${
            activeTab === 'units' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          {t('tabUnits')}
        </button>
        <button
          onClick={() => setActiveTab('users')}
          className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition ${
            activeTab === 'users' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          {t('tabUsers')}
        </button>
        <button
          onClick={() => setActiveTab('tenant')}
          className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition ${
            activeTab === 'tenant' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          {t('tabTenant')}
        </button>
        <button
          onClick={() => setActiveTab('branches')}
          className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 ${
            activeTab === 'branches' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Building className="w-3.5 h-3.5" />
          <span>{t('tabBranches') || (lang === 'en' ? 'Branches & Centers' : 'शाखा तथा संकलन केन्द्र')}</span>
          {branches.length > 0 && (
            <span className={`px-1.5 py-0.2 text-[10px] font-bold rounded-full ${
              activeTab === 'branches' ? 'bg-white text-emerald-700' : 'bg-slate-200 text-slate-700'
            }`}>
              {branches.length}
            </span>
          )}
        </button>
      </div>

      {/* Tab 1: Units Management */}
      {activeTab === 'units' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs h-fit">
            <h3 className="font-bold text-sm text-slate-800 mb-3">{lang === 'en' ? 'Add Unit' : 'नयाँ एकाइ थप्नुहोस्'}</h3>
            <form onSubmit={handleAddUnit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{lang === 'en' ? 'English Name' : 'अंग्रेजी नाम'}</label>
                <input
                  type="text"
                  placeholder="e.g. Litre"
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{lang === 'en' ? 'Nepali Name' : 'नेपाली नाम'}</label>
                <input
                  type="text"
                  placeholder="उदा: लिटर"
                  value={unitNepali}
                  onChange={(e) => setUnitNepali(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{t('code')}</label>
                <input
                  type="text"
                  placeholder="e.g. L"
                  value={unitCode}
                  onChange={(e) => setUnitCode(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none uppercase font-mono"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition shadow-md shadow-emerald-600/20"
              >
                {t('save')}
              </button>
            </form>
          </div>

          <div className="md:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase font-bold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">{lang === 'en' ? 'English Name' : 'अंग्रेजी नाम'}</th>
                  <th className="py-3 px-4">{lang === 'en' ? 'Nepali Name' : 'नेपाली नाम'}</th>
                  <th className="py-3 px-4">{t('code')}</th>
                  <th className="py-3 px-4 text-center">{t('action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {units.filter(u => !u.isDeleted).map(u => (
                  <tr key={u.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-2.5 px-4 font-bold text-slate-800">{u.name}</td>
                    <td className="py-2.5 px-4 text-slate-700">{u.nameInNepali || '-'}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-500">{u.code}</td>
                    <td className="py-2.5 px-4 text-center">
                      <button
                        onClick={() => handleDeleteUnit(u.id)}
                        className="p-1 rounded text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Users & Roles Management */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          {/* Role Permissions & Assignment Clarity Card */}
          <div className="bg-gradient-to-r from-emerald-50/90 via-white to-indigo-50/70 p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-emerald-600 text-white">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-extrabold text-xs sm:text-sm text-slate-800">
                    {lang === 'en' ? 'Role Permissions & Who Can Assign Roles' : 'भूमिका अनुमति र कसले भूमिका तोक्न सक्छ'}
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    {lang === 'en'
                      ? 'Only a Dairy Manager can create staff accounts and assign Dairy Manager or Counter Staff roles.'
                      : 'केवल डेरी व्यवस्थापकले मात्र कर्मचारी खाता खोल्न र डेरी व्यवस्थापक वा काउन्टर कर्मचारी भूमिका तोक्न सक्छन्।'}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {TENANT_USER_ROLES.map((roleDef) => (
                <div
                  key={roleDef.id}
                  className="bg-white p-3 rounded-xl border border-slate-200/90 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${roleDef.badgeClass}`}>
                      {lang === 'en' ? roleDef.labelEn : roleDef.labelNe}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      roleDef.canAssignRoles
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600'
                    }`}>
                      {lang === 'en' ? roleDef.canAssignEn : roleDef.canAssignNe}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-snug">
                    {lang === 'en' ? roleDef.summaryEn : roleDef.summaryNe}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-slate-800">
                  {lang === 'en' ? 'System Users & Assigned Roles' : 'प्रयोगकर्ता तथा तोकिएको भूमिका सूची'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {lang === 'en'
                    ? `${users.length} active or registered accounts in this dairy`
                    : `यस डेरीमा रहेका कुल ${users.length} प्रयोगकर्ता खाताहरू`}
                </p>
              </div>
              <button
                onClick={() => {
                  setUserError('');
                  setUserRole('User');
                  setUserModalOpen(true);
                }}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition flex items-center gap-1.5 shadow-sm shadow-emerald-600/20"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'en' ? 'Add User' : 'नयाँ प्रयोगकर्ता थप्नुहोस्'}</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 uppercase font-bold border-b">
                  <tr>
                    <th className="py-3 px-4">{lang === 'en' ? 'Name' : 'नाम'}</th>
                    <th className="py-3 px-4">{lang === 'en' ? 'Username' : 'प्रयोगकर्ता नाम'}</th>
                    <th className="py-3 px-4">{lang === 'en' ? 'Assigned Role & Access' : 'तोकिएको भूमिका र अधिकार'}</th>
                    <th className="py-3 px-4">{lang === 'en' ? 'Assigned By' : 'भूमिका तोक्ने व्यक्ति'}</th>
                    <th className="py-3 px-4 text-center">{t('status')}</th>
                    <th className="py-3 px-4 text-center">{t('action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map(u => {
                    const roleKey = getPrimaryUserRoleKey(u.roles);
                    const roleMeta = getRoleMetadata(u.roles);
                    const isPlatformSuperAdmin = roleKey === 'SuperAdmin';
                    const isSelf = Number(u.id) === Number(currentUser?.id);
                    const assignedDate = u.assignedAtUtms || u.creationDateTimeUtms;

                    return (
                      <tr key={u.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-800 flex items-center gap-1.5">
                            <span>{u.name}</span>
                            {isSelf && (
                              <span className="px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-black">
                                {lang === 'en' ? 'YOU' : 'तपाईं'}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">
                          <span className="font-bold text-slate-800">
                            @{u.username || (u.email ? u.email.split('@')[0] : 'user')}
                          </span>
                          {u.email && <span className="block text-[10px] text-slate-400">{u.email}</span>}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black border ${roleMeta.badgeClass}`}>
                              {isPlatformSuperAdmin ? <Lock className="w-2.5 h-2.5" /> : <Shield className="w-2.5 h-2.5" />}
                              <span>{lang === 'en' ? roleMeta.labelEn : roleMeta.labelNe}</span>
                            </span>
                            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                              roleMeta.canAssignRoles ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                            }`}>
                              {lang === 'en'
                                ? (roleMeta.canAssignRoles ? 'Can assign roles' : 'Operations only')
                                : (roleMeta.canAssignRoles ? 'भूमिका तोक्न सक्ने' : 'दैनिक कार्य मात्र')}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 mt-1 max-w-xs leading-snug">
                            {lang === 'en' ? roleMeta.summaryEn : roleMeta.summaryNe}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          {u.assignedBy ? (
                            <div>
                              <span className="font-semibold text-slate-700 block">
                                {u.assignedBy}
                                {u.assignedByUsername ? ` (@${u.assignedByUsername})` : ''}
                              </span>
                              {assignedDate && (
                                <span className="text-[10px] text-slate-400">
                                  {new Date(assignedDate).toLocaleDateString(lang === 'en' ? 'en-US' : 'ne-NP')}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">
                              {isPlatformSuperAdmin
                                ? (lang === 'en' ? 'Platform Console' : 'प्लेटफर्म कन्सोल')
                                : (lang === 'en' ? 'Cooperative Setup' : 'संस्था स्थापना')}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            u.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                          }`}>
                            {u.isActive ? (lang === 'en' ? 'Active' : 'सक्रिय') : (lang === 'en' ? 'Inactive' : 'निष्क्रिय')}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          {isPlatformSuperAdmin ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-1 rounded-lg">
                              <Lock className="w-3 h-3" />
                              <span>{lang === 'en' ? 'Platform Managed' : 'प्लेटफर्म व्यवस्थित'}</span>
                            </span>
                          ) : (
                            <div className="flex items-center justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleOpenAssignRole(u)}
                                disabled={isSelf}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                                  isSelf
                                    ? 'bg-slate-100 text-slate-300 cursor-not-allowed'
                                    : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200'
                                }`}
                                title={isSelf
                                  ? (lang === 'en' ? 'Cannot change your own role' : 'आफ्नो भूमिका आफैं बदल्न मिल्दैन')
                                  : (lang === 'en' ? 'Assign / Change Role' : 'भूमिका तोक्नुहोस् / बदल्नुहोस्')}
                              >
                                <UserCog className="w-3 h-3" />
                                <span>{lang === 'en' ? 'Assign Role' : 'भूमिका तोक्नुहोस्'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleUserStatus(u.id)}
                                disabled={isSelf}
                                className={`text-xs font-semibold underline ${
                                  isSelf
                                    ? 'text-slate-300 cursor-not-allowed no-underline'
                                    : 'text-slate-500 hover:text-slate-800'
                                }`}
                              >
                                {u.isActive ? (lang === 'en' ? 'Deactivate' : 'निष्क्रिय') : (lang === 'en' ? 'Activate' : 'सक्रिय')}
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Tenant & Subscription Details */}
      {activeTab === 'tenant' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-6 max-w-2xl">
          <div className="flex items-center justify-between border-b pb-4">
            <div>
              <h3 className="text-base font-extrabold text-slate-800">{lang === 'en' ? 'Dairy Cooperative Profile' : 'डेरी सहकारी संस्था विवरण'}</h3>
              <p className="text-xs text-slate-500">{lang === 'en' ? 'Institutional details, address, and ERP subscription status' : 'संस्थागत नाम, कार्यक्षेत्र, तथा सफ्टवेयर सदस्यता स्थिति'}</p>
            </div>
            <button
              onClick={() => setRenewModalOpen(true)}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition shadow-md shadow-emerald-600/20"
            >
              {lang === 'en' ? 'Renew Subscription' : 'सदस्यता नवीकरण गर्नुहोस्'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-slate-400 block mb-0.5">{lang === 'en' ? 'Organization Name:' : 'संस्थाको नाम:'}</span>
              <strong className="text-slate-800 text-sm">{tenant?.organizationName}</strong>
            </div>
            <div>
              <span className="text-slate-400 block mb-0.5">{lang === 'en' ? 'Host Subdomain:' : 'संस्थागत कोड / Host:'}</span>
              <code className="text-emerald-800 font-bold bg-emerald-50 px-2 py-0.5 rounded">{tenant?.host}</code>
            </div>
            <div>
              <span className="text-slate-400 block mb-0.5">{t('address')}:</span>
              <span className="text-slate-700 font-semibold">{tenant?.address}</span>
            </div>
            <div>
              <span className="text-slate-400 block mb-0.5">{lang === 'en' ? 'Timezone:' : 'टाइमजोन:'}</span>
              <span className="text-slate-700 font-mono">{tenant?.timezone}</span>
            </div>
            <div>
              <span className="text-slate-400 block mb-0.5">{lang === 'en' ? 'Subscription Expiry Date:' : 'सदस्यता समाप्त हुने मिति:'}</span>
              <strong className={`text-sm ${isExpired ? 'text-rose-600' : 'text-emerald-700'}`}>
                {tenant?.expirationDateTimeUtms ? new Date(tenant.expirationDateTimeUtms).toLocaleDateString(lang === 'en' ? 'en-US' : 'ne-NP') : (lang === 'en' ? 'Pending' : 'अनिश्चित')}
              </strong>
            </div>
            <div>
              <span className="text-slate-400 block mb-0.5">{lang === 'en' ? 'Annual Subscription Fee:' : 'वार्षिक शुल्क:'}</span>
              <span className="text-slate-800 font-bold">{formatNepaliCurrency(tenant?.subscriptionAmount || 35000)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Branches & Collection Centers Management */}
      {activeTab === 'branches' && (
        <div className="space-y-6">
          {/* Multi-Branch Status Banner */}
          <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isMultiBranchEnabled
              ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
              : 'bg-amber-50/80 border-amber-200 text-amber-950'
          }`}>
            <div className="flex items-start gap-3">
              <div className={`p-2 rounded-xl mt-0.5 ${
                isMultiBranchEnabled ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'
              }`}>
                {isMultiBranchEnabled ? <CheckCircle2 className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-extrabold text-sm">
                    {isMultiBranchEnabled
                      ? (lang === 'en' ? 'Multi-Branch Enabled' : 'बहु-शाखा सुविधा सक्रिय')
                      : (lang === 'en' ? 'Single Branch Restricted' : 'एकल शाखा मात्र अनुमति')}
                  </h4>
                  <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                    isMultiBranchEnabled ? 'bg-emerald-200 text-emerald-900' : 'bg-amber-200 text-amber-900'
                  }`}>
                    {isMultiBranchEnabled
                      ? (lang === 'en' ? 'Multi-Branch Plan' : 'बहु-शाखा')
                      : (lang === 'en' ? 'Single Branch Mode' : 'एकल-शाखा')}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  {isMultiBranchEnabled
                    ? (lang === 'en'
                        ? 'This dairy cooperative can create and operate multiple milk collection centers and sub-branches.'
                        : 'यस डेरी सहकारीले धेरै संकलन केन्द्रहरू तथा उप-शाखाहरू सिर्जना र व्यवस्थापन गर्न सक्दछ ।')
                    : (lang === 'en'
                        ? 'Multiple branches is disabled for this dairy. Only one primary branch is allowed. Enable in Developer Console to unlock.'
                        : 'यस सहकारीका लागि बहु-शाखा सुविधा निष्क्रिय छ। केवल १ प्राथमिक शाखा मात्र मान्य छ। थप शाखा खोल्न डेभलपर कन्सोलबाट सुचारु गर्नुहोस्।')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleOpenBranchModal(null)}
                className={`px-4 py-2 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow-sm ${
                  isMultiBranchEnabled || branches.length === 0
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20'
                    : 'bg-slate-200 text-slate-500 hover:bg-slate-300'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'en' ? 'Add Branch / Center' : 'नयाँ शाखा थप्नुहोस्'}</span>
              </button>
            </div>
          </div>

          {/* Branches List Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-sm text-slate-800">
                  {lang === 'en' ? 'Collection Branches & Centers' : 'संकलन शाखा तथा केन्द्रहरू'}
                </h3>
                <p className="text-xs text-slate-500">
                  {lang === 'en'
                    ? `Showing ${branches.length} registered branch location${branches.length === 1 ? '' : 's'}`
                    : `कुल ${branches.length} दर्ता भएका संकलन केन्द्रहरू`}
                </p>
              </div>
              {loadingBranches && (
                <span className="text-xs text-slate-400 font-semibold animate-pulse">
                  {lang === 'en' ? 'Loading branches...' : 'शाखाहरू लोड हुँदैछ...'}
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 uppercase font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">{lang === 'en' ? 'Code' : 'कोड'}</th>
                    <th className="py-3 px-4">{lang === 'en' ? 'Branch / Center Name' : 'शाखाको नाम'}</th>
                    <th className="py-3 px-4">{lang === 'en' ? 'In-Charge' : 'शाखा प्रमुख'}</th>
                    <th className="py-3 px-4">{lang === 'en' ? 'Contact' : 'सम्पर्क'}</th>
                    <th className="py-3 px-4">{lang === 'en' ? 'Location / Address' : 'ठेगाना'}</th>
                    <th className="py-3 px-4 text-center">{lang === 'en' ? 'Type' : 'प्रकार'}</th>
                    <th className="py-3 px-4 text-center">{lang === 'en' ? 'Status' : 'स्थिति'}</th>
                    <th className="py-3 px-4 text-center">{t('action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {branches.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="py-8 text-center text-slate-400">
                        {lang === 'en' ? 'No collection branches found.' : 'कुनै संकलन शाखा फेला परेन।'}
                      </td>
                    </tr>
                  ) : (
                    branches.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 font-mono font-bold text-emerald-700">
                          {b.code || 'BR-01'}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{b.name}</div>
                          {b.nameInNepali && b.nameInNepali !== b.name && (
                            <div className="text-[11px] text-slate-500">{b.nameInNepali}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {b.inCharge ? (
                            <span className="flex items-center gap-1 font-medium">
                              <User className="w-3 h-3 text-slate-400" />
                              {b.inCharge}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {b.phone ? (
                            <span className="flex items-center gap-1 font-mono text-[11px]">
                              <Phone className="w-3 h-3 text-slate-400" />
                              {b.phone}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                          {b.address ? (
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate">{b.address}</span>
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {b.isDefault ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
                              <Star className="w-2.5 h-2.5 fill-emerald-700 text-emerald-700" />
                              {lang === 'en' ? 'Primary / Default' : 'मुख्य शाखा'}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                              {lang === 'en' ? 'Sub-Branch' : 'उप-शाखा'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            b.isActive !== false ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                          }`}>
                            {b.isActive !== false
                              ? (lang === 'en' ? 'Active' : 'सक्रिय')
                              : (lang === 'en' ? 'Inactive' : 'निष्क्रिय')}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => handleOpenBranchModal(b)}
                              className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-emerald-700 transition"
                              title={lang === 'en' ? 'Edit Branch' : 'शाखा सम्पादन'}
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteBranch(b.id, b.name)}
                              disabled={b.isDefault || branches.length <= 1}
                              className={`p-1 rounded-lg transition ${
                                b.isDefault || branches.length <= 1
                                  ? 'text-slate-300 cursor-not-allowed'
                                  : 'hover:bg-rose-50 text-slate-400 hover:text-rose-600'
                              }`}
                              title={
                                b.isDefault || branches.length <= 1
                                  ? (lang === 'en' ? 'Cannot delete default branch' : 'मुख्य शाखा मेटाउन मिल्दैन')
                                  : (lang === 'en' ? 'Delete Branch' : 'शाखा मेटाउनुहोस्')
                              }
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* User Create Modal */}
      {userModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden max-h-[92vh] flex flex-col">
            <div className="bg-gradient-to-r from-emerald-600 to-teal-700 p-4 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-bold text-base">{lang === 'en' ? 'Create User Account' : 'नयाँ प्रयोगकर्ता खाता सिर्जना'}</h3>
                <p className="text-[11px] text-emerald-100">
                  {lang === 'en' ? 'Add dairy staff and assign clear module access' : 'डेरी कर्मचारी थप्नुहोस् र स्पष्ट भूमिका तोक्नुहोस्'}
                </p>
              </div>
              <button onClick={() => setUserModalOpen(false)} className="p-1 rounded-lg hover:bg-white/20 transition">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddUser} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
              {userError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{userError}</span>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{lang === 'en' ? 'Full Name *' : 'पूरा नाम *'}</label>
                  <input
                    type="text"
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    placeholder="e.g. Hari Sharma"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{lang === 'en' ? 'Username *' : 'प्रयोगकर्ता नाम *'}</label>
                  <input
                    type="text"
                    value={userUsername}
                    onChange={(e) => setUserUsername(e.target.value.replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase())}
                    placeholder="e.g. counter1"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none font-mono focus:border-emerald-500"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{lang === 'en' ? 'Email (Optional)' : 'इमेल (ऐच्छिक)'}</label>
                  <input
                    type="email"
                    value={userEmail}
                    onChange={(e) => setUserEmail(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{lang === 'en' ? 'Initial Password *' : 'प्रारम्भिक पासवर्ड *'}</label>
                  <input
                    type="text"
                    value={userPassword}
                    onChange={(e) => setUserPassword(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none font-mono focus:border-emerald-500"
                    required
                  />
                </div>
              </div>

              <RoleSelectorCards
                value={userRole === 'Admin' ? 'Admin' : 'User'}
                onChange={setUserRole}
                lang={lang}
                currentUser={currentUser}
              />

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition shadow-md shadow-emerald-600/20"
                >
                  {t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign / Change Role Modal */}
      {assignRoleModalOpen && assignRoleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden">
            <div className="bg-gradient-to-r from-indigo-600 to-blue-700 p-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserCog className="w-5 h-5 text-indigo-100" />
                <div>
                  <h3 className="font-bold text-base">
                    {lang === 'en' ? 'Assign / Update Staff Role' : 'कर्मचारी भूमिका तोक्नुहोस् / परिवर्तन'}
                  </h3>
                  <p className="text-[11px] text-indigo-100">
                    {assignRoleTarget.name} (@{assignRoleTarget.username})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAssignRoleModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/20 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAssignedRole} className="p-5 sm:p-6 space-y-4">
              {assignRoleError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{assignRoleError}</span>
                </div>
              )}

              <RoleSelectorCards
                value={assignRoleValue}
                onChange={setAssignRoleValue}
                lang={lang}
                currentUser={currentUser}
              />

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setAssignRoleModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={assignRoleLoading}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs transition shadow-md shadow-indigo-600/20 disabled:opacity-50"
                >
                  {assignRoleLoading
                    ? (lang === 'en' ? 'Saving...' : 'बचत गर्दै...')
                    : (lang === 'en' ? 'Save Assigned Role' : 'भूमिका सुरक्षित गर्नुहोस्')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Branch Create / Edit Modal */}
      {branchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden">
            <div className="bg-gradient-to-r from-emerald-600 to-teal-700 p-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building className="w-5 h-5 text-emerald-200" />
                <h3 className="font-bold text-base">
                  {editingBranch
                    ? (lang === 'en' ? 'Edit Branch / Center' : 'शाखा सम्पादन गर्नुहोस्')
                    : (lang === 'en' ? 'Add New Branch / Center' : 'नयाँ संकलन शाखा थप्नुहोस्')}
                </h3>
              </div>
              <button
                onClick={() => setBranchModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/20 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveBranch} className="p-6 space-y-4">
              {branchError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{branchError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'en' ? 'Branch Name (English) *' : 'शाखाको नाम (अंग्रेजी) *'}
                  </label>
                  <input
                    type="text"
                    value={branchForm.name}
                    onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })}
                    placeholder="e.g. North Collection Center"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 font-semibold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'en' ? 'Branch Name (Nepali)' : 'शाखाको नाम (नेपाली)'}
                  </label>
                  <input
                    type="text"
                    value={branchForm.nameInNepali}
                    onChange={(e) => setBranchForm({ ...branchForm, nameInNepali: e.target.value })}
                    placeholder="उदा: उत्तर संकलन केन्द्र"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'en' ? 'Branch Code *' : 'शाखा कोड *'}
                  </label>
                  <input
                    type="text"
                    value={branchForm.code}
                    onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value.toUpperCase() })}
                    placeholder="e.g. BR-02"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none font-mono uppercase font-bold text-emerald-800"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'en' ? 'Contact Phone (Max 10 digits)' : 'सम्पर्क फोन (अधिकतम १० अंक)'}
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={MAX_PHONE_DIGITS}
                    value={branchForm.phone}
                    onChange={(e) => setBranchForm({ ...branchForm, phone: sanitizePhoneInput(e.target.value) })}
                    placeholder="e.g. 9841000000"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'en' ? 'In-Charge / Supervisor' : 'शाखा प्रमुख / इन्चार्ज'}
                  </label>
                  <input
                    type="text"
                    value={branchForm.inCharge}
                    onChange={(e) => setBranchForm({ ...branchForm, inCharge: e.target.value })}
                    placeholder="e.g. Ramesh Kumar"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'en' ? 'Address / Location' : 'ठेगाना / स्थान'}
                  </label>
                  <input
                    type="text"
                    value={branchForm.address}
                    onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })}
                    placeholder="e.g. Ward 4, Gaushala"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none"
                  />
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl space-y-2 border border-slate-100">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={branchForm.isDefault}
                    onChange={(e) => setBranchForm({ ...branchForm, isDefault: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-800">
                      {lang === 'en' ? 'Set as Primary / Default Branch' : 'यसलाई मुख्य / पूर्वनिर्धारित शाखा बनाउनुहोस्'}
                    </span>
                    <p className="text-[10px] text-slate-500">
                      {lang === 'en' ? 'New collections will default to this branch.' : 'नयाँ संकलन सुरु गर्दा यो शाखा स्वतः चयन हुनेछ।'}
                    </p>
                  </div>
                </label>

                <label className="flex items-center gap-2 cursor-pointer pt-1 border-t border-slate-200">
                  <input
                    type="checkbox"
                    checked={branchForm.isActive}
                    onChange={(e) => setBranchForm({ ...branchForm, isActive: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span className="text-xs font-bold text-slate-800">
                    {lang === 'en' ? 'Active Branch' : 'सक्रिय शाखा'}
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setBranchModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition shadow-md shadow-emerald-600/20"
                >
                  {loading ? (lang === 'en' ? 'Saving...' : 'बचत गर्दै...') : t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Subscription Renewal Modal */}
      {renewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="bg-gradient-to-r from-emerald-600 to-teal-700 p-4 text-white flex items-center justify-between">
              <h3 className="font-bold text-base">{lang === 'en' ? 'Renew Subscription' : 'सफ्टवेयर सदस्यता नवीकरण'}</h3>
              <button onClick={() => setRenewModalOpen(false)} className="p-1 rounded-lg hover:bg-white/20 transition">
                &times;
              </button>
            </div>
            <form onSubmit={handleRenewSubscription} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{lang === 'en' ? 'Renewal Period' : 'थप नवीकरण अवधि'}</label>
                <select
                  value={renewMonths}
                  onChange={(e) => {
                    setRenewMonths(e.target.value);
                    setRenewAmount(Number(e.target.value) === 12 ? 35000 : 20000);
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none"
                >
                  <option value="12">{lang === 'en' ? '1 Year - Rs. 35,000' : '१ वर्ष - रु. ३५,०००'}</option>
                  <option value="6">{lang === 'en' ? '6 Months - Rs. 20,000' : '६ महिना - रु. २०,०००'}</option>
                  <option value="24">{lang === 'en' ? '2 Years - Rs. 65,000' : '२ वर्ष - रु. ६५,०००'}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{t('paidAmount')}</label>
                <input
                  type="number"
                  value={renewAmount}
                  onChange={(e) => setRenewAmount(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none font-bold text-emerald-800"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setRenewModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition shadow-md shadow-emerald-600/20"
                >
                  {loading ? (lang === 'en' ? 'Renewing...' : 'नवीकरण हुँदैछ...') : (lang === 'en' ? 'Confirm Renewal' : 'नवीकरण पुष्टि गर्नुहोस्')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
