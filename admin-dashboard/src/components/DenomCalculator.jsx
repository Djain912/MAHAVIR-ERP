/**
 * DenomCalculator — Global floating denomination calculator
 * Shortcut: Ctrl + Shift + C
 * Purely client-side, no backend calls.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';

const NOTES = [500, 200, 100, 50, 20, 10];
const COINS = [5, 2, 1];

const emptyDenoms = () => {
  const d = {};
  [...NOTES, ...COINS].forEach(v => (d[v] = ''));
  return d;
};

export default function DenomCalculator() {
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState(emptyDenoms());
  const firstInputRef = useRef(null);

  // Global shortcut: Ctrl + Shift + C
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'C') {
        e.preventDefault();
        setOpen(prev => !prev);
      }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Focus first input when opened
  useEffect(() => {
    if (open) setTimeout(() => firstInputRef.current?.focus(), 50);
  }, [open]);

  const handleChange = (denom, val) => {
    if (val === '' || /^\d+$/.test(val)) {
      setCounts(prev => ({ ...prev, [denom]: val }));
    }
  };

  const getCount = (d) => parseInt(counts[d]) || 0;

  const total = [...NOTES, ...COINS].reduce((sum, d) => sum + getCount(d) * d, 0);

  const reset = () => setCounts(emptyDenoms());

  const rows = (denoms) =>
    denoms.map((d, i) => {
      const count = getCount(d);
      const subtotal = count * d;
      return (
        <div key={d} className="flex items-center gap-2">
          {/* Denomination label */}
          <div className="w-14 text-right">
            <span className="text-xs font-semibold text-gray-500">₹{d}</span>
          </div>

          {/* × symbol */}
          <span className="text-gray-400 text-xs">×</span>

          {/* Count input */}
          <input
            ref={i === 0 && d === 2000 ? firstInputRef : undefined}
            type="text"
            inputMode="numeric"
            value={counts[d]}
            onChange={(e) => handleChange(d, e.target.value)}
            placeholder="0"
            className="w-20 h-8 px-2 text-sm text-center border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white"
          />

          {/* = symbol */}
          <span className="text-gray-400 text-xs">=</span>

          {/* Subtotal */}
          <div className="w-20 text-right">
            <span className={`text-sm font-semibold ${subtotal > 0 ? 'text-indigo-700' : 'text-gray-300'}`}>
              ₹{subtotal.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      );
    });

  if (!open) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[9998] bg-black/30 backdrop-blur-[2px]"
        onClick={() => setOpen(false)}
      />

      {/* Calculator panel */}
      <div className="fixed top-1/2 left-1/2 z-[9999] -translate-x-1/2 -translate-y-1/2 w-72 bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-indigo-600 text-white">
          <div>
            <p className="text-sm font-bold tracking-wide">Denomination Calculator</p>
            <p className="text-[10px] opacity-70 mt-0.5">Ctrl + Shift + C &nbsp;·&nbsp; Esc to close</p>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="text-white/70 hover:text-white text-lg font-bold leading-none"
          >
            ×
          </button>
        </div>

        {/* Body */}
        <div className="px-4 py-3 space-y-2">
          {/* Notes */}
          <p className="text-[10px] uppercase font-bold text-gray-400 tracking-widest mb-1">Notes</p>
          {rows(NOTES)}

          {/* Divider */}
          <div className="border-t border-dashed border-gray-200 my-2" />

          {/* Coins */}
          <p className="text-[10px] uppercase font-bold text-gray-400 tracking-widest mb-1">Coins</p>
          {rows(COINS)}
        </div>

        {/* Total footer */}
        <div className="px-4 pb-3">
          <div className="flex items-center justify-between bg-indigo-50 border border-indigo-200 rounded-xl px-3 py-2 mt-1">
            <span className="text-sm font-bold text-indigo-700">TOTAL</span>
            <span className="text-xl font-extrabold text-indigo-700">
              ₹{total.toLocaleString('en-IN')}
            </span>
          </div>

          <button
            onClick={reset}
            className="mt-2 w-full py-1.5 text-xs text-gray-500 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors border border-gray-200"
          >
            Clear All
          </button>
        </div>
      </div>
    </>
  );
}
