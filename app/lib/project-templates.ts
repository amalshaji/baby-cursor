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


