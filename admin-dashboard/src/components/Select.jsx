/**
 * Select Component
 * Clean black & white select styling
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
        <label className="block text-xs font-medium text-black mb-1">
          {label}
          {required && <span className="text-black ml-0.5">*</span>}
        </label>
      )}
      <select
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        disabled={disabled}
        className={`w-full px-2 py-1.5 text-sm border ${
          error ? 'border-black border-2' : 'border-black'
        } bg-white disabled:bg-gray-100 disabled:cursor-not-allowed text-black focus:outline-none focus:ring-1 focus:ring-black`}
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
      {error && <p className="text-xs text-black mt-1 font-medium">{error}</p>}
    </div>
  );
};

export default Select;
