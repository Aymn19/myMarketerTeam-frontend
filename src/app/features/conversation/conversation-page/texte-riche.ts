import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { SourceWeb } from '../../../core/api/modeles';

/** Morceau de texte d'une ligne, avec sa mise en forme. */
export interface Segment {
  texte: string;
  gras?: boolean;
  italique?: boolean;
  code?: boolean;
  lien?: string;
  /** Appel de note [n] vers une source web. */
  note?: number;
}

export type Bloc =
  | { type: 'titre'; niveau: 1 | 2 | 3; segments: Segment[] }
  | { type: 'paragraphe'; lignes: Segment[][] }
  | { type: 'liste'; ordonnee: boolean; debut: number; items: { segments: Segment[]; sous: Segment[][] }[] }
  | { type: 'citation'; lignes: Segment[][] }
  | { type: 'tableau'; entete: Segment[][]; lignes: Segment[][][] }
  | { type: 'code'; texte: string }
  | { type: 'separateur' };

const PUCE = /^(\s*)[-*+•]\s+(.*)$/;
const NUMERO = /^(\s*)(\d{1,3})[.)]\s+(.*)$/;
const TITRE = /^(#{1,6})\s+(.*?)\s*#*$/;
const SEPARATEUR = /^\s*([-*_])(\s*\1){2,}\s*$/;
const LIGNE_TABLEAU = /^\s*\|.*\|\s*$/;
const FILET_TABLEAU = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
// Gras **…**, code `…`, lien [texte](http…), appel de note [n], italique *…* (jamais _ : il sert aux noms techniques).
const EN_LIGNE = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\[(\d{1,3})\]|\*(?!\s)([^*]+?)\*/g;

/** Texte en ligne → segments. Aucun HTML n'est produit : tout reste du texte. */
export function segments(ligne: string, style: Omit<Segment, 'texte'> = {}): Segment[] {
  const sortie: Segment[] = [];
  let reste = 0;
  for (const m of ligne.matchAll(EN_LIGNE)) {
    if (m.index! > reste) sortie.push({ ...style, texte: ligne.slice(reste, m.index) });
    if (m[1] !== undefined) sortie.push(...segments(m[1], { ...style, gras: true }));
    else if (m[2] !== undefined) sortie.push({ ...style, texte: m[2], code: true });
    else if (m[3] !== undefined) sortie.push({ ...style, texte: m[3], lien: m[4] });
    else if (m[5] !== undefined) sortie.push({ ...style, texte: m[5], note: Number(m[5]) });
    else if (m[6] !== undefined) sortie.push(...segments(m[6], { ...style, italique: true }));
    reste = m.index! + m[0].length;
  }
  if (reste < ligne.length) sortie.push({ ...style, texte: ligne.slice(reste) });
  return sortie;
}

function cellules(ligne: string): string[] {
  return ligne.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
}

/** Certains modèles renvoient leur réponse dans un objet JSON {"texte": "…"} : on en sort le texte. */
export function deballer(texte: string): string {
  const t = texte.trim();
  if (!t.startsWith('{"texte"')) return texte;
  try {
    const o = JSON.parse(t) as { texte?: unknown };
    return typeof o.texte === 'string' ? o.texte : texte;
  } catch {
    return texte;
  }
}

/** Markdown courant des réponses des agents → blocs à afficher. */
export function blocs(source: string): Bloc[] {
  const lignes = deballer(source).replace(/\r\n?/g, '\n').split('\n');
  const sortie: Bloc[] = [];
  let i = 0;
  while (i < lignes.length) {
    const l = lignes[i];
    if (!l.trim()) { i++; continue; }

    if (l.trim().startsWith('```')) {
      const code: string[] = [];
      i++;
      while (i < lignes.length && !lignes[i].trim().startsWith('```')) code.push(lignes[i++]);
      i++;
      sortie.push({ type: 'code', texte: code.join('\n') });
      continue;
    }
    if (SEPARATEUR.test(l)) { sortie.push({ type: 'separateur' }); i++; continue; }

    const titre = TITRE.exec(l);
    if (titre) {
      const niveau = Math.min(3, titre[1].length) as 1 | 2 | 3;
      sortie.push({ type: 'titre', niveau, segments: segments(titre[2]) });
      i++;
      continue;
    }

    if (LIGNE_TABLEAU.test(l) && i + 1 < lignes.length && FILET_TABLEAU.test(lignes[i + 1])) {
      const entete = cellules(l).map(c => segments(c));
      const corps: Segment[][][] = [];
      i += 2;
      while (i < lignes.length && LIGNE_TABLEAU.test(lignes[i])) corps.push(cellules(lignes[i++]).map(c => segments(c)));
      sortie.push({ type: 'tableau', entete, lignes: corps });
      continue;
    }

    if (PUCE.test(l) || NUMERO.test(l)) {
      const ordonnee = !PUCE.test(l);
      const debut = ordonnee ? Number(NUMERO.exec(l)![2]) : 1;
      const marge = (PUCE.exec(l) ?? NUMERO.exec(l))![1].length;
      const items: { segments: Segment[]; sous: Segment[][] }[] = [];
      while (i < lignes.length && lignes[i].trim()) {
        const p = PUCE.exec(lignes[i]);
        const n = NUMERO.exec(lignes[i]);
        const m = p ?? n;
        if (m && m[1].length <= marge) {
          if (ordonnee !== !p) break;           // une liste d'un autre type commence
          items.push({ segments: segments(p ? p[2] : n![3]), sous: [] });
        } else if (m && items.length) {
          items.at(-1)!.sous.push(segments(p ? p[2] : n![3]));
        } else if (items.length) {
          items.at(-1)!.segments.push({ texte: ' ' }, ...segments(lignes[i].trim()));
        }
        i++;
      }
      sortie.push({ type: 'liste', ordonnee, debut, items });
      continue;
    }

    if (l.trimStart().startsWith('>')) {
      const cite: Segment[][] = [];
      while (i < lignes.length && lignes[i].trimStart().startsWith('>')) cite.push(segments(lignes[i++].trimStart().replace(/^>\s?/, '')));
      sortie.push({ type: 'citation', lignes: cite });
      continue;
    }

    const para: Segment[][] = [];
    while (i < lignes.length && lignes[i].trim() && !TITRE.test(lignes[i]) && !SEPARATEUR.test(lignes[i])
      && !PUCE.test(lignes[i]) && !NUMERO.test(lignes[i]) && !lignes[i].trim().startsWith('```')
      && !(LIGNE_TABLEAU.test(lignes[i]) && FILET_TABLEAU.test(lignes[i + 1] ?? ''))) {
      para.push(segments(lignes[i++].trim()));
    }
    sortie.push({ type: 'paragraphe', lignes: para });
  }
  return sortie;
}

/**
 * Réponse d'un agent, mise en forme : titres, paragraphes, listes, tableaux, citations,
 * gras et liens. Le texte n'est jamais injecté comme HTML ; seuls les liens http(s) s'ouvrent.
 */
@Component({
  selector: 'app-texte-riche',
  template: `
    <ng-template #ligne let-segs>@for (s of segs; track $index) {@if (s.note && source(s.note); as src) {<sup><a class="note" [href]="src.url" target="_blank" rel="noopener noreferrer nofollow" [title]="src.titre">{{ s.note }}</a></sup>} @else if (s.lien) {<a [href]="s.lien" target="_blank" rel="noopener noreferrer nofollow" [class.b]="s.gras">{{ s.texte }}</a>} @else if (s.code) {<code>{{ s.texte }}</code>} @else if (s.gras && s.italique) {<strong><em>{{ s.texte }}</em></strong>} @else if (s.gras) {<strong>{{ s.texte }}</strong>} @else if (s.italique) {<em>{{ s.texte }}</em>} @else if (s.note) {<ng-container>[{{ s.texte }}]</ng-container>} @else {<ng-container>{{ s.texte }}</ng-container>}}</ng-template>

    @for (b of contenu(); track $index) {
      @switch (b.type) {
        @case ('titre') {
          @if (b.niveau === 1) { <h3 class="t1" dir="auto"><ng-container *ngTemplateOutlet="ligne; context: { $implicit: b.segments }" /></h3> }
          @else if (b.niveau === 2) { <h4 class="t2" dir="auto"><ng-container *ngTemplateOutlet="ligne; context: { $implicit: b.segments }" /></h4> }
          @else { <h5 class="t3" dir="auto"><ng-container *ngTemplateOutlet="ligne; context: { $implicit: b.segments }" /></h5> }
        }
        @case ('paragraphe') {
          <p dir="auto">@for (l of b.lignes; track $index) {@if (!$first) {<br>}<ng-container *ngTemplateOutlet="ligne; context: { $implicit: l }" />}</p>
        }
        @case ('liste') {
          @if (b.ordonnee) {
            <ol [attr.start]="b.debut" dir="auto">
              @for (it of b.items; track $index) {
                <li><ng-container *ngTemplateOutlet="ligne; context: { $implicit: it.segments }" />
                  @if (it.sous.length) { <ul>@for (s of it.sous; track $index) { <li><ng-container *ngTemplateOutlet="ligne; context: { $implicit: s }" /></li> }</ul> }
                </li>
              }
            </ol>
          } @else {
            <ul dir="auto">
              @for (it of b.items; track $index) {
                <li><ng-container *ngTemplateOutlet="ligne; context: { $implicit: it.segments }" />
                  @if (it.sous.length) { <ul>@for (s of it.sous; track $index) { <li><ng-container *ngTemplateOutlet="ligne; context: { $implicit: s }" /></li> }</ul> }
                </li>
              }
            </ul>
          }
        }
        @case ('citation') {
          <blockquote dir="auto">@for (l of b.lignes; track $index) {@if (!$first) {<br>}<ng-container *ngTemplateOutlet="ligne; context: { $implicit: l }" />}</blockquote>
        }
        @case ('tableau') {
          <div class="table-wrap">
            <table>
              <thead><tr>@for (c of b.entete; track $index) { <th scope="col" dir="auto"><ng-container *ngTemplateOutlet="ligne; context: { $implicit: c }" /></th> }</tr></thead>
              <tbody>
                @for (r of b.lignes; track $index) {
                  <tr>@for (c of r; track $index) { <td dir="auto"><ng-container *ngTemplateOutlet="ligne; context: { $implicit: c }" /></td> }</tr>
                }
              </tbody>
            </table>
          </div>
        }
        @case ('code') { <pre><code>{{ b.texte }}</code></pre> }
        @case ('separateur') { <hr> }
      }
    }
  `,
  imports: [NgTemplateOutlet],
  styleUrl: './texte-riche.scss',
})
export class TexteRiche {
  texte = input.required<string>();
  sources = input<SourceWeb[]>([]);

  contenu = computed(() => blocs(this.texte()));

  source(n: number) {
    const s = this.sources().find(x => x.numero === n);
    return s && /^https?:\/\//i.test(s.url) ? s : null;
  }
}
