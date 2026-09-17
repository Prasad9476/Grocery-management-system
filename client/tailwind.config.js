module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,jsx}"
  ],
  theme: {
    extend: {
      colors: {
        primary: "#0ea5e9",
        secondary: "#0f172a",
        surface: "#111827",
        muted: "#94a3b8",
        accent: "#22c55e",
        accentLight: "#38bdf8",
        danger: "#ef4444",
        warning: "#f59e0b"
      },
      boxShadow: {
        soft: "0 24px 60px rgba(15, 23, 42, 0.2)",
        glow: "0 0 0 1px rgba(56, 189, 248, 0.1), 0 24px 60px rgba(15, 23, 42, 0.25)"
      },
      backgroundImage: {
        'hero-gradient': 'radial-gradient(circle at top, rgba(14, 165, 233, 0.18), transparent 30%), linear-gradient(135deg, #020617 0%, #0f172a 100%)'
      }
    }
  },
  plugins: []
}
