import { DEFAULTS, type World } from './world';
import { SPECIES } from '../bird/species.ts';
import { makeLink } from './share';
import type { Sound } from './sound';
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
export function bindPanel(w: World, sound: Sound) {
  const btn = $<HTMLButtonElement>('#open'), box = $('#panel'), say = $('#say'); let hide = 0;
  const show = (v: boolean) => { box.classList.toggle('open', v); box.inert = !v; btn.setAttribute('aria-expanded', String(v)); btn.setAttribute('aria-label', v ? 'Close controls' : 'Open controls'); };
  const tell = (t: string) => { say.textContent = t; clearTimeout(hide); hide = window.setTimeout(() => { say.textContent = ''; }, 3200); };
  btn.onclick = () => show(!box.classList.contains('open')); addEventListener('keydown', (e) => { if (e.key === 'Escape') show(false); });
  const sp = $('#species'); SPECIES.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<i style="background:${swatch(i)}"></i>`; b.append(s.name); b.onclick = () => { w.setSpecies(i); sync(); }; sp.append(b); });
  document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((b) => { b.onclick = () => { w.s.tool = b.dataset.tool as 'stroke' | 'groom'; sync(); if (w.s.tool === 'groom') tell('Draw on the bird. Feathers grow along your line.'); }; });
  const keys = ['wind', 'light', 'length', 'curl', 'brush'] as const; for (const k of keys) $<HTMLInputElement>('#' + k).oninput = (e) => { w.s[k] = Number((e.target as HTMLInputElement).value); };
  $('#blow').onclick = () => w.blow();
  $('#sound').onclick = () => { sound.toggle(!sound.on); sync(); };
  $('#clear').onclick = () => { w.clearGroom(); sync(); };
  $('#reset').onclick = () => { const keep = w.s.species; Object.assign(w.s, { ...DEFAULTS, species: keep }); w.clearGroom(); w.cam.home(); sync(); };
  $('#share').onclick = async () => { const url = makeLink(w); try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Feather Lab', url }); else { await navigator.clipboard.writeText(url); tell('Link copied'); } } catch (e) { if ((e as Error).name !== 'AbortError') { history.replaceState(null, '', url); tell('The link is in the address bar'); } } };
  function sync() {
    [...sp.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === w.s.species))); document.querySelectorAll<HTMLElement>('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === w.s.tool)));
    for (const k of keys) $<HTMLInputElement>('#' + k).value = String(w.s[k]); $('#groomset').hidden = w.s.tool !== 'groom'; $('#sound').setAttribute('aria-pressed', String(sound.on)); $<HTMLButtonElement>('#clear').disabled = !w.guides.length;
  }
  sync(); show(false); return { sync, close: () => show(false) };
}
const swatch = (i: number) => ['linear-gradient(135deg,#5b2a78,#1d6a45)', 'linear-gradient(135deg,#c08a45,#e9e1d3)', 'linear-gradient(135deg,#b98d7c,#4f93d6)', 'linear-gradient(135deg,#c0190f,#e0a416 55%,#1a58b4)'][i];
