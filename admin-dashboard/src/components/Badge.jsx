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
  const baseClasses = 'inline-flex items-center font-medium border';
  
  const sizeClasses = {
    sm: 'px-1.5 py-0.5 text-xs',
    md: 'px-2 py-0.5 text-xs',
    lg: 'px-2.5 py-1 text-sm',
  };
  
  const variantClasses = {
    default: 'bg-gray-100 text-black border-black',
    primary: 'bg-white text-black border-black',
    success: 'bg-white text-black border-black',
    warning: 'bg-gray-100 text-black border-black',
    danger: 'bg-gray-100 text-black border-black',
    info: 'bg-white text-black border-black',
    // Status-specific variants - all using black/white theme
    booked: 'bg-white text-black border-black',
    cancelled: 'bg-gray-100 text-black border-black',
    delayed: 'bg-gray-100 text-black border-black',
    ready: 'bg-white text-black border-black',
    inCart: 'bg-gray-100 text-black border-black',
    closed: 'bg-gray-100 text-gray-600 border-gray-600',
    dropped: 'bg-gray-100 text-gray-600 border-gray-600',
    test: 'bg-gray-100 text-black border-black',
    request: 'bg-gray-100 text-black border-black',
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
