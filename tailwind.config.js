/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Mirror canvas-core token names where it makes sense for non-canvas chrome.
        bg: 'var(--cc-bg, #1d1c1a)',
        panel: 'var(--cc-panel, #252420)',
        text: {
          DEFAULT: 'var(--cc-text, #e8e3d8)',
          muted: 'var(--cc-text-muted, #8a857a)',
        },
        accent: 'var(--cc-accent, #d97757)',
        border: {
          DEFAULT: 'var(--cc-border, #3a3936)',
          soft: 'var(--cc-border-soft, #2a2926)',
        },
        // Category swatch colors (Blender-style frame palette).
        category: {
          builders: '#d97757',    // warm orange
          quality: '#6a996e',     // sage green
          research: '#9f7ac4',    // soft purple
          specialty: '#d9a560',   // golden amber
          routines: '#88a6c4',    // cool blue
          specs: '#a89a84',       // muted tan
          other: '#8a857a',       // neutral
        },
        // Status pill colors.
        status: {
          idle: '#8a857a',
          running: '#6a996e',
          paused: '#d9a560',
          done: '#88a6c4',
          failed: '#a86e6e',
        },
      },
      fontFamily: {
        sans: [
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Inter',
          'sans-serif',
        ],
        mono: ['JetBrains Mono', 'SF Mono', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};
