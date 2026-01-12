/**
 * Modal Component
 * Clean black & white modal styling
 */

import React from 'react';
import { FaTimes } from 'react-icons/fa';

const Modal = ({ isOpen, onClose, title, children, size = 'md', icon: Icon }) => {
  if (!isOpen) return null;

  const sizeClasses = {
    sm: 'max-w-md',
    md: 'max-w-2xl',
    lg: 'max-w-4xl',
    xl: 'max-w-6xl',
    full: 'max-w-[95vw]',
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20 text-center sm:block sm:p-0">
        {/* Overlay */}
        <div
          className="fixed inset-0 bg-black/50"
          onClick={onClose}
        />

        {/* Modal */}
        <div className={`inline-block align-bottom bg-white text-left overflow-hidden transform transition-all sm:my-8 sm:align-middle w-full ${sizeClasses[size]} border border-black`}>
          {/* Header */}
          <div className="px-4 py-3 border-b border-black flex items-center justify-between bg-black">
            <div className="flex items-center gap-2">
              {Icon && <Icon className="text-white" size={16} />}
              <h3 className="text-sm font-semibold text-white">{title}</h3>
            </div>
            <button
              onClick={onClose}
              className="text-white hover:text-gray-300 p-1 border border-gray-600 bg-gray-800 transition-colors"
            >
              <FaTimes size={12} />
            </button>
          </div>

          {/* Content */}
          <div className="px-4 py-4 bg-white text-sm">{children}</div>
        </div>
      </div>
    </div>
  );
};

export default Modal;
