/**
 * Modal Component
 * Reusable modal with consistent theme styling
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
    <div className="fixed inset-0 z-50 overflow-y-auto animate-fade-in">
      <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20 text-center sm:block sm:p-0">
        {/* Overlay */}
        <div
          className="fixed inset-0 transition-opacity bg-slate-900/60 backdrop-blur-sm"
          onClick={onClose}
        />

        {/* Modal */}
        <div className={`inline-block align-bottom bg-white rounded-2xl text-left overflow-hidden shadow-modal transform transition-all sm:my-8 sm:align-middle w-full ${sizeClasses[size]} border border-slate-200 animate-scale-in`}>
          {/* Header */}
          <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <div className="flex items-center gap-3">
              {Icon && <Icon className="text-slate-600" size={20} />}
              <h3 className="text-xl font-bold text-slate-800">{title}</h3>
            </div>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-800 transition-colors p-2 rounded-xl hover:bg-slate-200"
            >
              <FaTimes size={18} />
            </button>
          </div>

          {/* Content */}
          <div className="px-6 py-6 bg-white">{children}</div>
        </div>
      </div>
    </div>
  );
};

export default Modal;
