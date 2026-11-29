# @p-lens/machine-linker

The machine of a catalog that a name another app wrote is likeliest to be.

```ts
const link = machineLinker(machines)
link("海物語 5", "pachinko").likeliest // a machine's id
link("海物語 5", "pachinko").nearest // the ids nearest, likeliest first, however little they are like it
```

What is given and what is learnt stand together:

- **Given**: a machine's name, its model name (型式名) — which of the two an app
  keeps is not known — and every other it goes by, are compared as they are
  written (`src/candidates`), by the pairs of characters two names share, each
  counting by how rare it is in the catalog, and by how near they are
  (`src/likeness`), without what only says its sort — スマスロ, the letter of its 型式 —
  and beside the numbers in it.
- **Learnt**: what each likeness counts for, nine numbers
  (`src/weights`).

It fetches nothing and holds nothing: the catalog is passed in. Of two specs of one machine, a name that says neither is the first as the
catalog gives them: give it the newest first.

## Fitting it again

```sh
bun run fit <catalog.json>   # what the API delivers at /api/catalog
```

writes `src/weights.ts` and says how it measures, on half the machines, what the
other half taught.
