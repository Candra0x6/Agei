# E2E smoke on QIE testnet

`smoke-testnet.ts` runs the whole product path in process: it calls the route handlers of `@agei/server` with real `Request` objects against a throwaway PGlite directory (fresh per run, under the scratchpad), and sends real transactions on QIE testnet (chain 1983) from the owner wallet and the relayer. It never starts Next.js and never touches `.data/pglite`.

Run (loads the gitignored `.env.testnet`, prints no variable from it):

    NODE_OPTIONS=--max-old-space-size=2048 packages/chain/node_modules/.bin/tsx --env-file=.env.testnet --tsconfig scripts/e2e/tsconfig.json scripts/e2e/smoke-testnet.ts

Needs the owner to hold test QUSDC and a little native test QIE, and the relayer native test QIE. Testnet blocks are irregular (stalls of several minutes happen), so one run takes from 5 to 30 minutes. `tsconfig.json` maps the workspace packages and `viem` by path, so no install is needed here. The root script `e2e:testnet` is for R2 to add.
