/**
 * Select Component
 * Modern minimal select styling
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
        <label className="block text-xs font-medium text-gray-600 mb-1">
          {label}
          {required && <span className="text-red-500 ml-0.5">*</span>}
        </label>
      )}
      <select
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        disabled={disabled}
        className={`w-full px-3 py-1.5 text-sm rounded border ${
          error ? 'border-red-400 focus:ring-red-500 focus:border-red-500' : 'border-gray-300 focus:ring-gray-900 focus:border-gray-900'
        } bg-white disabled:bg-gray-50 disabled:cursor-not-allowed text-gray-900 focus:outline-none focus:ring-1`}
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
      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
    </div>
  );
};

export default Select;
