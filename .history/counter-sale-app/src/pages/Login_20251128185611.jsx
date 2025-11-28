import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

const Login = ({ onLogin }) => {
  const navigate = useNavigate();
  const phoneInputRef = useRef(null);
  const nameInputRef = useRef(null);
  const [step, setStep] = useState(1); // 1: Phone, 2: Name & Type (if new user)
  const [phone, setPhone] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    customerType: 'Wholesaler'
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Auto-focus on mount
  useEffect(() => {
    if (step === 1 && phoneInputRef.current) {
      phoneInputRef.current.focus();
    } else if (step === 2 && nameInputRef.current) {
      nameInputRef.current.focus();
    }
  }, [step]);

  const handlePhoneSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      // Validate phone number
      const phoneRegex = /^[6-9]\d{9}$/;
      if (!phoneRegex.test(phone)) {
        setError('Please enter a valid 10-digit Indian phone number');
        setLoading(false);
        return;
      }

      // Check if phone exists
      const response = await axios.post('/api/counter-sale/check-phone', { phone });
      
      if (response.data.success) {
        if (response.data.exists) {
          // Existing user - login directly
          onLogin({
            customerId: response.data.customer._id,
            name: response.data.customer.name,
            phone: response.data.customer.phone,
            customerType: response.data.customer.customerType
          });
        } else {
          // New user - go to registration step
          setStep(2);
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegistration = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (!formData.name.trim()) {
        setError('Please enter your name');
        setLoading(false);
        return;
      }

      // Register new customer
      const response = await axios.post('/api/counter-sale/register', {
        phone,
        name: formData.name,
        customerType: formData.customerType
      });
      
      if (response.data.success) {
        onLogin({
          customerId: response.data.customer._id,
          name: response.data.customer.name,
          phone: response.data.customer.phone,
          customerType: response.data.customer.customerType
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Format phone for display
  const formatPhoneDisplay = (phoneNumber) => {
    if (phoneNumber.length <= 5) return phoneNumber;
    return `${phoneNumber.slice(0, 5)} ${phoneNumber.slice(5)}`;
  };

  return (
    <div className="min-h-screen bg-slate-800 flex flex-col safe-area-top safe-area-bottom">
      {/* Top Visual Section */}
      <div className="flex-shrink-0 pt-12 pb-8 px-6">
        <div className="text-center">
          {/* Logo */}
          <div className="w-20 h-20 bg-white/10 backdrop-blur rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-lg">
            <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
            </svg>
          </div>
          
          {/* Title */}
          <h1 className="text-3xl font-bold text-white mb-2">Counter Sale</h1>
          <p className="text-slate-400 text-sm">
            {step === 1 ? 'Enter your phone to get started' : 'Complete your profile'}
          </p>
        </div>
      </div>

      {/* Form Card */}
      <div className="flex-1 bg-white rounded-t-[2rem] px-6 pt-8 pb-6 overflow-y-auto">
        {/* Step Indicator */}
        <div className="flex justify-center mb-8">
          <div className="flex items-center gap-3">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold ${
              step >= 1 ? 'bg-slate-800 text-white' : 'bg-slate-200 text-slate-500'
            }`}>
              {step > 1 ? (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              ) : '1'}
            </div>
            <div className={`w-12 h-1 rounded ${step >= 2 ? 'bg-slate-800' : 'bg-slate-200'}`}></div>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold ${
              step >= 2 ? 'bg-slate-800 text-white' : 'bg-slate-200 text-slate-500'
            }`}>
              2
            </div>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl mb-6 text-sm flex items-center gap-2">
            <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {error}
          </div>
        )}

        {step === 1 ? (
          /* Step 1: Phone Number Only */
          <form onSubmit={handlePhoneSubmit} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Phone Number
              </label>
              <div className="relative">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 flex items-center gap-2 text-slate-500">
                  <span className="text-lg">🇮🇳</span>
                  <span className="text-sm font-medium">+91</span>
                  <div className="w-px h-6 bg-slate-200"></div>
                </div>
                <input
                  ref={phoneInputRef}
                  type="tel"
                  inputMode="numeric"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  className="w-full pl-24 pr-4 py-4 bg-slate-50 border-2 border-slate-200 rounded-xl text-lg font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:border-slate-800 focus:bg-white transition-all"
                  placeholder="98765 43210"
                />
                {phone.length === 10 && (
                  <div className="absolute right-4 top-1/2 -translate-y-1/2">
                    <svg className="w-6 h-6 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-2 ml-1">We'll check if you're a registered customer</p>
            </div>

            <button
              type="submit"
              disabled={loading || phone.length !== 10}
              className="w-full py-4 bg-slate-800 text-white rounded-xl font-semibold text-lg hover:bg-slate-900 active:bg-slate-950 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span>Checking...</span>
                </>
              ) : (
                <>
                  <span>Continue</span>
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </>
              )}
            </button>
          </form>
        ) : (
          /* Step 2: Name & Customer Type (New User) */
          <form onSubmit={handleRegistration} className="space-y-6">
            {/* Phone Number Display */}
            <div className="bg-slate-50 rounded-xl p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-slate-200 rounded-full flex items-center justify-center">
                  <svg className="w-5 h-5 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                  </svg>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Phone Number</p>
                  <p className="font-semibold text-slate-800">+91 {formatPhoneDisplay(phone)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setStep(1); setError(''); }}
                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                </svg>
              </button>
            </div>

            {/* Name */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Your Name
              </label>
              <input
                ref={nameInputRef}
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-4 py-4 bg-slate-50 border-2 border-slate-200 rounded-xl text-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:border-slate-800 focus:bg-white transition-all"
                placeholder="Enter your full name"
              />
            </div>

            {/* Customer Type */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-3">
                I am a
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, customerType: 'Wholesaler' })}
                  className={`py-4 px-4 rounded-xl font-medium transition-all flex flex-col items-center gap-2 ${
                    formData.customerType === 'Wholesaler'
                      ? 'bg-slate-800 text-white shadow-lg ring-2 ring-slate-800 ring-offset-2'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                  <span>Wholesaler</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, customerType: 'Retailer' })}
                  className={`py-4 px-4 rounded-xl font-medium transition-all flex flex-col items-center gap-2 ${
                    formData.customerType === 'Retailer'
                      ? 'bg-slate-800 text-white shadow-lg ring-2 ring-slate-800 ring-offset-2'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                  <span>Retailer</span>
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading || !formData.name.trim()}
              className="w-full py-4 bg-slate-800 text-white rounded-xl font-semibold text-lg hover:bg-slate-900 active:bg-slate-950 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span>Creating Account...</span>
                </>
              ) : (
                <>
                  <span>Create Account</span>
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </>
              )}
            </button>
          </form>
        )}

        {/* Footer */}
        <div className="mt-8 pt-6 border-t border-slate-100">
          <button
            type="button"
            onClick={() => navigate('/admin/login')}
            className="w-full py-3 bg-slate-100 text-slate-700 rounded-xl font-medium hover:bg-slate-200 active:bg-slate-300 transition-colors flex items-center justify-center gap-2"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
            Admin Login
          </button>
          
          <p className="text-center text-xs text-slate-400 mt-4">
            By continuing, you agree to our terms of service
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
