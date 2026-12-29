import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// 只服务单元测试。构建走 `vite.config.ts`（含 plugin-vite 的 federation 装配），
// 这里不加载它，避免测试用的 React 解析规则影响生产包。
//
// 本地 @astravia-org/* 是链接到 `.tooling/open-astravia` 的包，那份 checkout 自带
// 自己的 react/react-dom；去重和 alias 让测试渲染图只用插件自己的那一份。
export default defineConfig({
  esbuild: { jsx: "automatic", jsxImportSource: "react" },
  resolve: {
    dedupe: ["react", "react-dom"],
    mainFields: ["module", "jsnext:main", "jsnext", "main"],
    alias: [
      { find: /^react$/, replacement: fileURLToPath(new URL("./node_modules/react/index.js", import.meta.url)) },
      { find: /^react\/jsx-runtime$/, replacement: fileURLToPath(new URL("./node_modules/react/jsx-runtime.js", import.meta.url)) },
      { find: /^react\/jsx-dev-runtime$/, replacement: fileURLToPath(new URL("./node_modules/react/jsx-dev-runtime.js", import.meta.url)) },
      { find: /^react-dom$/, replacement: fileURLToPath(new URL("./node_modules/react-dom/index.js", import.meta.url)) },
      { find: /^react-dom\/client$/, replacement: fileURLToPath(new URL("./node_modules/react-dom/client.js", import.meta.url)) }
    ]
  },
  server: {
    fs: {
      // 宿主设计系统及图标资源位于插件目录之外的 `.tooling/open-astravia`。
      allow: [fileURLToPath(new URL("../../..", import.meta.url))]
    }
  },
  test: {
    environment: "jsdom",
    include: ["src/test/**/*.test.{ts,tsx}"],
    // 经由 `.tooling` 链接引入、会从自身路径解析 React 的依赖必须交给 Vite 转换，
    // 才能命中上面的 alias；ESM mainFields 同时避免 CJS 构建走原生 require。
    server: {
      deps: {
        inline: [/motion/, /radix-ui/, /@radix-ui/, /react-remove-scroll/, /use-callback-ref/, /use-sidecar/, /lucide-react/, /vaul/, /react-day-picker/]
      }
    }
  }
});
