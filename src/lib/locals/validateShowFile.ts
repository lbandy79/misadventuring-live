/**
 * Checks an uploaded show file and says what's wrong in words the GM can
 * act on. Returns the cleaned file only when there are no problems.
 */

import { carriesClue, isTied } from './dealing';
import {
  LOCAL_LIMITS,
  type LocalsApproach,
  type LocalsClue,
  type LocalsMoment,
  type LocalsSecret,
  type LocalsShow,
  type ShowFile,
} from './types';

export type ValidatedShowFile = { file: ShowFile; problems: [] } | { file: null; problems: string[] };

const HEX = /^#[0-9a-f]{6}$/i;
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export function validateShowFile(raw: unknown): ValidatedShowFile {
  const problems: string[] = [];

  const text = (obj: Record<string, unknown>, key: string, where: string, max: number): string => {
    const value = obj[key];
    if (typeof value !== 'string' || !value.trim()) {
      problems.push(`${where}: "${key}" is missing.`);
      return '';
    }
    if (value.trim().length > max) problems.push(`${where}: "${key}" is over ${max} characters.`);
    return value.trim();
  };
  const optional = (obj: Record<string, unknown>, key: string, where: string): string | undefined => {
    const value = obj[key];
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value !== 'string') {
      problems.push(`${where}: "${key}" should be text.`);
      return undefined;
    }
    return value.trim();
  };
  const list = (value: unknown, where: string): Record<string, unknown>[] => {
    if (!Array.isArray(value)) {
      problems.push(`${where} should be a list.`);
      return [];
    }
    return value.filter((item, i) => {
      if (isObject(item)) return true;
      problems.push(`${where}, item ${i + 1}: should be an object.`);
      return false;
    });
  };
  const texts = (value: unknown, where: string, max: number): string[] => {
    if (!Array.isArray(value) || value.length === 0) {
      problems.push(`${where} needs at least one entry.`);
      return [];
    }
    const out: string[] = [];
    value.forEach((v, i) => {
      if (typeof v !== 'string' || !v.trim()) problems.push(`${where}, item ${i + 1}: should be text.`);
      else if (v.trim().length > max) problems.push(`${where}: "${v}" is over ${max} characters.`);
      else out.push(v.trim());
    });
    noRepeats(out.map((v) => v.toLowerCase()), where);
    return out;
  };
  const noRepeats = (ids: string[], where: string) => {
    const repeats = new Set(ids.filter((id, i) => id && ids.indexOf(id) !== i));
    repeats.forEach((id) => problems.push(`${where}: "${id}" is there twice.`));
  };

  if (!isObject(raw) || !isObject(raw.show) || !isObject(raw.deck)) {
    return { file: null, problems: ['The file needs a "show" part and a "deck" part.'] };
  }

  const s = raw.show;
  const show: LocalsShow = {
    showName: text(s, 'showName', 'show', 80),
    title: text(s, 'title', 'show', 80),
    intro: text(s, 'intro', 'show', 400),
    rule: text(s, 'rule', 'show', 240),
    species: texts(s.species, 'show.species', LOCAL_LIMITS.species),
    jobs: texts(s.jobs, 'show.jobs', LOCAL_LIMITS.job),
    wants: texts(s.wants, 'show.wants', LOCAL_LIMITS.want),
  };
  for (const key of ['accent', 'accentInk'] as const) {
    const value = optional(s, key, 'show');
    if (value === undefined) continue;
    if (HEX.test(value)) show[key] = value;
    else problems.push(`show: "${key}" should look like #a1b2c3.`);
  }

  if (s.players !== undefined) show.players = texts(s.players, 'show.players', LOCAL_LIMITS.name);
  if (s.approaches !== undefined) {
    const outcome = (value: unknown, where: string) => {
      const o = isObject(value) ? value : {};
      return { note: text(o, 'note', where, 160), replies: texts(o.replies, `${where} replies`, LOCAL_LIMITS.line) };
    };
    show.approaches = list(s.approaches, 'show.approaches').map((a, i): LocalsApproach => {
      const where = `approach ${typeof a.id === 'string' && a.id ? a.id : `#${i + 1}`}`;
      const fails = isObject(a.fails) ? a.fails : {};
      if (fails.shuts !== undefined && typeof fails.shuts !== 'boolean') {
        problems.push(`${where} fails: "shuts" should be true or false.`);
      }
      return {
        id: text(a, 'id', where, 40),
        label: text(a, 'label', where, 40),
        doing: text(a, 'doing', where, 80),
        works: outcome(a.works, `${where} works`),
        fails: { ...outcome(a.fails, `${where} fails`), shuts: fails.shuts === true },
      };
    });
    noRepeats(show.approaches.map((a) => a.id), 'show.approaches');
    if (show.approaches.length > 0 && !show.players) {
      problems.push('show: "approaches" needs a "players" list too, so guests can see who is asking.');
    }
  }

  const d = raw.deck;
  const clues: LocalsClue[] = list(d.clues, 'deck.clues').map((c, i) => ({
    id: text(c, 'id', `clue ${i + 1}`, 40),
    label: text(c, 'label', `clue ${i + 1}`, 80),
  }));
  noRepeats(clues.map((c) => c.id), 'deck.clues');

  const lower = (values: string[]) => values.map((v) => v.toLowerCase());
  const secrets: LocalsSecret[] = list(d.secrets, 'deck.secrets').map((raws, i) => {
    // People number their cards; accept 4 as well as "4".
    const r = typeof raws.id === 'number' ? { ...raws, id: String(raws.id) } : raws;
    const where = `secret ${typeof r.id === 'string' && r.id ? r.id : `#${i + 1}`}`;
    const secret: LocalsSecret = {
      id: text(r, 'id', where, 20),
      text: text(r, 'text', where, 400),
      isTrue: r.isTrue === true,
    };
    if (typeof r.isTrue !== 'boolean') problems.push(`${where}: "isTrue" should be true or false.`);
    const clue = optional(r, 'clue', where);
    const job = optional(r, 'job', where);
    const want = optional(r, 'want', where);
    if (clue) {
      secret.clue = clue;
      if (!clues.some((c) => c.id === clue)) problems.push(`${where}: no clue is called "${clue}".`);
    }
    if (job) {
      secret.job = job;
      if (!lower(show.jobs).includes(job.toLowerCase())) problems.push(`${where}: "${job}" isn't in the job list.`);
    }
    if (want) {
      secret.want = want;
      if (!lower(show.wants).includes(want.toLowerCase())) problems.push(`${where}: "${want}" isn't in the want list.`);
    }
    return secret;
  });
  noRepeats(secrets.map((x) => x.id), 'deck.secrets');
  if (!secrets.some((x) => !isTied(x))) {
    problems.push('deck.secrets needs at least one secret with no job or want, so it can go to anyone.');
  }
  for (const c of clues) {
    if (c.id && !secrets.some((x) => carriesClue(x) && x.clue === c.id && !isTied(x))) {
      problems.push(`clue "${c.id}": needs a true secret with no job or want, or a small room could miss it.`);
    }
  }

  const moments: LocalsMoment[] = list(d.moments ?? [], 'deck.moments').map((m, i) => {
    const where = `moment ${i + 1}`;
    return {
      id: text(m, 'id', where, 40),
      label: text(m, 'label', where, 60),
      title: text(m, 'title', where, 80),
      pieces: texts(m.pieces, `${where} pieces`, 200),
    };
  });
  noRepeats(moments.map((m) => m.id), 'deck.moments');

  if (problems.length > 0) return { file: null, problems };
  return { file: { show, deck: { clues, secrets, moments } }, problems: [] };
}
