/**
 * Checks the one line a guest can write to a player. Nobody approves it, so
 * it is checked on the guest's phone and again on the player's.
 *
 * bad-words matches whole words only, so common ways round it (f u c k,
 * fuuuck, f*ck, fück, sh1t) are undone first. It can't judge meaning: a cruel
 * line in clean words gets through, which is why the player reads it first
 * and can hide it.
 */

import { Filter } from 'bad-words';

const filter = new Filter({
  list: ['mierda', 'pendejo', 'pendeja', 'cabron', 'coño', 'cono', 'verga', 'chinga', 'chingada', 'joder', 'puto', 'kys'],
});
// Mild enough for a room of people playing villagers in a bar.
filter.removeWords('hell', 'damn', 'butt', 'crap', 'go to hell');

const LINK = /https?:|www\.|\b[a-z0-9-]+\.(com|net|org|io|gg|co|me|tv|xyz|info|link|app|us)\b/i;
const HANDLE = /@\w{2,}/;
const THREAT = /\b(kill|hang|cut) (yo)?ur ?self\b|\bneck yourself\b/i;
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' };

const swears = (text: string) => filter.isProfane(text);
const phoneNumber = (text: string) => (text.match(/\d/g) ?? []).length >= 7;

function variants(text: string): string[] {
  const plain = text.normalize('NFKD').replace(/[\u0300-\u036f\u200b-\u200d\ufeff]/g, '').toLowerCase();
  // Only inside a word, so "No!" doesn't become "Noi".
  // (No lookbehind here: iPhones before iOS 16.4 can't load a page that has one.)
  const letters = plain
    .replace(/[013457@$!](?=[a-z])/g, (c) => LEET[c])
    .replace(/([a-z])([013457@$])(?![a-z0-9])/g, (_, before: string, c: string) => before + LEET[c]);
  // "f u c k" and "f.u.c.k" back into one word. Two single letters aren't enough.
  const joined = letters.replace(/\b[a-z](?:[\s._*-]+[a-z]\b){2,}/g, (run) => run.replace(/[^a-z]/g, ''));
  const solid = joined.replace(/([a-z])[._*#-]+(?=[a-z])/g, '$1');
  return [plain, letters, joined, solid, solid.replace(/v/g, 'u')].flatMap((v) => [
    v,
    v.replace(/([a-z])\1{2,}/g, '$1'),
    v.replace(/([a-z])\1{2,}/g, '$1$1'),
    // "fuuck". Whole words only change if a letter other than a common double is repeated.
    v.replace(/([aiuhkv])\1+/g, '$1'),
  ]);
}

/** f*ck, sh#t: one symbol standing in for a vowel. */
function starred(text: string): boolean {
  const words = text.toLowerCase().match(/[a-z]+[*#%&]+[a-z]*/g) ?? [];
  return words.some((w) => [...'aeiou'].some((vowel) => swears(w.replace(/[*#%&]+/, vowel))));
}

/** True when a guest's line shouldn't be sent, or shown. */
export function isBlocked(line: string): boolean {
  if (LINK.test(line) || HANDLE.test(line) || THREAT.test(line) || phoneNumber(line)) return true;
  return starred(line) || variants(line).some(swears);
}
