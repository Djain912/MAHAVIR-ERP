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
    <div className={`${noMargin ? '' : 'mb-4'} ${className}`}>
      {label && (
        <label className="block text-xs font-medium text-slate-600 mb-1">
          {label}
          {required && <span className="text-rose-500 ml-1">*</span>}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Icon className="h-4 w-4 text-slate-400" />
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
          className={`w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-500 focus:border-slate-500 transition-all ${
            error ? 'border-rose-500' : 'border-slate-200'
          } disabled:bg-slate-50 disabled:cursor-not-allowed text-slate-800 placeholder-slate-400 ${
            Icon ? 'pl-9' : ''
          }`}
        />
      </div>
      {error && <p className="text-sm text-rose-500 mt-1.5 font-medium">{error}</p>}
    </div>
  );
};

export default Input;
