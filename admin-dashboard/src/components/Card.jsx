/**
 * Card Component
 * Modern minimal card styling
 */

import React from 'react';

const Card = ({ title, children, className = '', actions, icon: Icon, noPadding = false }) => {
  return (
    <div className={`bg-white border border-gray-200 rounded-lg ${className}`}>
      {title && (
        <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {Icon && <Icon className="text-gray-400" size={15} />}
            <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-4'}>{children}</div>
    </div>
  );
};

export default Card;
