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
    <div className={`${noMargin ? '' : 'mb-3'} ${className}`}>
      {label && (
        <label className="block text-sm font-bold text-gray-900 mb-1 uppercase">
          {label}
          {required && <span className="text-red-600 ml-1">*</span>}
        </label>
      )}
      <select
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        disabled={disabled}
        className={`w-full px-2 py-1.5 text-sm border-2 ${
          error ? 'border-red-600' : 'border-gray-600'
        } disabled:bg-gray-200 disabled:cursor-not-allowed text-gray-900 bg-white`}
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
