---
description: Bring a DEV/<name> branch up to date with DEV-BCMTOOLS and resolve conflicts safely
---

# /sync-dev

1. `git status`: commit (or stash) your work first; a merge with local changes to the same files
   aborts.
2. `git fetch origin` then `git merge origin/DEV-BCMTOOLS` (merge, not rebase, on shared
   branches).
3. For each conflict, read both sides (`git diff`, `git log --oneline -3 -- <file>` on each side)
   and decide per file:
   - `package-lock.json`: never merge it by hand. Take theirs
     (`git checkout --theirs -- package-lock.json`), resolve `package.json`, then `npm install`
     to rebuild the lock from the merged `package.json`.
   - Workflows and `.github/dependabot.yml`: Dependabot bumps versions (`actions/*@vN`) while
     you change steps. Keep your steps **and** their newer versions.
   - your side only reformatted or renamed: take theirs and run `npm run lint:fix`;
   - both changed logic: combine by hand, keeping both behaviours, and find the tests of each;
   - never keep both sides blindly or drop the other side's change without saying so.
4. No conflict markers left: `git grep -n -e "^<<<<<<<" -e "^>>>>>>>"`.
5. Run `/verify` on the merged tree. Code that arrived from `DEV-BCMTOOLS` must pass the gates
   too: fix its lint or type errors in the merge commit and say so in the message.
6. Commit the merge with a message listing the conflicts and how each was resolved, then push
   your branch (only when asked).
7. `graphify update .` so the graph matches the merged code.
