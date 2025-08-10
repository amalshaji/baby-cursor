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


