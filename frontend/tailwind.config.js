/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        bg: '#FFFDF7',
        surface: '#FFFFFF',
        ink: '#1F2937',
        muted: '#6B7280',
        primary: '#4D96FF',
        accent: '#FFD93D',
        coral: '#FF6B6B',
        success: '#22C55E',
        warning: '#F59E0B',
        danger: '#EF4444',
      },
      fontFamily: {
        heading: ['Nunito', 'system-ui', 'sans-serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        md: '12px',
        lg: '16px',
      },
      boxShadow: {
        soft: '0 2px 8px rgba(0,0,0,0.08)',
        brutal: '3px 3px 0 #1F2937',
      },
    },
  },
  plugins: [],
}
