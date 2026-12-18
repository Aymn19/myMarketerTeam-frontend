import { blocs, deballer, segments } from './texte-riche';

describe('texte riche', () => {
  it('reconnaît titres, listes, séparateurs et paragraphes', () => {
    const b = blocs('### 1. Forces\n* **Ancrage local** : proximité\n* Simplicité\n\n---\n\nTexte final\nsur deux lignes');
    expect(b.map(x => x.type)).toEqual(['titre', 'liste', 'separateur', 'paragraphe']);
    const liste = b[1] as Extract<ReturnType<typeof blocs>[number], { type: 'liste' }>;
    expect(liste.items.length).toBe(2);
    expect(liste.items[0].segments[0]).toEqual({ texte: 'Ancrage local', gras: true });
  });

  it('lit les listes numérotées et les tableaux', () => {
    const b = blocs('2. Deux\n3. Trois\n\n| A | B |\n|---|---|\n| 1 | 2 |');
    expect(b[0]).toMatchObject({ type: 'liste', ordonnee: true, debut: 2 });
    expect(b[1]).toMatchObject({ type: 'tableau' });
  });

  it('ne garde que les liens http(s) et repère les appels de note', () => {
    const s = segments('Voir [site](https://exemple.tn) [2] et [piège](javascript:alert(1))');
    expect(s.find(x => x.lien)?.lien).toBe('https://exemple.tn');
    expect(s.find(x => x.note)?.note).toBe(2);
    expect(s.some(x => x.lien?.startsWith('javascript'))).toBe(false);
  });

  it('laisse le HTML comme du texte', () => {
    const s = segments('<img src=x onerror=alert(1)>');
    expect(s).toEqual([{ texte: '<img src=x onerror=alert(1)>' }]);
  });

  it('sort le texte d’une réponse enveloppée dans du JSON', () => {
    expect(deballer('{"texte": "Bonjour **vous**"}')).toBe('Bonjour **vous**');
    expect(deballer('Bonjour')).toBe('Bonjour');
  });
});
