/**
 * Button Component
 * Modern minimal button styling with functional color variants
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
  const baseClasses = 'font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 border rounded transition-colors duration-100';
  
  const sizeClasses = {
    sm: 'px-2.5 py-1 text-xs',
    md: 'px-3 py-1.5 text-sm',
    lg: 'px-4 py-2 text-sm',
  };
  
  const variantClasses = {
    primary: 'bg-gray-900 text-white hover:bg-gray-800 border-gray-900',
    secondary: 'bg-white text-gray-700 hover:bg-gray-50 border-gray-300',
    success: 'bg-green-600 text-white hover:bg-green-700 border-green-600',
    danger: 'bg-red-600 text-white hover:bg-red-700 border-red-600',
    warning: 'bg-amber-500 text-white hover:bg-amber-600 border-amber-500',
    outline: 'bg-white text-gray-700 hover:bg-gray-50 border-gray-300',
    ghost: 'bg-transparent text-gray-600 hover:bg-gray-100 border-transparent',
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
