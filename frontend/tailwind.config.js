/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        bg: 'rgb(var(--c-bg) / <alpha-value>)',
        surface: 'rgb(var(--c-surface) / <alpha-value>)',
        ink: 'rgb(var(--c-ink) / <alpha-value>)',
        muted: 'rgb(var(--c-muted) / <alpha-value>)',
        primary: 'rgb(var(--c-primary) / <alpha-value>)',
        'primary-fill': 'rgb(var(--c-primary-fill) / <alpha-value>)',
        accent: 'rgb(var(--c-accent) / <alpha-value>)',
        coral: 'rgb(var(--c-coral) / <alpha-value>)',
        success: 'rgb(var(--c-success) / <alpha-value>)',
        warning: 'rgb(var(--c-warning) / <alpha-value>)',
        danger: 'rgb(var(--c-danger) / <alpha-value>)',
        'danger-fill': 'rgb(var(--c-danger-fill) / <alpha-value>)',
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
