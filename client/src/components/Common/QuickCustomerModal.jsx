import React, { useState, useMemo } from 'react';
import { UserPlus, X } from 'lucide-react';
import { sanitizePhoneInput, MAX_PHONE_DIGITS } from '../../utils/numberInput';
import NepalAddressFields, {
  EMPTY_NEPAL_LOCATION,
  getNextCustomerCode
} from './NepalAddressFields';

/**
 * Reusable quick registration modal for adding a customer/farmer inline
 * from operational workflows (Future Orders, POS, etc.).
 */
export default function QuickCustomerModal({
  isOpen,
  onClose,
  customers = [],
  lang = 'en',
  defaultCustomerType = 2,
  onCreated
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState(EMPTY_NEPAL_LOCATION);
  const [address, setAddress] = useState('');
  const [customerType, setCustomerType] = useState(defaultCustomerType);
  const [saving, setSaving] = useState(false);

  const nextCode = useMemo(() => getNextCustomerCode(customers), [customers]);

  if (!isOpen) return null;

  const resetForm = () => {
    setName('');
    setPhone('');
    setLocation(EMPTY_NEPAL_LOCATION);
    setAddress('');
    setCustomerType(defaultCustomerType);
  };

  const handleClose = () => {
    if (saving) return;
    resetForm();
    if (onClose) onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSaving(true);
    try {
      const res = await fetch('/api/Customer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: nextCode,
          nameInEnglish: name.trim(),
          nameInNepali: name.trim(),
          phone: phone.trim(),
          ...location,
          address: address.trim(),
          customerType: Number(customerType)
        })
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        alert(
          data?.error ||
            (lang === 'en' ? 'Failed to register customer.' : 'ग्राहक दर्ता गर्न सकिएन ।')
        );
        return;
      }

      resetForm();
      if (onCreated && data) onCreated(data);
      if (onClose) onClose();
    } catch (err) {
      console.error('Quick customer registration failed:', err);
      alert(lang === 'en' ? 'Failed to register customer.' : 'ग्राहक दर्ता गर्न सकिएन ।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4 z-[60]"
      onClick={handleClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-blue-600" />
            <h3 className="font-extrabold text-base text-slate-800 dark:text-slate-100">
              {lang === 'en' ? 'Register New Customer' : 'नयाँ ग्राहक दर्ता'}
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-mono text-xs font-extrabold border border-blue-200 dark:border-blue-800">
              #{nextCode}
            </span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-xs">
            <span className="font-bold text-blue-800 dark:text-blue-300">
              {lang === 'en' ? 'Generated Customer Code' : 'स्वतः ग्राहक कोड'}
            </span>
            <span className="font-mono font-black text-blue-700 dark:text-blue-200">
              #{nextCode}
            </span>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              {lang === 'en' ? 'Customer / Buyer Name *' : 'ग्राहकको नाम *'}
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Kathmandu Hotel"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              {lang === 'en' ? 'Phone Number (Max 10 digits)' : 'सम्पर्क फोन (अधिकतम १० अंक)'}
            </label>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={MAX_PHONE_DIGITS}
              placeholder="98XXXXXXXX"
              value={phone}
              onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
              className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-mono"
            />
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
            <NepalAddressFields
              value={location}
              onChange={(nextLoc, composedAddress) => {
                setLocation(nextLoc);
                if (composedAddress) setAddress(composedAddress);
              }}
              lang={lang}
              compact
            />
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {lang === 'en' ? 'Address (Full Composed Address)' : 'ठेगाना (पूरा ठेगाना)'}
              </label>
              <input
                type="text"
                placeholder="e.g. Gaushala-11, Mahottari"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 dark:text-white rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              {lang === 'en' ? 'Account Type' : 'खाता प्रकार'}
            </label>
            <select
              value={customerType}
              onChange={(e) => setCustomerType(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-semibold"
            >
              <option value={2}>{lang === 'en' ? 'Customer / Buyer' : 'ग्राहक (Buyer)'}</option>
              <option value={1}>{lang === 'en' ? 'Farmer / Supplier' : 'कृषक (Farmer)'}</option>
              <option value={3}>{lang === 'en' ? 'Both (Farmer & Customer)' : 'दुवै (Both)'}</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {lang === 'en' ? 'Cancel' : 'रद्द'}
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs shadow-md shadow-blue-600/20 cursor-pointer"
            >
              {saving
                ? (lang === 'en' ? 'Saving...' : 'सुरक्षित गर्दै...')
                : (lang === 'en' ? 'Register Customer' : 'ग्राहक दर्ता गर्नुहोस्')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
