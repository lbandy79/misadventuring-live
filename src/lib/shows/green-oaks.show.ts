/**
 * Green Oaks — Show definition.
 *
 * Roberto de Luca's retirement-home RPG (MS Edizioni, CC BY-NC-SA 4.0).
 * Everyone plays a Senior: "Former ___, retired ___ with a ___ hobby."
 * Checks are card draws from a poker deck, not dice.
 *
 * Aired November 28, 2026 at Lucky Straws. Firestore episode id:
 * `greenoaks-2026-11-28`. The audience submitted Green Oaks townsfolk (NPCs)
 * on /shows/green-oaks/join — config in src/systems/green-oaks.system.json
 * (showConfig.npcCreation). The full show is on YouTube (external recap).
 */
import type { Show } from '../types/show.types';

export const greenOaksShow: Show = {
  id: 'green-oaks',
  name: 'Green Oaks',
  themeId: 'tmp-base',
  systemId: 'green-oaks',
  enabledInteractions: ['villager-submit'],
  audienceMode: 'npc-creation',
  description:
    'Welcome to your new home. The residents of Green Oaks retirement community all had a past, and something was going on in the basement. The party played the Seniors; the deck of cards decided how badly it went.',
  era: 'past',
  accentColor: '#00698f',
  accentInk: '#ffffff',
  recap: {
    kind: 'external',
    url: 'https://www.youtube.com/watch?v=Gwi1Xvx_A_4',
    label: 'Watch the full show',
  },
  youtubeUrl: 'https://www.youtube.com/watch?v=Gwi1Xvx_A_4',
};
