/**
 * The room: guests make a local and hold a secret, players carry the list,
 * the GM runs it from one page. Nothing here is specific to one show; each
 * night is a JSON file the GM uploads (docs/room/README.md).
 *
 * This file is the only thing other code imports from. Data access and the
 * dealing rules live in src/lib/locals.
 */

export { GuestPage } from './components/GuestPage';
export { PlayersPage } from './components/PlayersPage';
export { GmPage } from './components/GmPage';
