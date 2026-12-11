import { defineConfig, globalIgnores } from "eslint/config";
import next from "eslint-config-next";

const eslintConfig = defineConfig([
  ...next,
  {
    rules: {
      "react/no-unescaped-entities": "off",
      "@next/next/no-page-custom-font": "off",
      "react-hooks/exhaustive-deps": "off",
      // React Compiler rules added by eslint-plugin-react-hooks 7 (eslint-config-next 16). They flag existing
      // components (counts at the Next 16 upgrade: set-state-in-effect 27, incompatible-library 8,
      // immutability 3, refs 1, purity 1), which are not rewritten in the framework upgrade.
      // Turn them back on when the React Compiler is adopted. Biome replaces ESLint before that.
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/incompatible-library": "off",
      "react-hooks/immutability": "off",
      "react-hooks/refs": "off",
      "react-hooks/purity": "off",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);

export default eslintConfig;
