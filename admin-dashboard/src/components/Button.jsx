/**
 * Button Component
 * Reusable button with consistent theme styling
 */

import React from 'react';

const Button = ({
  children,
  onClick,
  type = 'button',
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  className = '',
  icon: Icon,
}) => {
  const baseClasses = 'font-bold disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1 border-2 border-gray-600 uppercase';
  
  const sizeClasses = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-5 py-2.5 text-base',
  };
  
  const variantClasses = {
    primary: 'bg-blue-600 text-white hover:bg-blue-700 border-blue-800',
    secondary: 'bg-gray-200 text-gray-900 hover:bg-gray-300 border-gray-600',
    success: 'bg-green-600 text-white hover:bg-green-700 border-green-800',
    danger: 'bg-red-600 text-white hover:bg-red-700 border-red-800',
    warning: 'bg-yellow-500 text-gray-900 hover:bg-yellow-600 border-yellow-700',
    outline: 'border-2 border-gray-800 bg-white text-gray-900 hover:bg-gray-100',
    ghost: 'text-gray-900 bg-gray-100 hover:bg-gray-200 border-gray-500',
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={`${baseClasses} ${sizeClasses[size]} ${variantClasses[variant]} ${className}`}
    >
      {loading ? (
        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
      ) : Icon ? (
        <Icon className="flex-shrink-0 w-4 h-4" />
      ) : null}
      <span>{children}</span>
    </button>
  );
};

export default Button;
