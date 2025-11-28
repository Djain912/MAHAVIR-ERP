/**
 * Select Component
 * Reusable select with consistent theme styling
 */

import React from 'react';

const Select = ({
  label,
  name,
  value,
  onChange,
  options,
  required = false,
  disabled = false,
  error,
  placeholder = 'Select an option',
  className = '',
  children,
  noMargin = false,
}) => {
  return (
    <div className={`${noMargin ? '' : 'mb-4'} ${className}`}>
      {label && (
        <label className="block text-xs font-medium text-slate-600 mb-1">
          {label}
          {required && <span className="text-rose-500 ml-1">*</span>}
        </label>
      )}
      <select
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        disabled={disabled}
        className={`w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-500 focus:border-slate-500 transition-all ${
          error ? 'border-rose-500' : 'border-slate-200'
        } disabled:bg-slate-50 disabled:cursor-not-allowed text-slate-800 bg-white`}
      >
        {!children && <option value="">{placeholder}</option>}
        {options && Array.isArray(options) ? (
          options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))
        ) : (
          children
        )}
      </select>
      {error && <p className="text-sm text-rose-500 mt-1.5 font-medium">{error}</p>}
    </div>
  );
};

export default Select;
