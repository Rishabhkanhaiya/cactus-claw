# Upstream Sync Procedure

This document describes how to periodically (e.g., monthly) merge updates from `netease-youdao/LobsterAI` (`upstream`) into our fork.

## Prerequisites
- Ensure `upstream` remote points to `https://github.com/netease-youdao/LobsterAI.git`:
  ```bash
  git remote -v
  ```
- Ensure your working tree is clean on `develop`.

## Monthly Sync Steps

1. **Fetch upstream**
   ```bash
   git fetch upstream --tags
   ```

2. **Review upstream changes**
   ```bash
   git log --oneline develop..upstream/main
   ```
   Check release notes, `package.json`, `resources/openclaw-bootstrap/manifest.json`, and any changes to files listed in [`PATCHES.md`](./PATCHES.md).

3. **Create a sync branch from `develop`**
   ```bash
   git checkout develop
   git pull origin develop
   git checkout -b sync/upstream-YYYY-MM-DD
   ```

4. **Merge `upstream/main`**
   ```bash
   git merge upstream/main
   ```
   - Resolve conflicts carefully, keeping our rebrand, server-auth/billing boundaries, and removed NetEase/China-only integrations intact (see `PATCHES.md`).
   - Re-verify `LICENSE` and `NOTICE.md` remain intact.

5. **Run all checks and tests**
   ```bash
   npm ci
   npx tsc
   npm run compile:electron
   npm test
   npm run build
   gitleaks detect --source . --verbose
   ```

6. **Open a Pull Request into `develop`**
   - Require CI (including `gitleaks` and tests) to pass before merging.
   - Update `PATCHES.md` if any new upstream files were touched or conflicts resolved.
