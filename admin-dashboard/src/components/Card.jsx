/**
 * Card Component
 * Reusable card with consistent theme styling
 */

import React from 'react';

const Card = ({ title, children, className = '', actions, icon: Icon, noPadding = false }) => {
  return (
    <div className={`bg-white border-2 border-black ${className}`}>
      {title && (
        <div className="px-2 py-1.5 border-b-2 border-black flex items-center justify-between bg-gray-200">
          <div className="flex items-center gap-1">
            {Icon && <Icon className="text-black" size={14} />}
            <h2 className="text-[11px] font-bold text-black uppercase">{title}</h2>
          </div>
          {actions && <div className="flex items-center gap-1">{actions}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-2'}>{children}</div>
    </div>
  );
};

export default Card;
