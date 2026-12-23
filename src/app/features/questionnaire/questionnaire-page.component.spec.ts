import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { Api } from '../../core/api/api';
import { EtatAccueil, QuestionAccueil } from '../../core/api/modeles';
import { Session } from '../../core/api/session';
import { QuestionnairePageComponent } from './questionnaire-page.component';

const QUESTION: QuestionAccueil = {
  cle: 'cible', intitule: 'Qui sont vos clients ?', aide: null, utilite: 'Choisir les mots qui touchent les clients',
  type_reponse: 'texte', choix: [], bloquante: true, je_ne_sais_pas: true, tentatives: 0, statut: 'ouverte',
  relance: null, reponse: null, origine: 'statique',
};

function etat(partiel: Partial<EtatAccueil>): EtatAccueil {
  return {
    etat: 'questions_statiques', intervenant: { prenom: 'Léo', titre: 'Superviseur marketing', couleur: '#7A3BFF' },
    avertissement: '', certification: { texte: 'Je certifie…', version: 'v1', certifiee: true },
    types_disponibles: [], types: [], type_principal: null, local: null, coherence: null, connu: [],
    question: null, questions: [], maximum_questions: 15, en_attente_modele: false, exigences_images: {}, images: [],
    catalogue: [], resume: null, corrections: [], raisons_blocage: [], valide: false, ...partiel,
  };
}

function refus(code: string, message: string) {
  return new HttpErrorResponse({ status: 400, error: { erreur: { code, message } } });
}

describe('QuestionnairePageComponent', () => {
  let api: Record<'get' | 'post' | 'put' | 'supprimer', ReturnType<typeof vi.fn>>;
  let permissions: string[];

  async function ouvrir(initial: EtatAccueil) {
    api.get.mockResolvedValue(initial);
    const fixture = TestBed.createComponent(QuestionnairePageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const texte = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent ?? '';

  beforeEach(() => {
    vi.useRealTimers();
    permissions = ['entreprise:modifier'];
    api = { get: vi.fn(), post: vi.fn(), put: vi.fn(), supprimer: vi.fn().mockResolvedValue(undefined) };
    TestBed.configureTestingModule({
      imports: [QuestionnairePageComponent],
      providers: [
        provideRouter([]),
        { provide: Api, useValue: api },
        { provide: Session, useValue: {
          profil: () => ({ permissions }), accueilValide: signal(false), fermer: vi.fn().mockResolvedValue(undefined),
        } },
      ],
    });
  });

  it('commence par la certification, avec la version donnée par le serveur', async () => {
    const f = await ouvrir(etat({ etat: 'certification', certification: { texte: 'Je certifie…', version: 'v7', certifiee: false } }));
    expect(texte(f)).toContain('Présentez votre entreprise à votre équipe');
    api.post.mockResolvedValue(etat({ question: QUESTION }));
    f.componentInstance.certifie = true;
    await f.componentInstance.commencer(f.componentInstance.etat()!);
    expect(api.post).toHaveBeenCalledWith('/accueil/certification', { accepte: true, version: 'v7' });
    expect(f.componentInstance.etat()!.question?.cle).toBe('cible');
  });

  it('certification périmée : recharge le texte et demande de cocher à nouveau', async () => {
    const f = await ouvrir(etat({ etat: 'certification' }));
    api.post.mockRejectedValue(refus('certification_perimee', 'Le texte a changé'));
    api.get.mockResolvedValue(etat({ etat: 'certification', certification: { texte: 'Nouveau texte', version: 'v2', certifiee: false } }));
    f.componentInstance.certifie = true;
    await f.componentInstance.commencer(f.componentInstance.etat()!);
    f.detectChanges();
    expect(f.componentInstance.certifie).toBe(false);
    expect(texte(f)).toContain('Le texte de la certification a changé : relisez-le.');
    expect(texte(f)).toContain('Nouveau texte');
  });

  it('affiche la question, son utilité, la progression, et envoie la réponse sans espaces autour', async () => {
    const f = await ouvrir(etat({ question: QUESTION, questions: [{ ...QUESTION, cle: 'description' }, QUESTION] }));
    expect(texte(f)).toContain('Qui sont vos clients ?');
    expect(texte(f)).toContain('À quoi ça sert : Choisir les mots qui touchent les clients');
    expect(texte(f)).toContain('Question 2 sur 15 au plus');
    expect(texte(f)).toContain('Obligatoire');
    api.post.mockResolvedValue(etat({}));
    f.componentInstance.texte = '  Des familles  ';
    await f.componentInstance.envoyerQuestion(QUESTION);
    expect(api.post).toHaveBeenCalledWith('/accueil/reponses/cible', { reponse: 'Des familles' });
  });

  it('« Je ne sais pas » est envoyé comme tel', async () => {
    const f = await ouvrir(etat({ question: QUESTION }));
    api.post.mockResolvedValue(etat({}));
    await f.componentInstance.jeNeSaisPas(QUESTION);
    expect(api.post).toHaveBeenCalledWith('/accueil/reponses/cible', { je_ne_sais_pas: true });
  });

  it('montre la relance de Léo comme un dialogue, avec les choix et « Autre »', async () => {
    const q: QuestionAccueil = { ...QUESTION, tentatives: 2, reponse: 'Des gens',
      relance: { tentative: 3, manque: 'Il manque l’âge.', exemple: 'Femmes de 25 à 45 ans', choix: ['Familles', 'Étudiants'], autre: true } };
    const f = await ouvrir(etat({ question: q }));
    expect(texte(f)).toContain('Des gens');
    expect(texte(f)).toContain('Il manque l’âge.');
    expect(texte(f)).toContain('Exemple : Femmes de 25 à 45 ans');
    expect(texte(f)).toContain('Essai 3 sur 3');
    expect(texte(f)).toContain('Autre réponse');
    api.post.mockResolvedValue(etat({}));
    f.componentInstance.choisir('Étudiants');
    await f.componentInstance.envoyerQuestion(q);
    expect(api.post).toHaveBeenCalledWith('/accueil/reponses/cible', { reponse: 'Étudiants' });
  });

  it('types d’activité : envoie les types cochés et le principal', async () => {
    const q: QuestionAccueil = { ...QUESTION, cle: 'types_activite', type_reponse: 'types' };
    const f = await ouvrir(etat({ question: q, types_disponibles: [
      { code: 'produit_physique', libelle: 'Produit physique', exemples: 'Boutique' },
      { code: 'service_physique', libelle: 'Service physique', exemples: 'Salon' },
    ] }));
    const c = f.componentInstance;
    c.basculerType('produit_physique');
    expect(c.principal()).toBe('produit_physique');
    c.basculerType('service_physique');
    c.principal.set('service_physique');
    api.post.mockResolvedValue(etat({}));
    await c.envoyerQuestion(q);
    expect(api.post).toHaveBeenCalledWith('/accueil/reponses/types_activite',
      { reponse: { types: ['produit_physique', 'service_physique'], principal: 'service_physique' } });
  });

  it('catalogue : refuse une ligne sans nom, puis place l’erreur du serveur sur sa ligne', async () => {
    const q: QuestionAccueil = { ...QUESTION, cle: 'catalogue', type_reponse: 'catalogue' };
    const f = await ouvrir(etat({ question: q, types: ['produit_physique'] }));
    const c = f.componentInstance;
    expect(c.lignes()[0].nature).toBe('produit');
    await c.envoyerCatalogue(q);
    expect(api.post).not.toHaveBeenCalled();
    expect(c.erreursLignes()[0]).toBe('Ligne 1 : le nom est obligatoire');

    c.majLigne(0, { nom: 'Caftan', prix: '120' });
    c.ajouterLigne(c.etat()!);
    c.majLigne(1, { nom: 'Robe', prix: 'abc' });
    api.post.mockRejectedValue(refus('ligne_invalide', 'Ligne 2 : prix illisible'));
    await c.envoyerCatalogue(q);
    expect(api.post).toHaveBeenCalledWith('/accueil/reponses/catalogue', { reponse: [
      { nature: 'produit', nom: 'Caftan', categorie: null, description: null, prix: '120', unite: null, disponible: true },
      { nature: 'produit', nom: 'Robe', categorie: null, description: null, prix: 'abc', unite: null, disponible: true },
    ] });
    expect(c.erreursLignes()).toEqual({ 1: 'Ligne 2 : prix illisible' });
  });

  it('« Ce que nous savons déjà » : refuse une valeur vide, enregistre sinon', async () => {
    const f = await ouvrir(etat({ question: QUESTION, connu: [
      { cle: 'secteur', libelle: 'Secteur', valeur: 'Mode', texte: 'Mode', source: 'inscription', statut: 'validee', date: null },
    ] }));
    const c = f.componentInstance;
    expect(texte(f)).toContain('Ce que nous savons déjà');
    c.editer(c.etat()!.connu[0]);
    c.valeurEditee = '  ';
    await c.corrigerConnu('secteur');
    expect(c.erreurConnu()).toBe('La valeur ne peut pas être vide.');
    expect(api.put).not.toHaveBeenCalled();
    c.valeurEditee = 'Prêt-à-porter';
    api.put.mockResolvedValue(etat({ question: QUESTION }));
    await c.corrigerConnu('secteur');
    expect(api.put).toHaveBeenCalledWith('/accueil/connu/secteur', { valeur: 'Prêt-à-porter' });
    expect(c.enEdition()).toBeNull();
  });

  it('« Ce que nous savons déjà » : libellés des types, majuscule, repli au-delà de cinq', async () => {
    const el = (cle: string, libelle: string, t: string) =>
      ({ cle, libelle, valeur: t, texte: t, source: 'inscription', statut: 'validee', date: null });
    const f = await ouvrir(etat({ question: QUESTION,
      types_disponibles: [{ code: 'service_en_ligne', libelle: 'Service en ligne', exemples: '' },
        { code: 'boutique', libelle: 'Boutique', exemples: '' }],
      types: ['service_en_ligne', 'boutique'], type_principal: 'service_en_ligne',
      connu: [el('activite', 'Activité', 'cours en ligne'), el('pays', 'Pays', 'TN'), el('email', 'E-mail', 'a@b.fr'),
        el('ville', 'Ville', 'Tunis'), el('telephone', 'Téléphone', '+216'),
        el('types_activite', "Types d'activité", 'types : service_en_ligne, principal : service_en_ligne'),
        el('local', 'Local', 'non')] }));
    const c = f.componentInstance;
    const e = c.etat()!;
    expect(c.texteConnu(e, e.connu[0])).toBe('Cours en ligne');
    expect(c.texteConnu(e, e.connu[2])).toBe('a@b.fr');
    expect(c.texteConnu(e, e.connu[5])).toBe('Service en ligne (principal), Boutique');
    expect(texte(f)).toContain('7 informations');
    expect(f.nativeElement.querySelectorAll('.ligne-connu').length).toBe(5);
    expect(texte(f)).not.toContain('service_en_ligne');
    const deplier = f.nativeElement.querySelector('.deplier') as HTMLButtonElement;
    expect(deplier.textContent).toContain('Voir 2 de plus');
    deplier.click();
    f.detectChanges();
    expect(f.nativeElement.querySelectorAll('.ligne-connu').length).toBe(7);
    expect(texte(f)).toContain('Service en ligne (principal), Boutique');
    expect(deplier.getAttribute('aria-expanded')).toBe('true');
  });

  it('photos : contrôle le format et le poids avant l’envoi', async () => {
    const f = await ouvrir(etat({ etat: 'images',
      exigences_images: { produit: { minimum: 1, retenues: 0, en_attente: 0, manquantes: 1 } } }));
    const c = f.componentInstance;
    expect(texte(f)).toContain('Vos produits');
    expect(texte(f)).toContain('0 retenue sur 1 demandée');
    await c.deposer('produit', new File(['x'], 'a.gif', { type: 'image/gif' }));
    expect(c.erreursPhotos()['produit']).toBe('Choisissez une photo JPG ou PNG.');
    const lourde = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    Object.defineProperty(lourde, 'size', { value: 11 * 1024 * 1024 });
    await c.deposer('produit', lourde);
    expect(c.erreursPhotos()['produit']).toBe('Photo trop lourde : 10 Mo au plus.');
    expect(api.put).not.toHaveBeenCalled();
    const bonne = new File(['x'], 'a.png', { type: 'image/png' });
    api.put.mockRejectedValue(refus('photo_trop_petite', 'Photo trop petite : 800 × 600 pixels au moins.'));
    await c.deposer('produit', bonne);
    expect(api.put).toHaveBeenCalledWith('/accueil/images/produit', bonne);
    expect(c.erreursPhotos()['produit']).toBe('Photo trop petite : 800 × 600 pixels au moins.');
  });

  it('résumé : affiche la fiche, bloque la validation tant qu’il reste des raisons', async () => {
    const f = await ouvrir(etat({ etat: 'synthese', raisons_blocage: ['Photo des produits manquante'],
      resume: { texte: 'Résumé', modele: 'technique', structure: {
        synthese: ['Une boutique de caftans à Tunis.'],
        fiche: [{ element: 'Nom', valeur: 'Atelier', statut: 'validee' }, { element: 'Canaux actuels', valeur: null, statut: 'inconnue' },
          { element: 'Ton de communication', valeur: 'Chaleureux', statut: 'incomplete' }],
        a_confirmer: ['Les horaires'] } } }));
    const t = texte(f);
    expect(t).toContain('Voici ce que j\'ai compris de votre entreprise');
    expect(t).toContain('Une boutique de caftans à Tunis.');
    expect(t).toContain('Non renseigné');
    expect(t).toContain('à confirmer');
    expect(t).toContain('Les horaires');
    expect(t).toContain('Le résumé ne peut pas encore être validé');
    expect(t).not.toContain('technique');
    const valider = [...f.nativeElement.querySelectorAll('button')].find((b: HTMLButtonElement) => b.textContent?.includes('Valider le résumé')) as HTMLButtonElement;
    expect(valider.disabled).toBe(true);
  });

  it('valide le résumé puis montre l’écran de fin', async () => {
    const f = await ouvrir(etat({ etat: 'synthese', resume: { texte: 'Résumé', modele: null } }));
    api.post.mockResolvedValue(etat({ etat: 'valide', valide: true }));
    await f.componentInstance.valider();
    f.detectChanges();
    expect(api.post).toHaveBeenCalledWith('/accueil/validation');
    expect(TestBed.inject(Session).accueilValide()).toBe(true);
    expect(texte(f)).toContain('Votre équipe connaît maintenant votre entreprise');
  });

  it('corrections : envoie les points cochés et le texte, puis reste sur le questionnaire', async () => {
    const f = await ouvrir(etat({ etat: 'synthese', resume: { texte: 'Résumé', modele: null },
      questions: [{ ...QUESTION, statut: 'repondue' }],
      connu: [{ cle: 'cible', libelle: 'Clients', valeur: 'x', texte: 'x', source: 'questionnaire', statut: 'validee', date: null }] }));
    const c = f.componentInstance;
    c.ouvrirCorrections();
    f.detectChanges();
    expect(texte(f)).toContain('Que faut-il corriger ?');
    expect(c.points()).toEqual([{ cle: 'cible', libelle: 'Clients' }]);
    await c.corriger();
    expect(c.error()).toContain('Choisissez les points');
    c.basculerCorrection('cible');
    c.texteCorrection = ' La zone est fausse ';
    api.post.mockResolvedValue(etat({ etat: 'synthese', corrections: ['cible'], question: QUESTION }));
    await c.corriger();
    f.detectChanges();
    expect(api.post).toHaveBeenCalledWith('/accueil/corrections', { cles: ['cible'], texte: 'La zone est fausse' });
    expect(c.ecran()).toBe('question');
    expect(texte(f)).toContain('Ouvrir la conversation');
  });

  it('accueil suspendu : propose de reprendre', async () => {
    const f = await ouvrir(etat({ etat: 'suspendu', question: QUESTION }));
    expect(texte(f)).toContain('Faisons une pause');
    api.post.mockResolvedValue(etat({ question: QUESTION }));
    await f.componentInstance.reprendre();
    expect(api.post).toHaveBeenCalledWith('/accueil/reprise');
  });

  it('collaborateur : écran d’attente, jamais les questions', async () => {
    permissions = ['agents:lire'];
    const f = await ouvrir(etat({ question: QUESTION }));
    expect(texte(f)).toContain('Votre administrateur termine la présentation de l\'entreprise');
    expect(texte(f)).not.toContain('Qui sont vos clients ?');
    TestBed.inject(Router).navigateByUrl = vi.fn().mockResolvedValue(true);
    await f.componentInstance.deconnecter();
    expect(TestBed.inject(Session).fermer).toHaveBeenCalled();
    f.componentInstance.ngOnDestroy();
  });

  it('« Écouter » : prépare la voix, la joue, puis l’efface', async () => {
    const f = await ouvrir(etat({ question: QUESTION }));
    const joue = vi.fn().mockResolvedValue(undefined);
    const instances: { onended: (() => void) | null }[] = [];
    vi.stubGlobal('Audio', class { onended: (() => void) | null = null; onerror = null; play = joue; pause = vi.fn();
      constructor(public src: string) { instances.push(this); } });
    api.post.mockResolvedValue({ tache_id: 't1' });
    api.get.mockResolvedValue({ etat: 'prete', url: '/son-signe' });
    await f.componentInstance.ecouter(QUESTION);
    expect(api.post).toHaveBeenCalledWith('/accueil/questions/cible/lecture');
    expect(api.get).toHaveBeenCalledWith('/accueil/lectures/t1');
    expect(joue).toHaveBeenCalled();
    expect(f.componentInstance.lecture()).toBe('lecture');
    instances[0].onended!();
    expect(api.supprimer).toHaveBeenCalledWith('/accueil/lectures/t1');
    expect(f.componentInstance.lecture()).toBe('pret');
    vi.unstubAllGlobals();
  });

  it('« Écouter » : affiche « Lecture indisponible » en cas d’échec', async () => {
    const f = await ouvrir(etat({ question: QUESTION }));
    api.post.mockResolvedValue({ tache_id: 't2' });
    api.get.mockResolvedValue({ etat: 'echec', url: null });
    await f.componentInstance.ecouter(QUESTION);
    f.detectChanges();
    expect(texte(f)).toContain('Lecture indisponible');
    expect(api.supprimer).toHaveBeenCalledWith('/accueil/lectures/t2');
  });

  it('affiche l’erreur du serveur au chargement, avec « Réessayer »', async () => {
    api.get.mockRejectedValue(new Error('x'));
    const f = TestBed.createComponent(QuestionnairePageComponent);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    expect(f.componentInstance.erreurChargement()).toBeTruthy();
    expect(texte(f)).toContain('Réessayer');
  });
});
