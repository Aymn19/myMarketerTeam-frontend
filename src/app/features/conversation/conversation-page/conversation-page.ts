import { HttpClient, HttpEventType } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router } from '@angular/router';
import { Subscription, firstValueFrom } from 'rxjs';
import { Api, lireErreur } from '../../../core/api/api';
import {
  ActiviteAgent, CharteLogo, CouvertureVeille, ETAPES_EN_COURS, FichierDepose, LimitesImages,
  MessageDiscussion, NavigationAgent, PhotoJointe, PieceJointe, SuiviTache,
} from '../../../core/api/modeles';
import { Droits } from '../../../core/droits';
import { PAGES_AGENT, pageLivree } from '../../../core/pages';
import { AuthService } from '../../../core/services/auth.service';
import { ConversationService, NouveauMessage } from '../../../core/services/conversation.service';
import { ToastService } from '../../../core/services/toast.service';
import { CarteCharte } from './carte-charte';
import { DetailEtude } from './detail-etude';
import { TexteRiche } from './texte-riche';
import { ValidationUrgente } from './validation-urgente';
import { Visionneuse } from './visionneuse';
import { BoutonLecture } from './bouton-lecture';
import { LectureAuto } from './lecture-auto';
import { VoiceRecorder } from './voice-recorder';

const TAILLE_MAX = 200 * 1024 * 1024;  // limite du serveur (la plus grande famille : vidéo)
const FICHIERS_MAX = 10;               // par message
const PHOTOS_MAX = 4;                  // par message
const VOCAL_MAX_S = 120;               // durée maximale d'un message vocal
const SUIVI_MS = 2000;                 // relecture des messages tant qu'une réponse est attendue
const ATTENTE_VOIX_MS = 30000;         // dialogue : sans voix 30 s après la réponse, on reprend l'écoute
const ATTENTE_LONGUE_MS = 3 * 60 * 1000;
const AVIS_ATTENTE_LONGUE = 'Ce travail peut prendre encore plusieurs minutes. Vous recevrez un e-mail dès qu’il sera terminé : vous pouvez quitter la page.';

const ACTIONS_AGENT: Record<string, string> = {
  demander_image: 'a demandé une image',
  preparer_publication: 'a préparé une publication',
  proposer_creneaux: 'a proposé des créneaux de publication',
  generer_pdf: 'a écrit un document',
};

/** Fichier joint au prochain message : envoyé au serveur dès qu'il est choisi. */
interface Envoi {
  cle: number;
  nom: string;
  pourcentage: number;
  etat: 'envoi' | 'pret' | 'refuse';
  message?: string;
  depot?: FichierDepose;
  abonnement?: Subscription;
}

import { BoutonThemeComponent } from '../../../shared/bouton-theme/bouton-theme.component';
import { LosangeComponent } from '../../../shared/losange/losange.component';

/** Ce que la conversation peut dire d'une page proposée par l'équipe. */
export type EtatPage = 'ouvrir' | 'absente' | 'offre' | 'droit';

@Component({
  selector: 'app-conversation-page',
  imports: [NgTemplateOutlet, BoutonThemeComponent, LosangeComponent, BoutonLecture, CarteCharte, LectureAuto, DetailEtude, TexteRiche, ValidationUrgente, Visionneuse],
  templateUrl: './conversation-page.html',
  styleUrl: './conversation-page.scss',
})
export class ConversationPage {
  private router = inject(Router);
  private http = inject(HttpClient);
  private api = inject(Api);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  conv = inject(ConversationService);
  readonly droits = inject(Droits);

  /** Paramètre de route « :id » (absent pour une nouvelle conversation). */
  id = input<string>();

  private list = viewChild<ElementRef<HTMLElement>>('list');
  private box = viewChild<ElementRef<HTMLTextAreaElement>>('box');

  suggestions = [
    'Proposer trois idées de posts pour la semaine',
    'Rédiger une newsletter de lancement',
    'Analyser notre positionnement face à la concurrence',
  ];
  fileIcon = 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5';

  // ---------- État de la conversation ----------
  messages = signal<MessageDiscussion[]>([]);
  loading = signal(false);
  error = signal('');
  draft = signal('');
  busy = signal(false);
  uploads = signal<Envoi[]>([]);
  photos = signal<PhotoJointe[]>([]);
  /** Réponse libre à une question à choix (« Autre… »), ou retouche d'une image. */
  replyTo = signal<string | null>(null);
  retouch = signal(false);
  limits = signal<LimitesImages | null>(null);
  charteLogo = signal<CharteLogo | null>(null);
  /** Réponses affichées en entier alors que le mode synthétique est actif. */
  expanded = signal<ReadonlySet<string>>(new Set());
  /** Choix de fichiers à télécharger en ZIP. */
  selecting = signal(false);
  chosen = signal<ReadonlySet<string>>(new Set());
  zipping = signal(false);
  viewer = signal<PieceJointe | null>(null);
  dragOver = signal(false);
  /** Progression des tâches en cours (relue sur /taches quand le message ne la porte pas). */
  private progress = signal<Record<string, { message: string; pourcentage?: number }>>({});
  private brouillonId: string | null = null;
  private cle = 0;
  /** Conversation que cette page vient de créer : la navigation vers elle ne doit rien vider. */
  private created: string | null = null;

  // ---------- Voix ----------
  private recorder = new VoiceRecorder();
  recording = signal<'dictee' | 'dialogue' | null>(null);
  seconds = signal(0);
  transcribing = signal(false);
  /** Dialogue vocal en attente d'un geste (personne n'a parlé) : on n'écoute plus d'office. */
  paused = signal(false);
  playing = signal<string | null>(null);
  /** Lecture mise en pause par la personne. */
  playbackPaused = signal(false);
  /** Lectures demandées à la main, en attente de l'audio. */
  requested = signal<ReadonlySet<string>>(new Set());
  private player = new Audio();
  private queue: { id: string; url: string }[] = [];
  private played = new Set<string>();
  private current: { id: string; conversation: string } | null = null;
  /** Seules les réponses arrivées après l'activation du dialogue sont lues d'office. */
  private voiceSince = Date.now();

  voiceMode = this.conv.voiceMode;
  short = computed(() => this.conv.preferences().mode_dialogue === 'synthetique');

  // ---------- Dérivés ----------
  hasConversation = computed(() => !!this.id());
  title = computed(() => this.conv.conversations().find(c => c.id === this.id())?.titre || 'Nouvelle conversation');
  firstName = computed(() => this.auth.firstName());
  email = computed(() => this.droits.profil()?.email ?? '');
  /** Lecteur (sans `agents:utiliser`) : la conversation se lit, la saisie est remplacée par une phrase. */
  lectureSeule = computed(() => !!this.droits.profil() && !this.droits.ecrire());

  thinking = computed(() => this.messages().some(m => this.inProgress(m)));
  uploading = computed(() => this.uploads().some(u => u.etat === 'envoi'));
  canSend = computed(() =>
    this.draft().trim().length > 0 && !this.busy() && !this.thinking() && !this.uploading() && !this.recording() && !this.transcribing());

  /** Étape en cours, rédigée par la plateforme, sous l'indicateur de réflexion. */
  step = computed(() => {
    const m = [...this.messages()].reverse().find(x => this.inProgress(x));
    if (!m) return null;
    const p = m.traitement?.progression ?? (m.traitement?.tache_id ? this.progress()[m.traitement.tache_id] : undefined);
    // Plus de 3 minutes : le travail continue, l'auteur sera prévenu par e-mail à la fin.
    const avis = m.traitement?.progression?.avis
      ?? (Date.now() - new Date(m.cree_le).getTime() >= ATTENTE_LONGUE_MS ? AVIS_ATTENTE_LONGUE : null);
    return p?.message || avis ? { message: p?.message ?? null, pourcentage: p?.pourcentage ?? null, avis } : null;
  });

  pieceCount = computed(() => this.messages().reduce((n, m) => n + this.attachments(m).length, 0));

  /** Dernière étape de la création de charte : ses boutons ne s'affichent que là. */
  activeCard = computed(() => {
    const c = this.charteLogo()?.creation;
    if (!c) return null;
    return [...this.messages()].reverse().find(m => m.contenu.carte?.creation_id === c.id && m.contenu.carte.tour === c.tour)?.id ?? null;
  });

  /** En dialogue vocal : une réponse récente dont la voix n'est pas encore prête. */
  awaitingVoice = computed(() => (this.voiceMode() || this.conv.preferences().lecture_auto)
    && this.messages().some(m =>
      m.auteur === 'agent' && !!m.contenu.texte && !m.contenu.lecture && !this.played.has(m.id)
      && this.autoRead(m) && Date.now() - new Date(m.cree_le).getTime() < ATTENTE_VOIX_MS));

  /** Voix en préparation : demandée à la main, ou attendue pour la lecture automatique. */
  preparing(m: MessageDiscussion) {
    return this.requested().has(m.id) || (m.auteur === 'agent' && !m.contenu.lecture
      && !this.played.has(m.id) && this.autoRead(m)
      && Date.now() - new Date(m.cree_le).getTime() < ATTENTE_VOIX_MS);
  }

  /** Réponse à lire d'elle-même : arrivée depuis le début du dialogue vocal, ou depuis
   *  l'activation de la lecture automatique. */
  private autoRead(m: MessageDiscussion) {
    const t = new Date(m.cree_le).getTime();
    return (this.voiceMode() && t >= this.voiceSince - 5000)
      || (this.conv.preferences().lecture_auto && t >= this.conv.lectureAutoDepuis() - 5000);
  }

  private waiting = computed(() => this.thinking() || this.requested().size > 0 || this.awaitingVoice());

  voiceStatus = computed(() =>
    this.recording() ? `Vous parlez… l’envoi se fera quand vous aurez fini (${this.clock(this.seconds())})`
    : this.transcribing() ? 'Transcription de votre message…'
    : this.busy() || this.thinking() ? 'L’équipe IA prépare sa réponse'
    : this.playing() ? (this.playbackPaused() ? 'Lecture en pause' : 'L’équipe IA vous répond')
    : this.awaitingVoice() ? 'Préparation de la voix…'
    : this.paused() ? 'En pause : touchez « Parler » quand vous êtes prêt.'
    : 'À l’écoute : parlez quand vous voulez');

  constructor() {
    // Changement de conversation.
    effect(() => {
      const id = this.id() ?? null;
      untracked(() => this.open(id));
    });

    // Point animé dans la sidebar, titre et limites d'images rafraîchis quand une réponse arrive.
    let wasThinking = false;
    effect(() => {
      const id = this.id();
      const now = this.thinking();
      untracked(() => {
        if (id) this.conv.setPending(id, now);
        if (wasThinking && !now) {
          void this.conv.refreshList();
          void this.loadLimits();
        }
      });
      wasThinking = now;
    });

    // Nouveau message : on fait défiler jusqu'en bas.
    effect(() => {
      this.messages().length;
      this.thinking();
      setTimeout(() => {
        const el = this.list()?.nativeElement;
        if (el) el.scrollTop = el.scrollHeight;
      });
    });

    // Suivi : relecture des messages tant qu'une réponse ou une voix est attendue,
    // et reprise de l'écoute en dialogue vocal quand la plateforme a fini de parler.
    const tic = setInterval(() => {
      if (this.waiting() && !this.loading()) void this.refresh();
      this.resumeVoice();
    }, SUIVI_MS);

    this.player.onended = () => this.next();
    this.player.onerror = () => this.next();

    inject(DestroyRef).onDestroy(() => {
      clearInterval(tic);
      this.recorder.stop(true);
      this.stopPlayback();
      this.uploads().forEach(u => u.abonnement?.unsubscribe());
      const id = this.id();
      if (id) this.conv.setPending(id, false);
    });
  }

  // ---------- Chargement ----------

  private open(id: string | null) {
    if (id && id === this.created) {
      // Conversation créée ici (premier fichier, premier message vocal…) : on garde tout.
      this.created = null;
      return;
    }
    this.recorder.stop(true);
    this.recording.set(null);
    this.stopPlayback();
    this.uploads().forEach(u => u.abonnement?.unsubscribe());
    this.uploads.set([]);
    this.photos.set([]);
    this.messages.set([]);
    this.draft.set('');
    this.error.set('');
    this.replyTo.set(null);
    this.retouch.set(false);
    this.charteLogo.set(null);
    this.expanded.set(new Set());
    this.leaveSelection();
    this.viewer.set(null);
    this.progress.set({});
    this.brouillonId = null;
    this.played.clear();
    this.resizeBox();
    setTimeout(() => this.box()?.nativeElement.focus());
    if (id) {
      this.loading.set(true);
      void this.refresh(true);
      void this.loadLimits();
    }
  }

  private async refresh(first = false) {
    const id = this.id();
    if (!id) return;
    try {
      const messages = await this.conv.messages(id);
      if (id !== this.id()) return; // on a changé de conversation entre-temps
      this.messages.set(messages);
      // File d'abord : une voix demandée et désormais prête part aussitôt en lecture ;
      // elle sort ensuite des demandes en attente.
      this.feedQueue(messages);
      this.requested.update(s => new Set([...s].filter(mid => !messages.find(m => m.id === mid)?.contenu.lecture)));
      void this.followTasks(messages);
      if (messages.some(m => m.contenu.carte)) {
        this.charteLogo.set(await this.api.get<CharteLogo>('/charte-logo').catch(() => null));
      }
    } catch (e) {
      if (first) {
        this.toast.show(lireErreur(e).message);
        void this.router.navigate(['/conversation'], { replaceUrl: true });
      }
    } finally {
      this.loading.set(false);
    }
  }

  /** Progression des tâches en cours, quand le message ne la porte pas encore. */
  private async followTasks(messages: MessageDiscussion[]) {
    for (const m of messages) {
      const tache = m.traitement?.tache_id;
      if (!this.inProgress(m) || !tache || m.traitement?.progression) continue;
      try {
        const suivi = await this.api.get<SuiviTache>(`/taches/${tache}`);
        const p = suivi.progression;
        if (p?.message) this.progress.update(all => ({ ...all, [tache]: { message: p.message, pourcentage: p.pourcentage } }));
      } catch { /* le suivi est un confort : l'indicateur reste affiché */ }
    }
  }

  private async loadLimits() {
    try {
      const l = await this.api.get<LimitesImages>('/images/limites');
      this.limits.set(l?.creations && l?.modifications ? l : null);
    } catch {
      this.limits.set(null);
    }
  }

  /** Crée la conversation au premier besoin (message, fichier, voix) et renvoie son id. */
  private async ensureConversation(): Promise<string> {
    const existing = this.id();
    if (existing) return existing;
    const c = await this.conv.create();
    this.created = c.id;
    await this.router.navigate(['/conversation', c.id]);
    return c.id;
  }

  // ---------- Affichage ----------

  inProgress(m: MessageDiscussion) {
    return m.auteur === 'utilisateur' && ETAPES_EN_COURS.includes(m.traitement?.etape ?? '');
  }

  agentName(code: string | null) {
    const a = this.conv.agent(code);
    return a?.prenom ?? a?.libelle ?? 'Équipe IA';
  }

  agentTitle(code: string | null) {
    return this.conv.agent(code)?.titre ?? '';
  }

  /** Images restantes aujourd'hui (jamais négatif). */
  restantes(l: { utilisees: number; limite: number }) {
    return Math.max(0, l.limite - l.utilisees);
  }

  agentColor(code: string | null) {
    return this.conv.agent(code)?.couleur ?? null;
  }

  attachments(m: MessageDiscussion): PieceJointe[] {
    return [...(m.contenu.fichiers ?? []), ...(m.contenu.pieces ?? [])];
  }

  isImage(p: PieceJointe) {
    return !!p.url && (p.famille === 'image' || p.type.startsWith('image/'));
  }

  isVideo(p: PieceJointe) {
    return !!p.url && (p.famille === 'video' || p.type.startsWith('video/'));
  }

  downloadUrl(url: string) {
    return url + (url.includes('?') ? '&' : '?') + 'telecharger=true';
  }

  size(octets: number) {
    if (octets < 1024) return `${octets} o`;
    if (octets < 1024 * 1024) return `${Math.ceil(octets / 1024)} Ko`;
    return `${(octets / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
  }

  /** Texte à l'écran : la version courte en mode synthétique, sauf si la personne a tout déplié. */
  text(m: MessageDiscussion) {
    const court = this.short() && !this.expanded().has(m.id);
    return (court ? m.contenu.texte_court : undefined) ?? m.contenu.texte;
  }

  toggleFull(id: string) {
    this.expanded.update(s => {
      const copy = new Set(s);
      if (!copy.delete(id)) copy.add(id);
      return copy;
    });
  }

  /** Liens web : http(s) seulement. */
  webLink(url: string) {
    return /^https?:\/\//i.test(url) ? url : null;
  }

  domain(url: string) {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  }

  coverageSummary(c: CouvertureVeille) {
    if (c.indisponible) return `Veille sur le web indisponible : ${c.indisponible}`;
    const lues = c.pages_lues ?? 0;
    const sources = c.sources ?? 0;
    const manquees = c.inaccessibles?.length ?? 0;
    return `Veille : ${lues} page${lues > 1 ? 's' : ''} lue${lues > 1 ? 's' : ''}, ${sources} source${sources > 1 ? 's' : ''}`
      + (manquees ? `, ${manquees} inaccessible${manquees > 1 ? 's' : ''}` : '');
  }

  activitySummary(m: MessageDiscussion) {
    const activite = m.contenu.activite ?? [];
    if (activite.some(a => a.type === 'action')) return 'Suite donnée par l’équipe';
    const n = activite.filter(a => a.type !== 'difficulte').length;
    const agent = m.agent ? this.agentName(m.agent) : 'L’équipe';
    return n ? `${agent} a fait appel à ${n} collègue${n > 1 ? 's' : ''}` : `${agent} a signalé une difficulté`;
  }

  activityLine(a: ActiviteAgent) {
    const demandeur = this.agentName(a.demandeur);
    const executant = a.executant ? this.agentName(a.executant) : 'un collègue';
    if (a.type === 'difficulte') return `${demandeur} a signalé une difficulté`;
    if (a.type === 'action') {
      const quoi = ACTIONS_AGENT[a.capacite ?? ''] ?? 'a lancé une action';
      return a.statut === 'terminee' ? `${demandeur} ${quoi}` : `${demandeur} ${quoi} : refusé`;
    }
    const verbe = a.type === 'consultation' ? 'a consulté' : 'a confié une tâche à';
    const issue = a.statut === 'refusee' ? ' : refusé' : a.statut === 'echec' ? ' : échec' : '';
    return `${demandeur} ${verbe} ${executant}${issue}`;
  }

  activityTone(a: ActiviteAgent) {
    return a.statut === 'terminee' || a.statut === 'acceptee' ? 'ok'
      : a.statut === 'refusee' || a.statut === 'echec' ? 'bad' : 'warn';
  }

  // ---------- Pages proposées par l'équipe ----------

  navigations(m: MessageDiscussion): NavigationAgent[] {
    const liste = (m.contenu.activite ?? [])
      .flatMap(a => (a.navigation && (a.statut === 'terminee' || a.navigation.mode === 'bouton') ? [a.navigation] : []));
    const refus = m.contenu.refus?.navigation;
    return refus ? [...liste, refus] : liste;
  }

  /** Page proposée : à ouvrir, pas encore dans cette interface, hors de l'offre, ou hors des droits. */
  pageState(n: NavigationAgent): EtatPage {
    const page = PAGES_AGENT[n.page_id];
    if (!page || !pageLivree(page.chemin)) return 'absente';
    if (!this.droits.profil()) return 'ouvrir';
    if (page.offres && !page.offres.includes(this.droits.offre())) return 'offre';
    if ((page.droit && !this.droits.peut(page.droit)) || (page.administrateur && !this.droits.administrateur())) return 'droit';
    return 'ouvrir';
  }

  pageAvailable(n: NavigationAgent) {
    return this.pageState(n) === 'ouvrir';
  }

  openPage(n: NavigationAgent) {
    const page = PAGES_AGENT[n.page_id];
    if (!page || !this.pageAvailable(n)) return;
    const params = n.ancre && n.contexte_id ? { [n.ancre]: n.contexte_id } : {};
    void this.router.navigate(['/' + page.chemin], { queryParams: params });
  }

  time(iso: string) {
    return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  clock(s: number) {
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  // ---------- Saisie ----------

  useSuggestion(text: string) {
    this.draft.set(text);
    this.resizeBox();
    this.box()?.nativeElement.focus();
  }

  onInput(el: HTMLTextAreaElement) {
    this.draft.set(el.value);
    this.resizeBox();
  }

  onEnter(ev: Event) {
    const e = ev as KeyboardEvent;
    if (e.shiftKey || e.isComposing) return;
    e.preventDefault();
    void this.send();
  }

  answer(m: MessageDiscussion, choice: string) {
    void this.post(choice, m.id);
  }

  answerOther(m: MessageDiscussion) {
    this.retouch.set(false);
    this.replyTo.set(m.id);
    this.box()?.nativeElement.focus();
  }

  /** Retouche d'une image de Hugo : la réponse part avec repond_a = le message de l'image. */
  retouchImage(m: MessageDiscussion) {
    this.retouch.set(true);
    this.replyTo.set(m.id);
    this.box()?.nativeElement.focus();
  }

  cancelReply() {
    this.replyTo.set(null);
    this.retouch.set(false);
  }

  send() {
    if (!this.canSend()) return Promise.resolve();
    return this.post(this.draft().trim(), this.replyTo());
  }

  private async post(texte: string, repondA: string | null) {
    if (this.busy() || !texte) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const id = await this.ensureConversation();
      const message: NouveauMessage = { texte };
      if (repondA) message.repond_a = repondA;
      if (this.brouillonId) message.brouillon_id = this.brouillonId;
      const fichiers = this.readyFiles();
      if (fichiers.length) message.fichiers = fichiers;
      if (this.photos().length) message.photos = this.photos().map(p => p.id);
      // Dialogue vocal : la réponse sera lue dans la langue choisie, sans toucher aux préférences.
      if (this.voiceMode()) message.dialogue_vocal = this.conv.preferences().langue_voix;

      const sent = await this.conv.send(id, message);
      this.messages.update(list => [...list.filter(m => m.id !== sent.id), sent]);
      this.draft.set('');
      this.uploads.set([]);
      this.photos.set([]);
      this.replyTo.set(null);
      this.retouch.set(false);
      this.brouillonId = null;
      this.resizeBox();
      void this.conv.refreshList(); // le serveur donne son titre à la conversation
      await this.refresh();
    } catch (e) {
      this.error.set(lireErreur(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  private resizeBox() {
    setTimeout(() => {
      const el = this.box()?.nativeElement;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = el.scrollHeight + 'px';
    });
  }

  // ---------- Photos (POST /conversations/{id}/photos) ----------

  async addPhoto(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (this.photos().length >= PHOTOS_MAX) {
      this.toast.show(`${PHOTOS_MAX} photos au plus par message.`);
      return;
    }
    this.error.set('');
    try {
      const id = await this.ensureConversation();
      const photo = await this.api.posterFichier<PhotoJointe>(`/conversations/${id}/photos`, file);
      this.photos.update(l => [...l, photo]);
    } catch (e) {
      this.error.set(lireErreur(e).message);
    }
  }

  removePhoto(id: string) {
    this.photos.update(l => l.filter(p => p.id !== id));
  }

  // ---------- Pièces jointes (POST /conversations/{id}/fichiers) ----------

  addFiles(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = ''; // permet de rechoisir le même fichier
    return this.upload(files);
  }

  onDragOver(ev: DragEvent) {
    if (!ev.dataTransfer?.types.includes('Files')) return;
    ev.preventDefault();
    this.dragOver.set(true);
  }

  onDragLeave(ev: DragEvent) {
    const vers = ev.relatedTarget as Node | null;
    if (!vers || !(ev.currentTarget as HTMLElement).contains(vers)) this.dragOver.set(false);
  }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.dragOver.set(false);
    return this.upload(Array.from(ev.dataTransfer?.files ?? []));
  }

  private async upload(files: File[]) {
    if (!files.length) return;
    const room = FICHIERS_MAX - this.uploads().length;
    if (files.length > room) {
      this.toast.show(`${FICHIERS_MAX} fichiers au plus par message : envoyez les autres dans un second message.`);
      files = files.slice(0, Math.max(0, room));
    }

    let id: string;
    try {
      id = await this.ensureConversation();
    } catch (e) {
      this.error.set(lireErreur(e).message);
      return;
    }

    for (const file of files) {
      const envoi: Envoi = { cle: ++this.cle, nom: file.name, pourcentage: 0, etat: 'envoi' };
      if (file.size > TAILLE_MAX || file.size === 0) {
        envoi.etat = 'refuse';
        envoi.message = file.size ? 'Plus de 200 Mo : compressez-le ou coupez-le.' : 'Fichier vide.';
        this.uploads.update(l => [...l, envoi]);
        continue;
      }
      this.uploads.update(l => [...l, envoi]);
      envoi.abonnement = this.http
        .post<FichierDepose>(`/v1/conversations/${id}/fichiers?nom=${encodeURIComponent(file.name)}`, file, {
          reportProgress: true, observe: 'events', headers: { 'Content-Type': 'application/octet-stream' },
        })
        .subscribe({
          next: ev => {
            if (ev.type === HttpEventType.UploadProgress && ev.total) {
              this.patchUpload(envoi.cle, { pourcentage: Math.round((100 * ev.loaded) / ev.total) });
            } else if (ev.type === HttpEventType.Response && ev.body) {
              const refus = ev.body.refuses.map(r => `écarté de l’archive : ${r.nom} (${r.motif})`).join(' · ');
              this.patchUpload(envoi.cle, { etat: 'pret', pourcentage: 100, depot: ev.body, message: refus || undefined });
            }
          },
          error: e => this.patchUpload(envoi.cle, { etat: 'refuse', message: lireErreur(e).message }),
        });
    }
    this.box()?.nativeElement.focus();
  }

  removeUpload(u: Envoi) {
    u.abonnement?.unsubscribe();
    this.uploads.update(l => l.filter(x => x.cle !== u.cle));
  }

  private patchUpload(cle: number, change: Partial<Envoi>) {
    this.uploads.update(l => l.map(u => (u.cle === cle ? { ...u, ...change } : u)));
  }

  /** Fichiers prêts, avec ceux qu'une archive contenait. */
  private readyFiles() {
    return this.uploads()
      .filter(u => u.etat === 'pret' && u.depot)
      .flatMap(u => [u.depot!.piece, ...u.depot!.contenus])
      .map(p => (p.texte_id ? { id: p.id, texte_id: p.texte_id } : { id: p.id }));
  }

  // ---------- Téléchargement en ZIP (POST /conversations/{id}/archive) ----------

  toggleChosen(id: string) {
    this.chosen.update(s => {
      const copy = new Set(s);
      if (!copy.delete(id)) copy.add(id);
      return copy;
    });
  }

  chooseAll() {
    this.chosen.set(new Set(this.messages().flatMap(m => this.attachments(m)).map(p => p.id)));
  }

  leaveSelection() {
    this.selecting.set(false);
    this.chosen.set(new Set());
  }

  async downloadZip() {
    const id = this.id();
    if (!id || !this.chosen().size) return;
    this.zipping.set(true);
    this.error.set('');
    try {
      const zip = await firstValueFrom(this.http.post(`/v1/conversations/${id}/archive`,
        { pieces: [...this.chosen()] }, { responseType: 'blob' }));
      const lien = document.createElement('a');
      lien.href = URL.createObjectURL(zip);
      lien.download = 'conversation.zip';
      lien.click();
      setTimeout(() => URL.revokeObjectURL(lien.href), 10000);
      this.leaveSelection();
    } catch (e) {
      // L'erreur arrive en Blob : on la relit en JSON pour afficher la cause.
      const corps = (e as { error?: Blob }).error;
      try {
        this.error.set(JSON.parse(await corps!.text()).erreur.message);
      } catch {
        this.error.set(lireErreur(e).message);
      }
    } finally {
      this.zipping.set(false);
    }
  }

  // ---------- Création de la charte ----------

  onCharte(etat: CharteLogo) {
    this.charteLogo.set(etat);
    void this.refresh();
  }

  // ---------- Dictée et dialogue vocal ----------

  /** Micro : un message vocal, transcrit par la plateforme et placé dans la zone de saisie. */
  toggleDictation() {
    if (this.recording()) { this.recorder.stop(); return; }
    void this.record('dictee');
  }

  toggleVoiceMode() {
    const on = !this.voiceMode();
    this.conv.setVoiceMode(on);
    if (on) {
      this.voiceSince = Date.now();
      this.paused.set(false);
      void this.record('dialogue');
    } else {
      if (this.recording() === 'dialogue') this.recorder.stop(true);
      this.stopPlayback();
      this.paused.set(false);
    }
  }

  /** Reprend l'écoute après une pause (personne n'avait parlé), ou coupe la voix pour parler. */
  speakNow() {
    this.stopPlayback();
    this.paused.set(false);
    void this.record('dialogue');
  }

  /** En dialogue vocal, se remet à écouter quand plus rien n'est en cours. */
  private resumeVoice() {
    if (!this.voiceMode() || this.paused() || this.recording() || this.transcribing() || this.busy()
      || this.playing() || this.thinking() || this.awaitingVoice() || this.queue.length) return;
    void this.record('dialogue');
  }

  private async record(mode: 'dictee' | 'dialogue') {
    if (this.recording()) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this.toast.show('Ce navigateur ne permet pas d’enregistrer le micro.');
      return;
    }
    this.stopPlayback(); // le micro ne doit pas capter la voix de la plateforme
    this.error.set('');
    this.seconds.set(0);
    this.recording.set(mode);
    try {
      await this.recorder.start({
        mainsLibres: mode === 'dialogue',
        maxSecondes: VOCAL_MAX_S,
        onSeconde: s => this.seconds.set(s),
        onFin: (audio, raison) => {
          this.recording.set(null);
          if (raison === 'silence' && mode === 'dialogue') this.paused.set(true);
          if (audio) void this.transcribe(audio, mode === 'dialogue');
        },
      });
    } catch {
      this.recording.set(null);
      this.toast.show('Le micro n’est pas accessible : autorisez-le dans le navigateur.');
      if (mode === 'dialogue') this.toggleVoiceMode();
    }
  }

  /** POST /vocal → suivi de la tâche → brouillon transcrit. En dialogue vocal, envoi direct. */
  private async transcribe(audio: Blob, autoSend: boolean) {
    this.transcribing.set(true);
    try {
      const id = await this.ensureConversation();
      const langue = this.conv.preferences().langue_voix;
      const demande = await this.api.posterFichier<{ tache_id: string; brouillon_id: string }>(
        `/conversations/${id}/vocal?langue=${langue}`, audio);

      for (let essai = 0; essai < 120; essai++) {
        const suivi = await this.api.get<SuiviTache>(`/taches/${demande.tache_id}`);
        if (suivi.etat === 'terminee') {
          const b = await this.api.get<{ texte: string }>(`/conversations/${id}/brouillons/${demande.brouillon_id}`);
          const text = b.texte.trim();
          if (!text) {
            this.toast.show('Aucune parole n’a été reconnue : réessayez plus près du micro.');
            return;
          }
          this.brouillonId = demande.brouillon_id;
          this.draft.set([this.draft().trim(), text].filter(Boolean).join(' '));
          this.resizeBox();
          this.transcribing.set(false);
          if (autoSend) await this.send();
          else this.box()?.nativeElement.focus();
          return;
        }
        if (suivi.etat === 'echouee' || suivi.etat === 'annulee') {
          this.toast.show('La transcription a échoué : réessayez, ou écrivez votre message.');
          return;
        }
        await new Promise(r => setTimeout(r, 1000));
      }
      this.toast.show('La transcription prend trop de temps : réessayez, ou écrivez votre message.');
    } catch (e) {
      this.toast.show(lireErreur(e).message);
    } finally {
      this.transcribing.set(false);
    }
  }

  // ---------- Lecture à voix haute (Piper, sur la plateforme) ----------

  /** Bouton « Écouter » : passe devant la file, ou demande la voix si elle n'existe pas encore. */
  async listen(m: MessageDiscussion) {
    const url = m.contenu.lecture?.url;
    if (url) {
      this.player.pause();
      this.queue.unshift({ id: m.id, url });
      this.playing.set(null);
      this.next();
      return;
    }
    try {
      const langue = this.conv.preferences().langue_voix;
      await this.api.post(`/conversations/${m.conversation_id}/messages/${m.id}/lecture?langue=${langue}`);
      this.played.delete(m.id);
      this.requested.update(s => new Set([...s, m.id]));
    } catch (e) {
      this.toast.show(lireErreur(e).message);
    }
  }

  /** Pause et reprise de la lecture en cours. */
  togglePause() {
    if (!this.playing()) return;
    if (this.player.paused) {
      void this.player.play().catch(() => this.next());
      this.playbackPaused.set(false);
    } else {
      this.player.pause();
      this.playbackPaused.set(true);
    }
  }

  stopPlayback() {
    this.queue = [];
    this.player.pause();
    this.forgetCurrent();
    this.playing.set(null);
    this.playbackPaused.set(false);
  }

  /** Ajoute à la file les voix prêtes : demandées à la main, ou récentes en dialogue vocal. */
  private feedQueue(messages: MessageDiscussion[]) {
    for (const m of messages) {
      const url = m.contenu.lecture?.url;
      if (m.auteur !== 'agent' || !url || this.played.has(m.id)) continue;
      const asked = this.requested().has(m.id);
      const recent = this.autoRead(m);
      if (asked || recent) {
        this.played.add(m.id);
        this.queue.push({ id: m.id, url });
      }
    }
    if (!this.playing()) this.next();
  }

  private next() {
    this.forgetCurrent();
    this.playbackPaused.set(false);
    const item = this.queue.shift();
    if (!item) {
      this.playing.set(null);
      return;
    }
    this.playing.set(item.id);
    this.current = { id: item.id, conversation: this.id()! };
    this.player.src = item.url;
    this.player.playbackRate = this.conv.preferences().vitesse_voix || 1;
    void this.player.play().catch((e: unknown) => {
      // Lecture automatique refusée par le navigateur : la voix reste prête, en pause,
      // et l'icône « Reprendre » la lance. Autre erreur : on passe à la suivante.
      if (e instanceof DOMException && e.name === 'NotAllowedError') this.playbackPaused.set(true);
      else this.next();
    });
  }

  /** Écoute finie : l'audio est supprimé sur le serveur (aucune conservation). */
  private forgetCurrent() {
    const lu = this.current;
    this.current = null;
    if (!lu) return;
    this.messages.update(list => list.map(m => {
      if (m.id !== lu.id) return m;
      const { lecture: _, ...contenu } = m.contenu;
      return { ...m, contenu };
    }));
    void this.api.supprimer(`/conversations/${lu.conversation}/messages/${lu.id}/lecture`).catch(() => undefined);
  }
}
