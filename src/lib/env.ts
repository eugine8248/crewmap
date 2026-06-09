// crewmap — env.ts: centralized renderer-side env access.
//
// All `import.meta.env.X` reads go through this module so we never sprinkle
// raw env reads across the codebase. Tauri exposes very few of these (we're
// not running a Node server); the main consumer is dev/prod flags.

const envSchema = {
  isDev: import.meta.env.DEV,
  isProd: import.meta.env.PROD,
  mode: import.meta.env.MODE as string,
};

export const env = Object.freeze(envSchema);
