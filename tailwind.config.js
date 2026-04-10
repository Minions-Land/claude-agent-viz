/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/web/**/*.{html,tsx,ts}"],
  theme: {
    extend: {
      colors: {
        agent: {
          active: "#22c55e",
          completed: "#3b82f6",
          failed: "#ef4444",
          spawning: "#eab308",
          waiting: "#6b7280",
        },
      },
    },
  },
  plugins: [],
};
