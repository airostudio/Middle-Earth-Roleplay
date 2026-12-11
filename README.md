# Middle-earth Role Playing — AI Gamemaster

A browser game for **Middle-earth Role Playing (MERP) 2nd Edition** with an AI Gamemaster. A deterministic
rules engine resolves dice, tables, combat, maneuvers, spells and experience. The AI GM narrates and adjudicates
in a personality you choose (Strictness, Patience, Humor, Lethality, Improvisation, Fairness), but it can never
change what the engine decided.

Status: early development. See [`merp-ai-gm/FEATURES.md`](merp-ai-gm/FEATURES.md) for what works and
[`merp-ai-gm/CHANGELOG.md`](merp-ai-gm/CHANGELOG.md) for history.

## Run it

Requires Node.js 22 or newer.

```bash
cd merp-ai-gm
npm install
npm run dev      # http://127.0.0.1:5173
npm run check    # typecheck + lint + tests
```

## Layout

| Path | What |
|---|---|
| `merp-ai-gm/engine/` | Deterministic MERP rules engine (pure TypeScript) |
| `merp-ai-gm/gm-controller/` | GM personality → narration directives |
| `merp-ai-gm/ui/` | React app |
| `merp-ai-gm/api/` | Vercel Functions (server side) |
| `merp-ai-gm/data/` | Rules tables as JSON (transcribed from the rulebooks; mostly TODO) |
| `merp-ai-gm/CLAUDE.md` | Architecture, rules and conventions for contributors and coding agents |

## Rules data

Table data must be transcribed from the MERP 2nd Edition rulebook and *Creatures of Middle-earth*. It is never
invented. Most tables currently hold their schema only; see [`merp-ai-gm/data/README.md`](merp-ai-gm/data/README.md).
