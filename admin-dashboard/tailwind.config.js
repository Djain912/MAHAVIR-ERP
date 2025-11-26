/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Modern ERP Color Palette
        primary: {
          50: '#fef2f2',
          100: '#fee2e2',
          200: '#fecaca',
          300: '#fca5a5',
          400: '#f87171',
          500: '#ef4444',
          600: '#dc2626',
          700: '#b91c1c',
          800: '#991b1b',
          900: '#7f1d1d',
        },
        accent: {
          pink: '#FDECEC',      // Soft pink/red for highlights
          green: '#EAFBE7',     // Success/stock elements
          yellow: '#FFF6E5',    // Warnings/alerts
          blue: '#E5F3FF',      // Info elements
          purple: '#F3E5FF',    // Special actions
        },
        sidebar: {
          bg: '#FFFFFF',
          hover: '#F7F8FA',
          active: '#F0F2F5',
          text: '#1F2937',
          textMuted: '#6B7280',
        },
      },
      boxShadow: {
        'card': '0 1px 3px 0 rgba(0, 0, 0, 0.08)',
        'card-hover': '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
        'soft': '0 2px 8px rgba(0, 0, 0, 0.05)',
      },
    },
  },
  plugins: [],
}
