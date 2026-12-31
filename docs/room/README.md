# The room: running a night

Guests make a local on their phone and get one secret. Players carry the list of who is in the room. The GM runs it from one page. A new show is a new JSON file, never new code.

**This repo is public.** Never commit a real show file: it holds the secrets. `example-show.json` is a made-up one for testing.

## Pages

Pick an id for the night that starts with `room-`, such as `room-2027-05-01`. Lowercase letters, numbers and dashes.

| Page | Who |
|---|---|
| `/room/<id>` | guests, from the QR code (`/join` forwards here) |
| `/room/<id>/players` | cast, signed in with an email in `config/cast` |
| `/room/<id>/gm` | GM, signed in as an admin |

Every id is its own room. To rehearse, upload the same file at another id, such as `room-rehearsal`.

## Before the show

1. Open the GM page and upload the show file. It lists anything wrong in plain words, and uploads nothing until it is fixed.
2. Tap **Print paper cards**. Cards are numbered by secret id.
3. Check that every player can open the players' page.
4. On show day, tap **Point the QR code here**, then scan the printed QR with a phone that isn't yours.

## During the show

1. **Doors: Open.** New locals wait for you. Write-ins are flagged and come first. **Let in** puts them on the list and deals their secret. **Send back** returns the form to the guest.
2. **Players' list: Open** when the story starts.
3. When a clue comes true on stage, tap it. Only the phones holding it are told.
4. **Asking by phone: Open** lets players work on locals. Close it when the stage needs every eye. The switch only shows when the show file has approaches.
5. The big moment takes two taps. It fills every phone for 10 seconds.
6. Close the doors when you have enough people. Anyone sent back can still finish.

**Asking by phone.** A player taps a name and an approach, then says the name out loud. They roll a real die and tap **It worked** or **It failed**. The guest taps a ready-made reply that fits, or writes one short line. If it worked, the secret opens on that player's phone and nobody else's. The GM does nothing. **Who's been asked** has a reset for when a player's phone dies mid-ask.

A written line skips the GM. It goes to the one player who asked, after a word filter (`src/lib/locals/cleanLine.ts`) on both phones. The filter can't judge meaning, so the player can hide a line, and that guest gets only ready-made replies from then on.

**No phone:** add them under **Guest without a phone**. It tells you which paper card to hand over.

**Wifi down:** phones that already loaded keep showing their card while the page stays open. Everyone else gets a paper card, and names are read off the cards. Tell phones what they need to know out loud.

Phones don't buzz: iPhones can't vibrate from a web page. Say "check your phones".

## The show file

See `example-show.json`. `show` is what guests may read. `deck` is for the GM only.

- `show`: `showName`, `title`, `intro`, `rule`, `species`, `jobs`, `wants`, and optional `accent` and `accentInk` as hex. Check that text in `accentInk` is readable on `accent` (4.5:1).
- `show.players` and `show.approaches` (optional, both or neither): the player characters, and the ways to work on a local. Each approach has `id`, `label` (the player's button), `doing` (finishes "Ben is ..." on the guest's phone), and `works` and `fails`, each with a `note` for the player and a list of `replies` for the guest. `"shuts": true` under `fails` means that local is done with the whole crew. Without approaches, players ask out loud.
- `deck.clues`: `id` and `label`. Only the GM sees the label.
- `deck.secrets`: `id` (the card number), `text`, `isTrue`, and optionally:
  - `clue`: which clue it carries.
  - `job` or `want`: goes only to the first guest who picks that exact dropdown answer.
- `deck.moments`: `id`, `label` (the GM's button), `title`, and `pieces`. Each phone sees one piece.

Write-in is added to the job and want dropdowns for you.

How secrets are dealt (`src/lib/locals/dealing.ts`): a secret tied to the guest's job or want first, then the clue with the fewest holders until all are out, then a mix of false secrets and more copies, then the rest, then repeats.

## Staying inside Firebase's free plan

The free plan allows 50,000 reads and 20,000 writes a day, shared by the live site and every preview. It resets around midnight Pacific.

Estimated for a full night, not measured: about 200 reads and 20 writes a guest. That counts 4 players, 2 GM devices, 2 asks per local, and everyone reloading 5 times.

| Guests | Reads | Writes |
|---|---|---|
| 40 | 8,000 | 800 |
| 100 | 20,000 | 2,000 |

Most reads come from the players' and GM's phones, which follow every local. More of those cost more than more guests do.

## Changing it

- Rules live in `firestore.rules` and only work once deployed (`firebase deploy --only firestore:rules`). Previews use the same database as the live site.
- Tests: `npx vitest run src/lib/locals` and `npm run test:rules`.
