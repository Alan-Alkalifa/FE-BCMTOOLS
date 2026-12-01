---
description: Add, update or remove an npm package and keep package-lock.json in step
---

# /add-dependency

1. **Do we need it?** Check that the platform, Nuxt, Nuxt UI or an installed package can't do
   it. For a new runtime package get the user's agreement, and note for the pull request: what
   it does that we can't, maintainer activity, licence (commercial use), and its client-bundle
   size.
2. **Install** with npm, never by editing the lock:
   ```powershell
   npm install <name>@<range>          # runtime (shipped to the browser)
   npm install -D <name>@<range>       # tools and tests
   npm uninstall <name>                # remove
   npm install <name>@<version>        # update one package to a chosen version
   ```
3. **Peers.** `npm view <name>@<version> peerDependencies`: they must fit what is installed
   (TypeScript, Vue, Nuxt, ESLint). A peer that doesn't fit is a stop, not an `--force`.
4. **Diff.** `git diff package.json package-lock.json`: only the intended package and its own
   dependencies changed.
5. **Audit.** `npm audit --omit=dev --audit-level=high`: no new advisory.
6. **Use it** the way its docs say for this version (check `node_modules/<name>` and its types,
   not memory).
7. `/verify`, then commit `package.json` and `package-lock.json` together, and fill in the
   pull request template.

New libraries in auth, crypto, uploads, rendering HTML, or anything that sends data to a third
party also get the `security-review` skill.
