/**
 * Card Component
 * Clean black & white card styling
 */

import React from 'react';

const Card = ({ title, children, className = '', actions, icon: Icon, noPadding = false }) => {
  return (
    <div className={`bg-white border border-black ${className}`}>
      {title && (
        <div className="px-3 py-2 border-b border-black flex items-center justify-between bg-gray-50">
          <div className="flex items-center gap-2">
            {Icon && <Icon className="text-black" size={16} />}
            <h2 className="text-sm font-semibold text-black">{title}</h2>
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-3'}>{children}</div>
    </div>
  );
};

export default Card;
