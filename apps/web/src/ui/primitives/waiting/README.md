# waiting

When to show a sign of waiting, and when to take it down. It needs SolidJS and
nothing else, and draws nothing itself: copy the folder and bring your own sign.

A wait under 0.2 seconds goes unnoticed, so no sign is shown for one. What
happens to a sign once it is up is the place's to choose:

| pace | sign goes up after | and stays up | for |
|---|---|---|---|
| `GIVES_WAY_AT_ONCE` | 0.2 s | until the answer comes | what is read off the device itself: files, a local database |
| `STAYS_TO_BE_READ` | 0.2 s | until the answer comes, and 0.5 s at least | what goes over the network, mostly, and what the device itself may be long working out |

```tsx
import { createWait, STAYS_TO_BE_READ } from "./waiting"

const wait = createWait(() => saving(), STAYS_TO_BE_READ)

<Show when={wait().type === "shown"}>Saving…</Show>
```

`createWait` answers where the wait stands: `quiet` (waiting, nothing said
yet), `shown` (the sign is up) or `over`. Another pace is a `Pace` of your own:
`{ quietFor, shownFor }`, in milliseconds.

- `wait.ts` — what a wait is and what moves it on, as a pure function
- `pace.ts` — the two paces
- `create-wait.ts` — the timers, and the signal a screen reads
