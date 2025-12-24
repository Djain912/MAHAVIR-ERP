/**
 * Loading Component
 * Loading spinner with consistent theme styling
 */

import React from 'react';

const Loading = ({ message = 'Loading...', size = 'md', fullScreen = false }) => {
  const sizeClasses = {
    sm: 'h-5 w-5 border-2',
    md: 'h-10 w-10 border-3',
    lg: 'h-14 w-14 border-4',
  };

  const Spinner = () => (
    <div className="flex flex-col items-center justify-center">
      <div className={`animate-spin rounded-full ${sizeClasses[size]} border-gray-200 border-t-black mb-3`}></div>
      {message && <p className="text-gray-600 font-bold text-[11px]">{message}</p>}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="fixed inset-0 bg-gray-100 flex items-center justify-center z-50">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-8">
      <Spinner />
    </div>
  );
};

export default Loading;
