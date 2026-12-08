import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({
  baseDirectory: import.meta.dirname,
});

const config = [
  {
    ignores: [
    ".next/**",
    ".infer-iq/**",
    "node_modules/**",
    "design-references/**",
    "infer_iq_codex_starter/**",
    ],
  },
  ...compat.extends("next/core-web-vitals"),
];

export default config;
