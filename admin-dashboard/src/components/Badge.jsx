/**
 * Badge Component
 * Spreadsheet-style status badges for consistent styling
 */

import React from 'react';

const Badge = ({ 
  children, 
  variant = 'default', 
  size = 'md',
  className = '' 
}) => {
  const baseClasses = 'inline-flex items-center font-bold uppercase tracking-wider border';
  
  const sizeClasses = {
    sm: 'px-1 py-0.5 text-[9px]',
    md: 'px-1.5 py-0.5 text-[10px]',
    lg: 'px-2 py-0.5 text-[11px]',
  };
  
  const variantClasses = {
    default: 'bg-gray-100 text-black border-black',
    primary: 'bg-white text-black border-black',
    success: 'bg-white text-black border-black',
    warning: 'bg-gray-200 text-black border-black',
    danger: 'bg-rose-100 text-rose-700 border-rose-700',
    info: 'bg-white text-black border-black',
    // Status-specific variants - all using black/white/rose theme
    booked: 'bg-white text-black border-black',
    cancelled: 'bg-rose-100 text-rose-700 border-rose-700',
    delayed: 'bg-gray-200 text-black border-black',
    ready: 'bg-white text-black border-black',
    inCart: 'bg-gray-100 text-black border-black',
    closed: 'bg-gray-100 text-gray-600 border-gray-600',
    dropped: 'bg-gray-100 text-gray-600 border-gray-600',
    test: 'bg-gray-200 text-black border-black',
    request: 'bg-gray-200 text-black border-black',
    returned: 'bg-white text-black border-black',
    inTransport: 'bg-white text-black border-black',
    inChecking: 'bg-white text-black border-black',
  };

  return (
    <span className={`${baseClasses} ${sizeClasses[size]} ${variantClasses[variant]} ${className}`}>
      {children}
    </span>
  );
};

export default Badge;
