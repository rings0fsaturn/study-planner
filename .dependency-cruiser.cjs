// Architecture conformance. Each rule mirrors a boundary in .agents/rules/.
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'engines-stay-pure',
      severity: 'error',
      from: { path: '^packages/(progress|roadmap-engine)/src' },
      to: { path: '^(apps|services|research)/' },
    },
    {
      name: 'engines-no-ui-runtime',
      severity: 'error',
      from: { path: '^packages/(progress|roadmap-engine)/src' },
      to: { path: 'node_modules/(react|react-dom|dexie|framer-motion)(/|$)' },
    },
    {
      name: 'app-no-service-or-research-imports',
      severity: 'error',
      from: { path: '^apps/app/src' },
      to: { path: '^(services|research|packages/py-)' },
    },
    {
      name: 'auth-owns-no-store',
      severity: 'error',
      from: { path: '^apps/app/src/auth/' },
      to: { path: '^apps/app/src/(events|sync)/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(\\.test\\.tsx?$|/dist/|/public/)' },
    tsPreCompilationDeps: true,
    reporterOptions: { text: { highlightFocused: true } },
  },
}
