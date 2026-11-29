# @p-lens/parlor-linker

The parlor of a list that a name another app wrote is likeliest to be.

```ts
const read = readerFrom(bytesOfModelBin)
const link = parlorLinker(listed, read.ok ? read.value : UNREAD)
link("タマヤ千歳").likeliest // the id of TAMAYA千歳店
link("タマヤ千歳").nearest // the ids nearest, likeliest first, however little they are like it
```

What is given and what is learnt stand together:

- **Given**: a parlor's name is compared as it is written and as it is said
  (`src/candidates`), by the pairs of characters two names share, each counting
  by how rare it is in the list, and by how near they are (`src/likeness`).
  Letters are said as the list's own names say them (`src/spelling`: TAMAYA千歳店
  also goes by タマヤ千歳店, so TAMAYA is タマヤ wherever it stands), or else as
  romaji. Kanji are read by `src/reading`: every way a name may be read laid out
  as a lattice, and the best path through it. What is left of a name beside a
  parlor's is looked for in its address.
- **Learnt**: what each likeness counts for, thirteen numbers (`src/weights`),
  and the reader's model, `model.bin`.

It fetches nothing and holds nothing: the list and the model's bytes are passed
in, and with no model names are compared as they are written.

## Fitting it again

```sh
bun run fit <parlors.jsonl> <unplaced.jsonl>   # p-lens-parlors' data
```

writes `src/weights.ts` and says how it measures: a third of the parlors teach
how chains are spelled, a third what likeness counts for, and the last third
measures both, on names miswritten, written in kana, and gone by otherwise —
each the list's own other name, hidden while it is asked of.

## Where the reader comes from

`src/reading` is [open-location-survey-kit](https://github.com/p-lens-dev/p-lens-parlors-survey)'s
`reading`, the part that reads and none of what trains it, and `model.bin` that
repository's `parlor-reading` model. A change to either is made there, and
copied again. The reader is MIT (`LICENSE-READING`); `model.bin` is made from
the EDRDG's dictionaries and others, and is CC BY-SA 4.0 (`LICENSE-MODEL`). The
rest is the app's, GPL-3.0-or-later.
