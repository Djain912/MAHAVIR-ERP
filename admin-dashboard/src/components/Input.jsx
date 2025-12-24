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
    <div className={`${noMargin ? '' : 'mb-2'} ${className}`}>
      {label && (
        <label className="block text-[10px] font-bold text-black mb-0.5 uppercase">
          {label}
          {required && <span className="text-rose-600 ml-0.5">*</span>}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <div className="absolute inset-y-0 left-0 pl-1.5 flex items-center pointer-events-none">
            <Icon className="h-3 w-3 text-gray-600" />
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
          className={`w-full px-1.5 py-1 text-[11px] border ${
            error ? 'border-rose-600' : 'border-black'
          } disabled:bg-gray-100 disabled:cursor-not-allowed text-black placeholder-gray-400 focus:ring-1 focus:ring-rose-400 ${
            Icon ? 'pl-6' : ''
          }`}
        />
      </div>
      {error && <p className="text-[10px] text-rose-600 mt-0.5 font-bold">{error}</p>}
    </div>
  );
};

export default Input;
