/**
 * MultiplyCalculator — Global floating row-wise multiply calculator
 * Shortcut: Ctrl + Shift + M
 *
 * Keyboard usage:
 *   Enter           → add a new row (or move to next row's first input)
 *   Backspace       → on empty first input: delete that row
 *   ArrowUp/Down    → move between rows (same column)
 *   Tab             → move A→B within a row; B→next row's A
 *   Esc             → close
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';

const makeRow = () => ({ id: crypto.randomUUID(), a: '', b: '' });

export default function MultiplyCalculator() {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState([makeRow()]);
  // refs[rowIndex][col]  col: 0=A, 1=B
  const inputRefs = useRef([]);

  /* ── Global shortcut ── */
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'M') {
        e.preventDefault();
        setOpen(prev => !prev);
      }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* ── Focus first input when opened ── */
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRefs.current[0]?.[0]?.focus(), 50);
    }
  }, [open]);

  /* ── Ensure refs array length matches rows ── */
  inputRefs.current = rows.map((_, i) => inputRefs.current[i] || [null, null]);

  /* ── Helpers ── */
  const addRow = useCallback((afterIndex) => {
    const newRow = makeRow();
    setRows(prev => {
      const next = [...prev];
      next.splice(afterIndex + 1, 0, newRow);
      return next;
    });
    // focus new row's first input after render
    setTimeout(() => {
      inputRefs.current[afterIndex + 1]?.[0]?.focus();
    }, 30);
  }, []);

  const removeRow = useCallback((index) => {
    setRows(prev => {
      if (prev.length <= 1) return prev; // keep at least 1
      const next = [...prev];
      next.splice(index, 1);
      return next;
    });
    // focus previous row's second input
    const focusRow = Math.max(0, index - 1);
    setTimeout(() => {
      inputRefs.current[focusRow]?.[1]?.focus();
    }, 30);
  }, []);

  const updateRow = (index, field, val) => {
    if (val === '' || /^[\d.]+$/.test(val)) {
      setRows(prev => {
        const next = [...prev];
        next[index] = { ...next[index], [field]: val };
        return next;
      });
    }
  };

  /* ── Keyboard navigation per input ── */
  const handleKeyDown = (e, rowIndex, col) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (col === 0) {
        // A → move to B in same row
        inputRefs.current[rowIndex]?.[1]?.focus();
      } else {
        // B → add new row or move to next row
        if (rowIndex === rows.length - 1) {
          addRow(rowIndex);
        } else {
          inputRefs.current[rowIndex + 1]?.[0]?.focus();
        }
      }
    }

    if (e.key === 'Backspace' && col === 0 && rows[rowIndex].a === '' && rows.length > 1) {
      e.preventDefault();
      removeRow(rowIndex);
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (rowIndex < rows.length - 1) {
        inputRefs.current[rowIndex + 1]?.[col]?.focus();
      } else {
        // on last row, ArrowDown adds a new row
        addRow(rowIndex);
      }
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (rowIndex > 0) inputRefs.current[rowIndex - 1]?.[col]?.focus();
    }
  };

  /* ── Calculations ── */
  const results = rows.map(r => {
    const a = parseFloat(r.a) || 0;
    const b = parseFloat(r.b) || 0;
    return a * b;
  });
  const grandTotal = results.reduce((s, v) => s + v, 0);

  const reset = () => {
    setRows([makeRow()]);
    setTimeout(() => inputRefs.current[0]?.[0]?.focus(), 30);
  };

  if (!open) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[9998] bg-black/30 backdrop-blur-[2px]"
        onClick={() => setOpen(false)}
      />

      {/* Panel */}
      <div className="fixed top-1/2 left-1/2 z-[9999] -translate-x-1/2 -translate-y-1/2 w-[420px] bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden flex flex-col max-h-[90vh]">

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-violet-600 text-white flex-shrink-0">
          <div>
            <p className="text-sm font-bold tracking-wide">Multiply Calculator</p>
            <p className="text-[10px] opacity-70 mt-0.5">
              Ctrl+Shift+M &nbsp;·&nbsp; Enter = new row &nbsp;·&nbsp; Esc = close
            </p>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="text-white/70 hover:text-white text-xl font-bold leading-none"
          >
            ×
          </button>
        </div>

        {/* Column headers */}
        <div className="flex items-center gap-2 px-4 pt-3 pb-1 flex-shrink-0">
          <div className="w-6" />
          <div className="flex-1 text-[10px] font-bold text-gray-400 uppercase tracking-widest text-center">Qty / A</div>
          <div className="w-5 text-center text-gray-300 text-xs">×</div>
          <div className="flex-1 text-[10px] font-bold text-gray-400 uppercase tracking-widest text-center">Rate / B</div>
          <div className="w-5 text-center text-gray-300 text-xs">=</div>
          <div className="w-24 text-[10px] font-bold text-gray-400 uppercase tracking-widest text-right">Result</div>
          <div className="w-5" />
        </div>

        <div className="border-t border-dashed border-gray-100 mx-4" />

        {/* Rows — scrollable */}
        <div className="overflow-y-auto flex-1 px-4 py-2 space-y-1.5">
          {rows.map((row, i) => {
            const result = results[i];
            if (!inputRefs.current[i]) inputRefs.current[i] = [null, null];
            return (
              <div key={row.id} className="flex items-center gap-2 group">
                {/* Row number */}
                <div className="w-6 text-[10px] text-gray-300 text-right select-none">{i + 1}</div>

                {/* Input A */}
                <input
                  ref={el => { inputRefs.current[i] = inputRefs.current[i] || [null, null]; inputRefs.current[i][0] = el; }}
                  type="text"
                  inputMode="decimal"
                  value={row.a}
                  onChange={e => updateRow(i, 'a', e.target.value)}
                  onKeyDown={e => handleKeyDown(e, i, 0)}
                  placeholder="0"
                  className="flex-1 h-8 px-2 text-sm text-center border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 bg-white"
                />

                {/* × */}
                <span className="text-gray-400 text-sm font-bold">×</span>

                {/* Input B */}
                <input
                  ref={el => { inputRefs.current[i] = inputRefs.current[i] || [null, null]; inputRefs.current[i][1] = el; }}
                  type="text"
                  inputMode="decimal"
                  value={row.b}
                  onChange={e => updateRow(i, 'b', e.target.value)}
                  onKeyDown={e => handleKeyDown(e, i, 1)}
                  placeholder="0"
                  className="flex-1 h-8 px-2 text-sm text-center border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 bg-white"
                />

                {/* = */}
                <span className="text-gray-400 text-sm">=</span>

                {/* Result */}
                <div className="w-24 text-right">
                  <span className={`text-sm font-semibold ${result > 0 ? 'text-violet-700' : 'text-gray-300'}`}>
                    {result > 0 ? result.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '—'}
                  </span>
                </div>

                {/* Delete row button */}
                <button
                  onClick={() => removeRow(i)}
                  disabled={rows.length === 1}
                  tabIndex={-1}
                  className="w-5 text-gray-300 hover:text-red-400 disabled:opacity-0 disabled:pointer-events-none text-sm font-bold leading-none transition-colors"
                >
                  ×
                </button>
              </div>
            );
          })}

          {/* Add row button */}
          <button
            tabIndex={-1}
            onClick={() => addRow(rows.length - 1)}
            className="w-full mt-1 py-1.5 text-xs text-violet-500 hover:text-violet-700 hover:bg-violet-50 rounded-lg transition-colors border border-dashed border-violet-200 font-semibold"
          >
            + Add Row &nbsp;<span className="text-[10px] text-gray-400 font-normal">↵ Enter on last row</span>
          </button>
        </div>

        {/* Total footer */}
        <div className="px-4 pb-4 flex-shrink-0">
          <div className="border-t border-dashed border-gray-200 pt-3">
            <div className="flex items-center justify-between bg-violet-50 border border-violet-200 rounded-xl px-4 py-2.5">
              <div>
                <p className="text-[10px] text-violet-500 font-bold uppercase tracking-widest">Grand Total</p>
                <p className="text-[10px] text-gray-400">{rows.length} row{rows.length !== 1 ? 's' : ''}</p>
              </div>
              <span className="text-2xl font-extrabold text-violet-700">
                {grandTotal > 0
                  ? grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })
                  : '—'}
              </span>
            </div>

            <button
              onClick={reset}
              tabIndex={-1}
              className="mt-2 w-full py-1.5 text-xs text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors border border-gray-200"
            >
              Clear All
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
