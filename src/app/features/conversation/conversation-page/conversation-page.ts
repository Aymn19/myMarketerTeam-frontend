import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ConversationService } from '../../../core/services/conversation.service';
import { ToastService } from '../../../core/services/toast.service';

const MAX_FILE_SIZE = 10 * 1024 * 1024;

@Component({
  selector: 'app-conversation-page',
  templateUrl: './conversation-page.html',
  styleUrl: './conversation-page.scss',
})
export class ConversationPage {
  private router = inject(Router);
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

  draft = signal('');
  files = signal<File[]>([]);

  // ---------- Voix : reconnaissance (Web Speech, Chrome / Edge) et synthèse vocale ----------
  private SpeechRecognition = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
  canDictate = !!this.SpeechRecognition;
  canTalk = this.canDictate && 'speechSynthesis' in window;
  listening = signal(false);
  speaking = signal(false);
  private recognition: any = null;

  /** Dialogue vocal : on parle, le message part tout seul, la réponse est lue à voix haute, puis on réécoute. */
  voiceMode = this.conv.voiceMode;

  active = computed(() => {
    const id = Number(this.id());
    return id ? this.conv.get(id) : null;
  });
  typing = computed(() => !!this.active() && this.conv.pendingId() === this.active()!.id);
  canSend = computed(() => (this.draft().trim().length > 0 || this.files().length > 0) && !this.typing());
  firstName = computed(() => (this.auth.current()?.name ?? 'Camille Laurent').split(' ')[0]);

  voiceStatus = computed(() =>
    this.speaking() ? 'L’équipe IA vous répond…'
    : this.typing() ? 'L’équipe IA réfléchit…'
    : this.listening() ? 'Je vous écoute, parlez…'
    : 'Dialogue vocal en pause');

  constructor() {
    // Lien vers une conversation inexistante (supprimée, mauvais id) : retour à une nouvelle conversation.
    effect(() => {
      if (this.id() && !this.active()) this.router.navigate(['/conversation'], { replaceUrl: true });
    });

    // Changement de conversation : on vide la saisie, on place le focus et on reprend l'écoute si besoin.
    effect(() => {
      this.id();
      untracked(() => {
        this.stopRecognition(true);
        this.stopSpeaking();
        this.draft.set('');
        this.files.set([]);
        setTimeout(() => { this.box()?.nativeElement.focus(); this.resumeVoice(); });
      });
    });

    // Nouveau message : on fait défiler jusqu'en bas.
    effect(() => {
      this.active()?.messages.length;
      this.typing();
      setTimeout(() => {
        const el = this.list()?.nativeElement;
        if (el) el.scrollTop = el.scrollHeight;
      });
    });

    // Fin de la réflexion en dialogue vocal : on lit la réponse à voix haute.
    let wasTyping = false;
    effect(() => {
      const now = this.typing();
      if (wasTyping && !now) untracked(() => {
        const last = this.active()?.messages.at(-1);
        if (this.voiceMode() && last?.from === 'ia') this.speak(last.text);
      });
      wasTyping = now;
    });

    inject(DestroyRef).onDestroy(() => { this.stopRecognition(true); this.stopSpeaking(); });
  }

  time(at: number) {
    return new Date(at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  useSuggestion(text: string) {
    this.draft.set(text);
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
    this.send();
  }

  // ---------- Pièces jointes ----------

  addFiles(input: HTMLInputElement) {
    const picked = Array.from(input.files ?? []);
    input.value = ''; // permet de rechoisir le même fichier
    const tooBig = picked.filter(f => f.size > MAX_FILE_SIZE);
    if (tooBig.length) this.toast.show(`${tooBig.map(f => f.name).join(', ')} : fichier trop lourd (10 Mo maximum).`);
    const ok = picked.filter(f => f.size <= MAX_FILE_SIZE);
    this.files.update(list => [...list, ...ok.filter(f => !list.some(x => x.name === f.name && x.size === f.size))]);
    this.box()?.nativeElement.focus();
  }

  removeFile(file: File) {
    this.files.update(list => list.filter(f => f !== file));
  }

  // ---------- Dictée (micro) ----------

  toggleDictation() {
    if (this.listening()) { this.stopRecognition(); return; }
    if (!this.canDictate) {
      this.toast.show('La dictée vocale n’est pas prise en charge par ce navigateur. Utilisez Chrome ou Edge.');
      return;
    }
    this.startRecognition(false);
  }

  // ---------- Dialogue vocal ----------

  toggleVoiceMode() {
    if (this.voiceMode()) {
      this.voiceMode.set(false);
      this.stopRecognition(true);
      this.stopSpeaking();
      return;
    }
    if (!this.canTalk) {
      this.toast.show('Le dialogue vocal n’est pas pris en charge par ce navigateur. Utilisez Chrome ou Edge.');
      return;
    }
    this.stopRecognition(true);
    this.voiceMode.set(true);
    this.resumeVoice();
  }

  /** Coupe la lecture en cours et rend la parole à l'utilisateur. */
  interrupt() {
    this.stopSpeaking();
    this.resumeVoice();
  }

  /** En dialogue vocal, se remet à écouter dès que personne ne parle et que l'IA ne réfléchit pas. */
  private resumeVoice() {
    if (this.voiceMode() && !this.listening() && !this.speaking() && !this.typing()) {
      this.startRecognition(true);
    }
  }

  /**
   * voice = false : dictée libre, le texte reste dans le champ.
   * voice = true : une phrase, puis envoi automatique dès que l'utilisateur se tait.
   */
  private startRecognition(voice: boolean) {
    const rec = new this.SpeechRecognition();
    rec.lang = 'fr-FR';
    rec.continuous = !voice;
    rec.interimResults = true;

    const before = this.draft().trimEnd();
    let failed = false;

    rec.onresult = (e: any) => {
      let spoken = '';
      for (let i = 0; i < e.results.length; i++) spoken += e.results[i][0].transcript;
      this.draft.set((before ? before + ' ' : '') + spoken.trim());
      this.resizeBox();
    };
    rec.onerror = (e: any) => {
      if (e.error === 'aborted' || e.error === 'no-speech') return;
      failed = true;
      this.toast.show(e.error === 'not-allowed' || e.error === 'service-not-allowed'
        ? 'Autorisez l’accès au micro pour parler à l’équipe IA.'
        : 'La reconnaissance vocale a été interrompue.');
      if (voice) this.voiceMode.set(false);
    };
    rec.onend = () => {
      this.listening.set(false);
      if (this.recognition === rec) this.recognition = null;
      if (!voice || rec.discarded || failed || !this.voiceMode()) return;
      // Silence sans rien dire : on réécoute. Sinon on envoie ce qui a été dit.
      if (this.draft().trim()) this.send();
      else setTimeout(() => this.resumeVoice(), 300);
    };

    this.recognition = rec;
    this.listening.set(true);
    rec.start();
  }

  /** stop() garde le dernier mot dicté ; discard l'abandonne (envoi, changement de conversation). */
  private stopRecognition(discard = false) {
    const rec = this.recognition;
    if (!rec) return;
    if (discard) {
      rec.discarded = true;
      rec.onresult = null;
      rec.abort();
      this.recognition = null;
      this.listening.set(false);
    } else {
      rec.stop();
    }
  }

  private speak(text: string) {
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'fr-FR';
    const voice = synth.getVoices().find(v => v.lang.startsWith('fr'));
    if (voice) u.voice = voice;
    u.onend = u.onerror = () => {
      if (!this.speaking()) return; // déjà interrompu
      this.speaking.set(false);
      this.resumeVoice();
    };
    this.speaking.set(true);
    synth.speak(u);
  }

  private stopSpeaking() {
    if (!this.speaking()) return;
    this.speaking.set(false);
    window.speechSynthesis.cancel();
  }

  private resizeBox() {
    const el = this.box()?.nativeElement;
    if (!el) return;
    setTimeout(() => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; });
  }

  send() {
    if (!this.canSend()) return;
    this.stopRecognition(true);
    this.stopSpeaking();
    const text = this.draft().trim();
    const files = this.files().map(f => f.name);
    this.draft.set('');
    this.files.set([]);
    const el = this.box()?.nativeElement;
    if (el) el.style.height = 'auto';

    const current = this.active();
    if (current) {
      this.conv.send(current.id, text, files);
    } else {
      const id = this.conv.start(text, files);
      this.router.navigate(['/conversation', id]);
    }
  }
}
