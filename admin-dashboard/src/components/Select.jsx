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
    <div className={`${noMargin ? '' : 'mb-2'} ${className}`}>
      {label && (
        <label className="block text-[10px] font-bold text-black mb-0.5 uppercase">
          {label}
          {required && <span className="text-rose-600 ml-0.5">*</span>}
        </label>
      )}
      <select
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        disabled={disabled}
        className={`w-full px-1.5 py-1 text-[11px] border ${
          error ? 'border-rose-600' : 'border-black'
        } disabled:bg-gray-100 disabled:cursor-not-allowed text-black bg-white focus:ring-1 focus:ring-rose-400`}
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
      {error && <p className="text-[10px] text-rose-600 mt-0.5 font-bold">{error}</p>}
    </div>
  );
};

export default Select;
