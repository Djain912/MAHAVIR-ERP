/**
 * Input Component
 * Reusable input with consistent theme styling
 */

import React from 'react';

const Input = ({
  label,
  type = 'text',
  name,
  value,
  onChange,
  placeholder,
  required = false,
  disabled = false,
  error,
  className = '',
  icon: Icon,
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
      <div className="relative">
        {Icon && (
          <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none">
            <Icon className="h-4 w-4 text-gray-600" />
          </div>
        )}
        <input
          type={type}
          name={name}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          className={`w-full px-2 py-1.5 text-sm border-2 ${
            error ? 'border-red-600' : 'border-gray-600'
          } disabled:bg-gray-200 disabled:cursor-not-allowed text-gray-900 placeholder-gray-500 ${
            Icon ? 'pl-8' : ''
          }`}
        />
      </div>
      {error && <p className="text-sm text-red-600 mt-1 font-bold">{error}</p>}
    </div>
  );
};

export default Input;
