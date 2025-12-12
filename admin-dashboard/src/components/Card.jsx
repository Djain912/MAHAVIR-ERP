/**
 * Card Component
 * Reusable card with consistent theme styling
 */

import React from 'react';

const Card = ({ title, children, className = '', actions, icon: Icon, noPadding = false }) => {
  return (
    <div className={`bg-white border-2 border-gray-400 ${className}`}>
      {title && (
        <div className="px-3 py-2 border-b-2 border-gray-600 flex items-center justify-between bg-gray-200">
          <div className="flex items-center gap-1">
            {Icon && <Icon className="text-gray-900" size={16} />}
            <h2 className="text-sm font-bold text-gray-900 uppercase">{title}</h2>
          </div>
          {actions && <div className="flex items-center gap-1">{actions}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-3'}>{children}</div>
    </div>
  );
};

export default Card;
