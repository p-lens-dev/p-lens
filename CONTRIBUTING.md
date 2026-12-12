# Contributing

> **日本語版が原本です。** [CONTRIBUTING.ja.md](CONTRIBUTING.ja.md) is the original; this English text is a translation, and where the two differ the Japanese holds.

Pull requests and issues are both welcome.

## Before you start

- For a large change, open an issue to talk it over first. A small fix can go
  straight to a pull request.
- This repository is published from a separate development tree. A pull
  request is taken into that tree with your name kept in `Co-authored-by:`,
  and goes out with the next release. The pull request itself is therefore
  closed, not merged.

## Running it

```sh
bun install
bun run dev      # http://localhost:8136
bun run check    # type checks
bun run test     # tests (the Rust toolchain is used too)
```

## Please keep to these

Keep to these, and the rest we will tidy up together in review.

- A failure is returned as a `Result`, never thrown; an unexpected one too,
  as a failure of its own.
- Colours come from the tokens in `ui/theme/theme.css`; a component never
  writes a colour value itself.
- Pachinko and pachislot screens share no components.
- Nothing branches on a machine's name (`if machine_name == …`).
- No entry the app writes raises `資産:現金` (cash).

The design as a whole is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Integrations

Build a tool that works with P-Lens in a repository of its own. For tallies, a book
is an hledger journal, so reading and writing that is how to work with them.
The journal also holds figures only a play's log could give (today, the spin
rate, for one). If there is other data you would like it to hold, please open
an issue.

## Licence

A contribution is offered under the licence of the package its files belong
to: GPL-3.0-or-later for the app, MIT for `packages/solid-gathering-shell`.
