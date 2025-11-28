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
}) => {
  return (
    <div className={`mb-4 ${className}`}>
      {label && (
        <label className="block text-sm font-semibold text-slate-700 mb-2">
          {label}
          {required && <span className="text-rose-500 ml-1">*</span>}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Icon className="h-5 w-5 text-slate-400" />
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
          className={`w-full px-4 py-2.5 border-2 rounded-xl focus:ring-2 focus:ring-slate-500 focus:border-slate-500 transition-all ${
            error ? 'border-rose-500' : 'border-slate-200'
          } disabled:bg-slate-50 disabled:cursor-not-allowed text-slate-800 placeholder-slate-400 font-medium ${
            Icon ? 'pl-10' : ''
          }`}
        />
      </div>
      {error && <p className="text-sm text-rose-500 mt-1.5 font-medium">{error}</p>}
    </div>
  );
};

export default Input;
