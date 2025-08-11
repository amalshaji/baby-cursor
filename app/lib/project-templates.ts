export interface TemplateFile {
  path: string;
  content: string;
}

export const scratchTemplateFiles: TemplateFile[] = [
  {
    path: '/package.json',
    content: JSON.stringify(
      {
        name: 'scratch-project',
        version: '0.0.1',
        private: true,
        scripts: {
          dev: 'node index.ts',
          start: 'node index.ts',
        },
        dependencies: {},
      },
      null,
      2,
    ),
  },
  {
    path: '/index.ts',
    content: `console.log('Hello, Projects!');\n`,
  },
];

export const reactTemplateFiles: TemplateFile[] = [
  {
    path: "/package.json",
    content: JSON.stringify(
      {
        name: "react-app",
        private: true,
        version: "0.0.1",
        type: "module",
        scripts: {
          dev: "vite",
          build: "tsc -b && vite build",
          preview: "vite preview --port 5173"
        },
        dependencies: {
          react: "^18.3.1",
          "react-dom": "^18.3.1"
        },
        devDependencies: {
          "@types/react": "^18.3.3",
          "@types/react-dom": "^18.3.0",
          "@vitejs/plugin-react": "^4.3.1",
          typescript: "^5.5.4",
          vite: "^5.4.0"
        }
      },
      null,
      2
    ),
  },
  {
    path: "/index.html",
    content: `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>React App</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
  </html>
`,
  },
  {
    path: "/src/main.tsx",
    content: `import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

const rootEl = document.getElementById('root')
if (!rootEl) throw new Error('Root element not found')
createRoot(rootEl).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
`,
  },
  {
    path: "/src/App.tsx",
    content: `import './App.css'

export default function App() {
  return (
    <div style={{ padding: 24, fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif' }}>
      <h1>Hello, React!</h1>
      <p>Edit <code>src/App.tsx</code> and save to test HMR</p>
    </div>
  )
}
`,
  },
  {
    path: "/src/index.css",
    content: `:root { line-height: 1.5; }
* { box-sizing: border-box; }
body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif; }
#root { min-height: 100vh; }
`,
  },
  {
    path: "/src/App.css",
    content: `h1 { font-size: 1.8rem; margin: 0 0 0.5rem; }
p { margin: 0; color: #555; }
`,
  },
  {
    path: "/src/vite-env.d.ts",
    content: `/// <reference types=\"vite/client\" />\n`,
  },
  {
    path: "/tsconfig.json",
    content: JSON.stringify(
      {
        compilerOptions: {
          target: "ES2020",
          useDefineForClassFields: true,
          lib: ["ES2020", "DOM", "DOM.Iterable"],
          module: "ESNext",
          skipLibCheck: true,
          moduleResolution: "Bundler",
          resolveJsonModule: true,
          isolatedModules: true,
          noEmit: true,
          jsx: "react-jsx",
          strict: true
        },
        include: ["src"]
      },
      null,
      2
    ),
  },
  {
    path: "/vite.config.ts",
    content: `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
})
`,
  },
];

export const vueTemplateFiles: TemplateFile[] = [
  {
    path: "/package.json",
    content: JSON.stringify(
      {
        name: "vue-app",
        private: true,
        version: "0.0.1",
        type: "module",
        scripts: {
          dev: "vite",
          build: "vue-tsc -b && vite build",
          preview: "vite preview"
        },
        dependencies: {
          vue: "^3.5.18"
        },
        devDependencies: {
          "@vitejs/plugin-vue": "^6.0.1",
          "@vue/tsconfig": "^0.7.0",
          typescript: "~5.8.3",
          vite: "^7.1.0",
          "vue-tsc": "^3.0.5"
        }
      },
      null,
      2
    ),
  },
  { path: "/index.html", content: `<!doctype html>\n<html lang=\"en\">\n  <head>\n    <meta charset=\"UTF-8\" />\n    <link rel=\"icon\" type=\"image/svg+xml\" href=\"/vite.svg\" />\n    <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" />\n    <title>Vite + Vue + TS</title>\n  </head>\n  <body>\n    <div id=\"app\"></div>\n    <script type=\"module\" src=\"/src/main.ts\"></script>\n  </body>\n</html>\n` },
  { path: "/public/vite.svg", content: "" },
  { path: "/src/main.ts", content: `import { createApp } from 'vue'\nimport './style.css'\nimport App from './App.vue'\n\ncreateApp(App).mount('#app')\n` },
  { path: "/src/App.vue", content: `<script setup lang=\"ts\">\nimport HelloWorld from './components/HelloWorld.vue'\n</script>\n\n<template>\n  <div>\n    <a href=\"https://vite.dev\" target=\"_blank\">\n      <img src=\"/vite.svg\" class=\"logo\" alt=\"Vite logo\" />\n    </a>\n    <a href=\"https://vuejs.org/\" target=\"_blank\">\n      <img src=\"./assets/vue.svg\" class=\"logo vue\" alt=\"Vue logo\" />\n    </a>\n  </div>\n  <HelloWorld msg=\"Vite + Vue\" />\n</template>\n\n<style scoped>\n.logo { height: 6em; padding: 1.5em; will-change: filter; transition: filter 300ms; }\n.logo:hover { filter: drop-shadow(0 0 2em #646cffaa); }\n.logo.vue:hover { filter: drop-shadow(0 0 2em #42b883aa); }\n</style>\n` },
  { path: "/src/components/HelloWorld.vue", content: `<script setup lang=\"ts\">\nimport { ref } from 'vue'\n\ndefineProps<{ msg: string }>()\n\nconst count = ref(0)\n</script>\n\n<template>\n  <h1>{{ msg }}</h1>\n\n  <div class=\"card\">\n    <button type=\"button\" @click=\"count++\">count is {{ count }}</button>\n    <p>\n      Edit\n      <code>components/HelloWorld.vue</code> to test HMR\n    </p>\n  </div>\n\n  <p>\n    Check out\n    <a href=\"https://vuejs.org/guide/quick-start.html#local\" target=\"_blank\"\n      >create-vue</a\n    >, the official Vue + Vite starter\n  </p>\n  <p>\n    Learn more about IDE Support for Vue in the\n    <a\n      href=\"https://vuejs.org/guide/scaling-up/tooling.html#ide-support\"\n      target=\"_blank\"\n      >Vue Docs Scaling up Guide</a\n    >.\n  </p>\n  <p class=\"read-the-docs\">Click on the Vite and Vue logos to learn more</p>\n</template>\n\n<style scoped>\n.read-the-docs { color: #888; }\n</style>\n` },
  { path: "/src/assets/vue.svg", content: "" },
  { path: "/src/style.css", content: `:root {\n  font-family: system-ui, Avenir, Helvetica, Arial, sans-serif;\n  line-height: 1.5;\n  font-weight: 400;\n\n  color-scheme: light dark;\n  color: rgba(255, 255, 255, 0.87);\n  background-color: #242424;\n\n  font-synthesis: none;\n  text-rendering: optimizeLegibility;\n  -webkit-font-smoothing: antialiased;\n  -moz-osx-font-smoothing: grayscale;\n}\n\na {\n  font-weight: 500;\n  color: #646cff;\n  text-decoration: inherit;\n}\n\na:hover {\n  color: #535bf2;\n}\n\nbody {\n  margin: 0;\n  display: flex;\n  place-items: center;\n  min-width: 320px;\n  min-height: 100vh;\n}\n\nh1 {\n  font-size: 3.2em;\n  line-height: 1.1;\n}\n\nbutton {\n  border-radius: 8px;\n  border: 1px solid transparent;\n  padding: 0.6em 1.2em;\n  font-size: 1em;\n  font-weight: 500;\n  font-family: inherit;\n  background-color: #1a1a1a;\n  cursor: pointer;\n  transition: border-color 0.25s;\n}\n\nbutton:hover { border-color: #646cff; }\nbutton:focus,\nbutton:focus-visible { outline: 4px auto -webkit-focus-ring-color; }\n\n.card { padding: 2em; }\n\n#app {\n  max-width: 1280px;\n  margin: 0 auto;\n  padding: 2rem;\n  text-align: center;\n}\n\n@media (prefers-color-scheme: light) {\n  :root { color: #213547; background-color: #ffffff; }\n  a:hover { color: #747bff; }\n  button { background-color: #f9f9f9; }\n}\n` },
  { path: "/src/vite-env.d.ts", content: `/// <reference types=\"vite/client\" />\n` },
  {
    path: "/tsconfig.json", content: JSON.stringify({
      compilerOptions: {
        target: "ES2020",
        useDefineForClassFields: true,
        lib: ["ES2020", "DOM", "DOM.Iterable"],
        module: "ESNext",
        skipLibCheck: true,
        moduleResolution: "Bundler",
        resolveJsonModule: true,
        isolatedModules: true,
        noEmit: true,
        jsx: "preserve",
        strict: true,
        types: ["vite/client"]
      },
      include: ["src"]
    }, null, 2)
  },
  { path: "/vite.config.ts", content: `import { defineConfig } from 'vite'\nimport vue from '@vitejs/plugin-vue'\n\nexport default defineConfig({\n  plugins: [vue()],\n})\n` },
];

export const svelteTemplateFiles: TemplateFile[] = [
  {
    path: "/package.json",
    content: JSON.stringify(
      {
        name: "svelte-app",
        private: true,
        version: "0.0.1",
        type: "module",
        scripts: {
          dev: "vite",
          build: "vite build",
          preview: "vite preview",
          check: "svelte-check --tsconfig ./tsconfig.app.json && tsc -p tsconfig.node.json"
        },
        devDependencies: {
          "@sveltejs/vite-plugin-svelte": "^6.1.0",
          "@tsconfig/svelte": "^5.0.4",
          svelte: "^5.37.3",
          "svelte-check": "^4.3.1",
          typescript: "~5.8.3",
          vite: "^7.1.0"
        }
      },
      null,
      2
    ),
  },
  { path: "/index.html", content: `<!doctype html>\n<html lang=\"en\">\n  <head>\n    <meta charset=\"UTF-8\" />\n    <link rel=\"icon\" type=\"image/svg+xml\" href=\"/vite.svg\" />\n    <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" />\n    <title>Vite + Svelte + TS</title>\n  </head>\n  <body>\n    <div id=\"app\"></div>\n    <script type=\"module\" src=\"/src/main.ts\"></script>\n  </body>\n</html>\n` },
  { path: "/public/vite.svg", content: "" },
  { path: "/src/main.ts", content: `import { mount } from 'svelte'\nimport './app.css'\nimport App from './App.svelte'\n\nconst app = mount(App, {\n  target: document.getElementById('app')!,\n})\n\nexport default app\n` },
  { path: "/src/App.svelte", content: `<script lang=\"ts\">\n  import svelteLogo from './assets/svelte.svg'\n  import viteLogo from '/vite.svg'\n  import Counter from './lib/Counter.svelte'\n</script>\n\n<main>\n  <div>\n    <a href=\"https://vite.dev\" target=\"_blank\" rel=\"noreferrer\">\n      <img src={viteLogo} class=\"logo\" alt=\"Vite Logo\" />\n    </a>\n    <a href=\"https://svelte.dev\" target=\"_blank\" rel=\"noreferrer\">\n      <img src={svelteLogo} class=\"logo svelte\" alt=\"Svelte Logo\" />\n    </a>\n  </div>\n  <h1>Vite + Svelte</h1>\n\n  <div class=\"card\">\n    <Counter />\n  </div>\n\n  <p>\n    Check out <a href=\"https://github.com/sveltejs/kit#readme\" target=\"_blank\" rel=\"noreferrer\">SvelteKit</a>, the official Svelte app framework powered by Vite!\n  </p>\n\n  <p class=\"read-the-docs\">\n    Click on the Vite and Svelte logos to learn more\n  </p>\n</main>\n\n<style>\n  .logo {\n    height: 6em;\n    padding: 1.5em;\n    will-change: filter;\n    transition: filter 300ms;\n  }\n  .logo:hover {\n    filter: drop-shadow(0 0 2em #646cffaa);\n  }\n  .logo.svelte:hover {\n    filter: drop-shadow(0 0 2em #ff3e00aa);\n  }\n  .read-the-docs {\n    color: #888;\n  }\n</style>\n` },
  { path: "/src/lib/Counter.svelte", content: `<script lang=\"ts\">\n  let count: number = $state(0)\n  const increment = () => {\n    count += 1\n  }\n</script>\n\n<button onclick={increment}>\n  count is {count}\n</button>\n` },
  { path: "/src/app.css", content: `:root {\n  font-family: system-ui, Avenir, Helvetica, Arial, sans-serif;\n  line-height: 1.5;\n  font-weight: 400;\n\n  color-scheme: light dark;\n  color: rgba(255, 255, 255, 0.87);\n  background-color: #242424;\n\n  font-synthesis: none;\n  text-rendering: optimizeLegibility;\n  -webkit-font-smoothing: antialiased;\n  -moz-osx-font-smoothing: grayscale;\n}\n\n a { font-weight: 500; color: #646cff; text-decoration: inherit; }\n a:hover { color: #535bf2; }\n body { margin: 0; display: flex; place-items: center; min-width: 320px; min-height: 100vh; }\n h1 { font-size: 3.2em; line-height: 1.1; }\n .card { padding: 2em; }\n #app { max-width: 1280px; margin: 0 auto; padding: 2rem; text-align: center; }\n button { border-radius: 8px; border: 1px solid transparent; padding: 0.6em 1.2em; font-size: 1em; font-weight: 500; font-family: inherit; background-color: #1a1a1a; cursor: pointer; transition: border-color 0.25s; }\n button:hover { border-color: #646cff; }\n button:focus, button:focus-visible { outline: 4px auto -webkit-focus-ring-color; }\n @media (prefers-color-scheme: light) { :root { color: #213547; background-color: #ffffff; } a:hover { color: #747bff; } button { background-color: #f9f9f9; } }\n` },
  { path: "/src/assets/svelte.svg", content: "" },
  { path: "/src/vite-env.d.ts", content: `/// <reference types=\"vite/client\" />\n` },
  { path: "/svelte.config.js", content: `import { vitePreprocess } from '@sveltejs/vite-plugin-svelte'\n\nexport default {\n  preprocess: vitePreprocess(),\n}\n` },
  {
    path: "/tsconfig.json", content: JSON.stringify({
      extends: "@tsconfig/svelte/tsconfig.json",
      include: ["src/**/*", "src/**/*.svelte"],
      compilerOptions: {
        moduleResolution: "Bundler",
        module: "ESNext",
        allowJs: true,
        checkJs: false,
        isolatedModules: true,
        resolveJsonModule: true,
        noEmit: true,
        types: ["vite/client"]
      }
    }, null, 2)
  },
  { path: "/tsconfig.app.json", content: JSON.stringify({ extends: "@tsconfig/svelte/tsconfig.json", include: ["src/**/*", "src/**/*.svelte"], compilerOptions: { outDir: "./dist" }, references: [{ path: "./tsconfig.node.json" }] }, null, 2) },
  { path: "/tsconfig.node.json", content: JSON.stringify({ compilerOptions: { composite: true, types: ["node"] }, include: ["vite.config.ts"] }, null, 2) },
  { path: "/vite.config.ts", content: `import { defineConfig } from 'vite'\nimport { svelte } from '@sveltejs/vite-plugin-svelte'\n\nexport default defineConfig({\n  plugins: [svelte()],\n})\n` },
];


