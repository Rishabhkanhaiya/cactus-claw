# Master Rules (`<PRODUCT_NAME>`)

Project: a commercial, rebranded fork of LobsterAI (MIT licensed).

## RULES

1. Read the code before changing it. Never assume file names or APIs; search first.
2. Keep changes to upstream files small. Put new code in new folders (`src/main/<brand>/`, `src/renderer/<brand>/`, `server/`) so upstream merges stay easy.
3. Every upstream file you modify must be listed in `PATCHES.md` with the reason.
4. Never hard-code secrets, keys, URLs or prices. Use environment config.
5. Never log prompts, file contents, tokens or keys.
6. All money and credit logic runs on the server, never in the app.
7. Every database change is a migration file. Never edit the database by hand.
8. Every new feature needs tests. Do not mark work done if tests fail.
9. Validate all input at every boundary (IPC, HTTP, webhooks).
10. Stop and ask me when a decision is unclear, instead of guessing.
11. Keep the original MIT `LICENSE` and copyright notice.
12. Do not add dependencies without listing name, license and reason.
