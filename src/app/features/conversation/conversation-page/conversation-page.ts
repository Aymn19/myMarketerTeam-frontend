import { HttpClient, HttpEventType } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { Api, lireErreur } from '../../../core/api/api';
import { ETAPES_EN_COURS, FichierDepose, MessageDiscussion, PieceJointe, SuiviTache } from '../../../core/api/modeles';
import { AuthService } from '../../../core/services/auth.service';
import { ConversationService, NouveauMessage } from '../../../core/services/conversation.service';
import { ToastService } from '../../../core/services/toast.service';
import { VoiceRecorder } from './voice-recorder';

const TAILLE_MAX = 200 * 1024 * 1024;  // limite du serveur (la plus grande famille : vidéo)
const FICHIERS_MAX = 10;               // par message
const VOCAL_MAX_S = 120;               // durée maximale d'un message vocal
const SUIVI_MS = 2000;                 // relecture des messages tant qu'une réponse est attendue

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

@Component({
  selector: 'app-conversation-page',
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
  /** Réponse libre à une question à choix (« Autre… »). */
  replyTo = signal<string | null>(null);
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
  /** Lectures demandées à la main, en attente de l'audio. */
  requested = signal<ReadonlySet<string>>(new Set());
  private player = new Audio();
  private queue: { id: string; url: string }[] = [];
  private played = new Set<string>();
  private current: { id: string; conversation: string } | null = null;
  /** Seules les réponses arrivées après l'activation du dialogue sont lues d'office. */
  private voiceSince = Date.now();

  voiceMode = this.conv.voiceMode;

  // ---------- Dérivés ----------
  hasConversation = computed(() => !!this.id());
  title = computed(() => this.conv.conversations().find(c => c.id === this.id())?.titre || 'Nouvelle conversation');
  firstName = computed(() => this.auth.firstName());

  thinking = computed(() => this.messages().some(m => this.inProgress(m)));
  uploading = computed(() => this.uploads().some(u => u.etat === 'envoi'));
  canSend = computed(() =>
    this.draft().trim().length > 0 && !this.busy() && !this.thinking() && !this.uploading() && !this.recording() && !this.transcribing());

  /** En dialogue vocal : une réponse récente dont la voix n'est pas encore prête. */
  awaitingVoice = computed(() => this.voiceMode() && this.messages().some(m =>
    m.auteur === 'agent' && !m.contenu.lecture && !this.played.has(m.id)
    && new Date(m.cree_le).getTime() >= this.voiceSince - 5000
    && Date.now() - new Date(m.cree_le).getTime() < 60000));

  private waiting = computed(() => this.thinking() || this.requested().size > 0 || this.awaitingVoice());

  voiceStatus = computed(() =>
    this.recording() ? `Je vous écoute… ${this.clock(this.seconds())}`
    : this.transcribing() ? 'Transcription de votre message…'
    : this.busy() || this.thinking() ? 'L’équipe IA réfléchit…'
    : this.playing() ? 'L’équipe IA vous répond…'
    : this.awaitingVoice() ? 'Préparation de la voix…'
    : this.paused() ? 'En pause : touchez « Parler » quand vous êtes prêt.'
    : 'Dialogue vocal actif');

  constructor() {
    // Changement de conversation.
    effect(() => {
      const id = this.id() ?? null;
      untracked(() => this.open(id));
    });

    // Point animé dans la sidebar, et titre rafraîchi quand une réponse arrive.
    let wasThinking = false;
    effect(() => {
      const id = this.id();
      const now = this.thinking();
      untracked(() => {
        if (id) this.conv.setPending(id, now);
        if (wasThinking && !now) void this.conv.refreshList();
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
    this.messages.set([]);
    this.draft.set('');
    this.error.set('');
    this.replyTo.set(null);
    this.brouillonId = null;
    this.played.clear();
    this.resizeBox();
    setTimeout(() => this.box()?.nativeElement.focus());
    if (id) {
      this.loading.set(true);
      void this.refresh(true);
    }
  }

  private async refresh(first = false) {
    const id = this.id();
    if (!id) return;
    try {
      const messages = await this.conv.messages(id);
      if (id !== this.id()) return; // on a changé de conversation entre-temps
      this.messages.set(messages);
      this.requested.update(s => new Set([...s].filter(mid => !messages.find(m => m.id === mid)?.contenu.lecture)));
      this.feedQueue(messages);
    } catch (e) {
      if (first) {
        this.toast.show(lireErreur(e).message);
        void this.router.navigate(['/conversation'], { replaceUrl: true });
      }
    } finally {
      this.loading.set(false);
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

  agentColor(code: string | null) {
    return this.conv.agent(code)?.couleur ?? null;
  }

  attachments(m: MessageDiscussion): PieceJointe[] {
    return [...(m.contenu.fichiers ?? []), ...(m.contenu.pieces ?? [])];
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
    this.replyTo.set(m.id);
    this.box()?.nativeElement.focus();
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

      const sent = await this.conv.send(id, message);
      this.messages.update(list => [...list.filter(m => m.id !== sent.id), sent]);
      this.draft.set('');
      this.uploads.set([]);
      this.replyTo.set(null);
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

  // ---------- Pièces jointes (POST /conversations/{id}/fichiers) ----------

  async addFiles(input: HTMLInputElement) {
    let files = Array.from(input.files ?? []);
    input.value = ''; // permet de rechoisir le même fichier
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
              const refus = ev.body.refuses.map(r => `${r.nom} : ${r.motif}`).join(' · ');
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

  // ---------- Dictée et dialogue vocal ----------

  /** Micro : un message vocal, transcrit par la plateforme et placé dans la zone de saisie. */
  toggleDictation() {
    if (this.recording()) { this.recorder.stop(); return; }
    void this.record('dictee');
  }

  async toggleVoiceMode() {
    const on = !this.voiceMode();
    try {
      await this.conv.setVoiceMode(on);
    } catch (e) {
      this.toast.show(lireErreur(e).message);
      return;
    }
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

  /** Reprend l'écoute après une pause (personne n'avait parlé). */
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
      if (mode === 'dialogue') void this.toggleVoiceMode();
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

  stopPlayback() {
    this.queue = [];
    this.player.pause();
    this.forgetCurrent();
    this.playing.set(null);
  }

  /** Ajoute à la file les voix prêtes : demandées à la main, ou récentes en dialogue vocal. */
  private feedQueue(messages: MessageDiscussion[]) {
    for (const m of messages) {
      const url = m.contenu.lecture?.url;
      if (m.auteur !== 'agent' || !url || this.played.has(m.id)) continue;
      const asked = this.requested().has(m.id);
      const recent = this.voiceMode() && new Date(m.cree_le).getTime() >= this.voiceSince - 5000;
      if (asked || recent) {
        this.played.add(m.id);
        this.queue.push({ id: m.id, url });
      }
    }
    if (!this.playing()) this.next();
  }

  private next() {
    this.forgetCurrent();
    const item = this.queue.shift();
    if (!item) {
      this.playing.set(null);
      return;
    }
    this.playing.set(item.id);
    this.current = { id: item.id, conversation: this.id()! };
    this.player.src = item.url;
    this.player.playbackRate = 1;
    void this.player.play().catch(() => this.next());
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
