/**
 * Input Component
 * Clean black & white input styling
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
        <label className="block text-xs font-medium text-black mb-1">
          {label}
          {required && <span className="text-black ml-0.5">*</span>}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none">
            <Icon className="h-4 w-4 text-gray-500" />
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
          className={`w-full px-2 py-1.5 text-sm border ${
            error ? 'border-black border-2' : 'border-black'
          } bg-white disabled:bg-gray-100 disabled:cursor-not-allowed text-black placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-black ${
            Icon ? 'pl-8' : ''
          }`}
        />
      </div>
      {error && <p className="text-xs text-black mt-1 font-medium">{error}</p>}
    </div>
  );
};

export default Input;
