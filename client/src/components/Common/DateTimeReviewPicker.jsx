import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  Clock,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  RotateCcw
} from 'lucide-react';
import { adToBs, toNepaliDigits } from '../../utils/nepaliDate';

const WEEKDAYS_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WEEKDAYS_NE = ['आइत', 'सोम', 'मङ्गल', 'बुध', 'बिही', 'शुक्र', 'शनि'];
const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function parseDateTimeLocal(val) {
  if (!val || typeof val !== 'string' || !val.includes('T')) {
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
      hour24: now.getHours(),
      minute: now.getMinutes()
    };
  }
  const [datePart, timePart] = val.split('T');
  const [y, m, d] = (datePart || '').split('-').map(Number);
  const [hh, mm] = (timePart || '').split(':').map(Number);
  const now = new Date();
  return {
    year: Number.isFinite(y) && y > 1900 ? y : now.getFullYear(),
    month: Number.isFinite(m) && m >= 1 && m <= 12 ? m - 1 : now.getMonth(),
    day: Number.isFinite(d) && d >= 1 && d <= 31 ? d : now.getDate(),
    hour24: Number.isFinite(hh) && hh >= 0 && hh <= 23 ? hh : now.getHours(),
    minute: Number.isFinite(mm) && mm >= 0 && mm <= 59 ? mm : now.getMinutes()
  };
}

function formatPartsToLocalString({ year, month, day, hour24, minute }) {
  return `${year}-${pad2(month + 1)}-${pad2(day)}T${pad2(hour24)}:${pad2(minute)}`;
}

function formatDisplayString(val, lang = 'en') {
  if (!val) return lang === 'en' ? 'Select Date & Time' : 'मिति र समय छान्नुहोस्';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return val;
  const month = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());
  const year = d.getFullYear();
  let h = d.getHours();
  const min = pad2(d.getMinutes());
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${month}/${day}/${year} ${pad2(h)}:${min} ${ampm}`;
}

/**
 * Reusable Date & Time selector with inline date/time preview
 * and a Save button to apply the chosen value.
 */
export default function DateTimeReviewPicker({
  value,
  onChange,
  disabled = false,
  readOnly = false,
  lang = 'en',
  className = '',
  showShiftHint = false,
  label = ''
}) {
  const [isOpen, setIsOpen] = useState(false);

  const initialParts = useMemo(() => parseDateTimeLocal(value), [value]);
  const [draft, setDraft] = useState(initialParts);
  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.month);

  useEffect(() => {
    if (isOpen) {
      const p = parseDateTimeLocal(value);
      setDraft(p);
      setViewYear(p.year);
      setViewMonth(p.month);
    }
  }, [isOpen, value]);

  const isLockedOrDisabled = disabled || readOnly;

  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells = [];
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const prevM = viewMonth === 0 ? 11 : viewMonth - 1;
      const prevY = viewMonth === 0 ? viewYear - 1 : viewYear;
      cells.push({ year: prevY, month: prevM, day: d, isCurrentMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ year: viewYear, month: viewMonth, day: d, isCurrentMonth: true });
    }
    while (cells.length < 42) {
      const nextDay = cells.length - (firstDayOfWeek + daysInMonth) + 1;
      const nextM = viewMonth === 11 ? 0 : viewMonth + 1;
      const nextY = viewMonth === 11 ? viewYear + 1 : viewYear;
      cells.push({ year: nextY, month: nextM, day: nextDay, isCurrentMonth: false });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const hour12 = draft.hour24 % 12 || 12;
  const ampm = draft.hour24 >= 12 ? 'PM' : 'AM';

  const setHour12AndPeriod = (nextH12, nextAmpm) => {
    let h24 = nextH12 % 12;
    if (nextAmpm === 'PM') h24 += 12;
    setDraft(prev => ({ ...prev, hour24: h24 }));
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(y => y - 1);
    } else {
      setViewMonth(m => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(y => y + 1);
    } else {
      setViewMonth(m => m + 1);
    }
  };

  const handleSetNow = () => {
    const now = new Date();
    const next = {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
      hour24: now.getHours(),
      minute: now.getMinutes()
    };
    setDraft(next);
    setViewYear(next.year);
    setViewMonth(next.month);
  };

  const draftString = formatPartsToLocalString(draft);
  const draftDateObj = useMemo(
    () => new Date(draft.year, draft.month, draft.day, draft.hour24, draft.minute),
    [draft]
  );
  const bsDate = useMemo(() => adToBs(draftDateObj), [draftDateObj]);

  const handleConfirmSave = () => {
    if (onChange) {
      onChange({ target: { value: draftString } });
    }
    setIsOpen(false);
  };

  const todayObj = new Date();
  const hoursList = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const minutesList = Array.from({ length: 60 }, (_, i) => i);

  return (
    <>
      <button
        type="button"
        disabled={isLockedOrDisabled}
        onClick={() => {
          if (!isLockedOrDisabled) setIsOpen(true);
        }}
        className={`flex items-center justify-between gap-2 text-left ${className}`}
        aria-label={label || (lang === 'en' ? 'Select Date & Time' : 'मिति र समय छान्नुहोस्')}
      >
        <span className="truncate font-mono">{formatDisplayString(value, lang)}</span>
        <Calendar className="w-3.5 h-3.5 shrink-0 opacity-70" />
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-4 text-white">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-blue-100" />
                  <div>
                    <h3 className="font-bold text-sm sm:text-base">
                      {lang === 'en' ? 'Select Date & Time' : 'मिति र समय छान्नुहोस्'}
                    </h3>
                    <p className="text-[11px] text-blue-100">
                      {lang === 'en'
                        ? 'Choose date & time, then click Save'
                        : 'मिति र समय छानेर बचत थिच्नुहोस्'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1 rounded-lg hover:bg-white/20 transition cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                {/* Calendar Grid */}
                <div className="sm:col-span-7 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                      {MONTHS_EN[viewMonth]} {viewYear}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handlePrevMonth}
                        className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                        title={lang === 'en' ? 'Previous Month' : 'अघिल्लो महिना'}
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNextMonth}
                        className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                        title={lang === 'en' ? 'Next Month' : 'अर्को महिना'}
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-7 text-center text-[10px] font-bold text-slate-400">
                    {(lang === 'en' ? WEEKDAYS_EN : WEEKDAYS_NE).map((w) => (
                      <div key={w} className="py-1">{w}</div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1 text-center">
                    {calendarCells.map((cell, idx) => {
                      const isSelected =
                        cell.year === draft.year &&
                        cell.month === draft.month &&
                        cell.day === draft.day;
                      const isToday =
                        cell.year === todayObj.getFullYear() &&
                        cell.month === todayObj.getMonth() &&
                        cell.day === todayObj.getDate();

                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setDraft(prev => ({
                              ...prev,
                              year: cell.year,
                              month: cell.month,
                              day: cell.day
                            }));
                            setViewYear(cell.year);
                            setViewMonth(cell.month);
                          }}
                          className={`py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            isSelected
                              ? 'bg-blue-600 text-white font-bold shadow-xs'
                              : isToday
                              ? 'border border-blue-500 text-blue-600 dark:text-blue-400 hover:bg-blue-50'
                              : cell.isCurrentMonth
                              ? 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                              : 'text-slate-300 dark:text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {cell.day}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Time Picker Columns */}
                <div className="sm:col-span-5 border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-slate-800 pt-3 sm:pt-0 sm:pl-4 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                      <Clock className="w-3.5 h-3.5 text-blue-600" />
                      <span>{lang === 'en' ? 'Time (HH : MM)' : 'समय (घण्टा : मिनेट)'}</span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {/* Hour */}
                      <select
                        aria-label="Hour"
                        value={hour12}
                        onChange={(e) => setHour12AndPeriod(Number(e.target.value), ampm)}
                        className="px-2 py-2 text-xs font-mono font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 dark:text-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                      >
                        {hoursList.map(h => (
                          <option key={h} value={h}>{pad2(h)}</option>
                        ))}
                      </select>

                      {/* Minute */}
                      <select
                        aria-label="Minute"
                        value={draft.minute}
                        onChange={(e) => setDraft(prev => ({ ...prev, minute: Number(e.target.value) }))}
                        className="px-2 py-2 text-xs font-mono font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 dark:text-white rounded-xl outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                      >
                        {minutesList.map(m => (
                          <option key={m} value={m}>{pad2(m)}</option>
                        ))}
                      </select>

                      {/* AM / PM */}
                      <div className="flex flex-col gap-1">
                        {['AM', 'PM'].map(period => (
                          <button
                            key={period}
                            type="button"
                            onClick={() => setHour12AndPeriod(hour12, period)}
                            className={`py-1 rounded-lg text-[11px] font-black transition cursor-pointer ${
                              ampm === period
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                            }`}
                          >
                            {period}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Quick Preview + Today/Now */}
                  <div className="mt-4 space-y-2">
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        {lang === 'en' ? 'Current Draft' : 'छानिएको मिति/समय'}
                      </div>
                      <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                        {formatDisplayString(draftString, lang)}
                      </div>
                      {bsDate?.formattedBs && (
                        <div className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold mt-0.5">
                          {bsDate.formattedBs}
                        </div>
                      )}
                      {showShiftHint && (
                        <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold mt-0.5">
                          {draft.hour24 < 12
                            ? (lang === 'en' ? 'Morning Shift' : 'बिहानी शिफ्ट')
                            : (lang === 'en' ? 'Evening Shift' : 'बेलुकी शिफ्ट')}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleSetNow}
                      className="w-full py-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{lang === 'en' ? 'Set to Today / Now' : 'अहिलेको समय राख्नुहोस्'}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
                >
                  {lang === 'en' ? 'Cancel' : 'रद्द गर्नुहोस्'}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSave}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition shadow-md shadow-blue-600/20 flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{lang === 'en' ? 'Save' : 'बचत गर्नुहोस्'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
