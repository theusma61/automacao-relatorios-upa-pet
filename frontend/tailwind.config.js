/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}'
  ],
  theme: {
    extend: {
      fontFamily: {
        serif: ['Newsreader', 'Georgia', 'Iowan Old Style', 'serif'],
        sans: ['Inter', 'Manrope', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Consolas', 'monospace']
      },
      colors: {
        vetaro: {
          bg: 'var(--vetaro-bg)',
          surface: 'var(--vetaro-surface)',
          subtle: 'var(--vetaro-surface-subtle)',
          border: 'var(--vetaro-border)',
          'border-subtle': 'var(--vetaro-border-subtle)',
          ink: 'var(--vetaro-ink)',
          muted: 'var(--vetaro-muted)',
          accent: 'var(--vetaro-accent)',
          'accent-hover': 'var(--vetaro-accent-hover)',
          'accent-soft': 'var(--vetaro-accent-soft)',
          signal: 'var(--vetaro-signal)',
          /* Tokens legados mantidos para compatibilidade com telas ainda em migração */
          emerald: '#00D296',
          teal: '#0D5C56',
          navy: '#0A141D',
          slate: '#637692',
          ice: '#F8FAFC'
        }
      }
    }
  },
  plugins: []
};
