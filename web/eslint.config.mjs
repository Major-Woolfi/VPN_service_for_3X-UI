import coreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import { defineConfig, globalIgnores } from "eslint/config";

const eslintConfig = defineConfig([
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "src/lib/i18n-generated.ts"]),
  ...coreWebVitals,
  ...nextTypescript,
]);

export default eslintConfig;
