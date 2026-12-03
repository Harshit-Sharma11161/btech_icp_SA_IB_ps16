/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        slatebg: '#0F172A',
        surface: '#1E293B',
        ok: '#22C55E',
        warn: '#F59E0B',
        danger: '#EF4444',
        info: '#3B82F6',
        primary: '#6366F1',
        ink: '#E2E8F0',
      },
    },
  },
  plugins: [],
};
