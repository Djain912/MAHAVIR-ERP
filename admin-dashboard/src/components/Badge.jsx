/**
 * Badge Component
 * Modern status badges for consistent styling
 */

import React from 'react';

const Badge = ({ 
  children, 
  variant = 'default', 
  size = 'md',
  className = '' 
}) => {
  const baseClasses = 'inline-flex items-center font-bold rounded-sm uppercase tracking-wider border';
  
  const sizeClasses = {
    sm: 'px-1.5 py-0.5 text-[10px]',
    md: 'px-2 py-0.5 text-xs',
    lg: 'px-2.5 py-1 text-xs',
  };
  
  const variantClasses = {
    default: 'bg-gray-100 text-gray-800 border-gray-200',
    primary: 'bg-primary-50 text-primary-700 border-primary-200',
    success: 'bg-success-50 text-success-700 border-success-200',
    warning: 'bg-warning-50 text-warning-700 border-warning-200',
    danger: 'bg-danger-50 text-danger-700 border-danger-200',
    info: 'bg-blue-50 text-blue-700 border-blue-200',
    // Status-specific variants matching the reference image
    booked: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    cancelled: 'bg-red-50 text-red-700 border-red-200',
    delayed: 'bg-orange-50 text-orange-700 border-orange-200',
    ready: 'bg-green-50 text-green-700 border-green-200',
    inCart: 'bg-gray-50 text-gray-700 border-gray-200',
    closed: 'bg-gray-100 text-gray-600 border-gray-200',
    dropped: 'bg-gray-100 text-gray-600 border-gray-200',
    test: 'bg-purple-50 text-purple-700 border-purple-200',
    request: 'bg-yellow-50 text-yellow-700 border-yellow-200',
    returned: 'bg-blue-50 text-blue-700 border-blue-200',
    inTransport: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    inChecking: 'bg-teal-50 text-teal-700 border-teal-200',
  };

  return (
    <span className={`${baseClasses} ${sizeClasses[size]} ${variantClasses[variant]} ${className}`}>
      {children}
    </span>
  );
};

export default Badge;
