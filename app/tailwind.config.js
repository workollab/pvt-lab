/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#070910',
          900: '#0a0c12',
          850: '#0d1018',
          800: '#11151e',
          700: '#161b26',
          600: '#1d2330',
          500: '#28303f',
        },
        line: '#1f2634',
        line2: '#2a3344',
        fg: '#eef1f6',
        muted: '#9aa4b4',
        dim: '#646e80',
        accent: '#6cb6ff', // blue — vapor / dew
        oil: '#6dd3a3', // green — liquid / bubble
        amber: '#f5b454', // two-phase
        danger: '#f87171',
        violet: '#a78bfa', // critical point
      },
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'JetBrains Mono', 'Menlo', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 0 0 rgba(255,255,255,.04) inset, 0 16px 40px -24px rgba(0,0,0,.85)',
        glow: '0 0 0 1px rgba(108,182,255,.25)',
      },
    },
  },
  plugins: [],
};
