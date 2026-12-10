/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', '"SF Pro Text"', '"Helvetica Neue"', 'Arial', 'sans-serif'],
      },
      colors: {
        glass: {
          white: 'rgba(255,255,255,0.72)',
          border: 'rgba(255,255,255,0.45)',
          dark: 'rgba(0,0,0,0.04)',
        },
      },
      backdropBlur: {
        xs: '2px',
      },
      boxShadow: {
        glass: '0 8px 32px rgba(0,0,0,0.08), 0 1.5px 4px rgba(0,0,0,0.04)',
        'glass-sm': '0 2px 12px rgba(0,0,0,0.06)',
        'glass-dark': '0 8px 32px rgba(0,0,0,0.4), 0 1.5px 4px rgba(0,0,0,0.2)',
        'glass-sm-dark': '0 2px 12px rgba(0,0,0,0.3)',
      },
      keyframes: {
        fadeIn: { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        slideUp: { from: { opacity: '0', transform: 'translateY(20px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        scaleIn: { from: { opacity: '0', transform: 'scale(0.96)' }, to: { opacity: '1', transform: 'scale(1)' } },
        shimmer: { from: { transform: 'translateX(-100%)' }, to: { transform: 'translateX(100%)' } },
        breathe: { '0%, 100%': { opacity: '0.35', transform: 'scale(0.94)' }, '50%': { opacity: '0.7', transform: 'scale(1)' } },
        dropIn: { '0%': { opacity: '0', transform: 'translateY(-12px) scale(0.92)' }, '100%': { opacity: '1', transform: 'translateY(0) scale(1)' } },
        drawCheck: { '0%, 30%': { strokeDashoffset: '24' }, '100%': { strokeDashoffset: '0' } },
      },
      animation: {
        fadeIn: 'fadeIn 0.2s ease-out',
        slideUp: 'slideUp 0.25s ease-out',
        scaleIn: 'scaleIn 0.2s ease-out',
        shimmer: 'shimmer 1.4s ease-in-out infinite',
        breathe: 'breathe 1.8s ease-in-out infinite',
        dropIn: 'dropIn 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)',
        drawCheck: 'drawCheck 0.5s ease-out both',
      },
    },
  },
  plugins: [],
};
