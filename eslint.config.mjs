import { createRequire } from "node:module";

const requireFromWeb = createRequire(new URL("./apps/web/package.json", import.meta.url));
const nextVitals = requireFromWeb("eslint-config-next/core-web-vitals");
const nextTypescript = requireFromWeb("eslint-config-next/typescript");

const config = [
  ...nextVitals,
  ...nextTypescript,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "no-console": ["error", { allow: ["warn", "error"] }],
    },
  },
  {
    ignores: [
      "**/.next/**",
      "**/node_modules/**",
      "**/out/**",
      "**/dist/**",
      "**/coverage/**",
      "**/next-env.d.ts",
    ],
  },
];

export default config;
