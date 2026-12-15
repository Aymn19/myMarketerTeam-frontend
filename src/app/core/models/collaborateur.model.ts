export const DOMAINS = [
  'Demandes marketing','Stratégies','Contenus','Campagnes',
  'E-mails','Performances','Rapports'
] as const;
export type Domain = typeof DOMAINS[number];

export type Level = 'Aucun accès' | 'Consultation' | 'Modification';
export const LEVELS: Level[] = ['Aucun accès','Consultation','Modification'];

export type Levels = Record<Domain, Level>;

export interface Collaborateur {
  id: number;
  name: string;
  email: string;
  title: string;
  perms: string;
  active: boolean;
  levels: Levels;
}

export const TITLES = ['Responsable marketing','Analyste','Commercial','Lecteur'];

export const MODELS: Record<string, { d: string; set: Partial<Levels> }> = {
  'Responsable marketing': {
    d: 'Stratégies, Contenus, Campagnes : modification (valider, refuser, modifier).',
    set: { 'Stratégies':'Modification','Contenus':'Modification','Campagnes':'Modification' }
  },
  'Analyste': {
    d: 'Performances et Rapports : consultation uniquement.',
    set: { 'Performances':'Consultation','Rapports':'Consultation' }
  },
  'Commercial': {
    d: 'Performances : données commerciales autorisées uniquement.',
    set: { 'Performances':'Consultation' }
  },
  'Lecteur': {
    d: 'Tous les domaines : consultation uniquement, aucune décision.',
    set: Object.fromEntries(DOMAINS.map(d => [d,'Consultation'])) as Partial<Levels>
  }
};

export const makeLevels = (o: Partial<Levels> = {}): Levels =>
  Object.fromEntries(DOMAINS.map(d => [d, o[d] ?? 'Aucun accès'])) as Levels;

export const summarize = (l: Levels) => {
  const a = DOMAINS.filter(d => l[d] !== 'Aucun accès');
  return a.length ? a.join(', ') : 'Aucun accès';
};