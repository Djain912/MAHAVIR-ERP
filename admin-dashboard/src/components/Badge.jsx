/**
 * Badge Component
 * Clean black & white badge styling
 */

import React from 'react';

const Badge = ({ 
  children, 
  variant = 'default', 
  size = 'md',
  className = '' 
}) => {
  const baseClasses = 'inline-flex items-center font-medium border rounded-full';
  
  const sizeClasses = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2.5 py-0.5 text-xs',
    lg: 'px-3 py-1 text-sm',
  };
  
  const variantClasses = {
    default: 'bg-gray-50 text-gray-700 border-gray-200',
    primary: 'bg-gray-900 text-white border-gray-900',
    success: 'bg-green-50 text-green-700 border-green-200',
    warning: 'bg-amber-50 text-amber-700 border-amber-200',
    danger: 'bg-red-50 text-red-700 border-red-200',
    info: 'bg-blue-50 text-blue-700 border-blue-200',
    // Status-specific variants
    booked: 'bg-blue-50 text-blue-700 border-blue-200',
    cancelled: 'bg-red-50 text-red-700 border-red-200',
    delayed: 'bg-amber-50 text-amber-700 border-amber-200',
    ready: 'bg-green-50 text-green-700 border-green-200',
    inCart: 'bg-gray-100 text-gray-700 border-gray-200',
    closed: 'bg-gray-100 text-gray-600 border-gray-300',
    dropped: 'bg-red-50 text-red-600 border-red-200',
    test: 'bg-gray-100 text-gray-700 border-gray-200',
    request: 'bg-blue-50 text-blue-700 border-blue-200',
    returned: 'bg-amber-50 text-amber-700 border-amber-200',
    inTransport: 'bg-blue-50 text-blue-700 border-blue-200',
    inChecking: 'bg-gray-100 text-gray-700 border-gray-200',
  };

  return (
    <span className={`${baseClasses} ${sizeClasses[size]} ${variantClasses[variant]} ${className}`}>
      {children}
    </span>
  );
};

export default Badge;
