/** Raison de la fin d'un enregistrement. */
export type FinEnregistrement = 'ok' | 'annule' | 'silence';

export interface OptionsEnregistrement {
  /** Mains libres : s'arrête seul quand la personne se tait après avoir parlé. */
  mainsLibres: boolean;
  /** Durée maximale d'un message vocal, en secondes. */
  maxSecondes: number;
  onSeconde?: (secondes: number) => void;
  onFin: (audio: Blob | null, raison: FinEnregistrement) => void;
}

const SEUIL_PAROLE = 0.02;      // niveau RMS (0 à 1) au-dessus duquel on considère qu'on parle
const SILENCE_FIN_MS = 1500;    // silence après la parole qui termine le message
const ATTENTE_MAX_MS = 20000;   // personne ne parle : on abandonne

/**
 * Enregistrement du micro dans le navigateur (MediaRecorder). L'audio ne part que vers la
 * plateforme, qui le transcrit : aucune reconnaissance vocale tierce. La détection de fin de
 * parole se fait ici, localement, avec Web Audio.
 */
export class VoiceRecorder {
  private flux: MediaStream | null = null;
  private enregistreur: MediaRecorder | null = null;
  private contexte: AudioContext | null = null;
  private minuteries: ReturnType<typeof setInterval>[] = [];
  private raison: FinEnregistrement = 'ok';

  get actif() {
    return this.enregistreur?.state === 'recording';
  }

  /** Lève une erreur si le micro est refusé ou absent. */
  async start(o: OptionsEnregistrement) {
    this.flux = await navigator.mediaDevices.getUserMedia({ audio: true });
    const morceaux: Blob[] = [];
    const enregistreur = new MediaRecorder(this.flux);
    this.enregistreur = enregistreur;
    this.raison = 'ok';
    enregistreur.ondataavailable = e => { if (e.data.size) morceaux.push(e.data); };
    enregistreur.onstop = () => {
      const raison = this.raison;
      this.nettoyer();
      o.onFin(raison === 'ok' && morceaux.length ? new Blob(morceaux, { type: enregistreur.mimeType }) : null, raison);
    };
    enregistreur.start();

    let secondes = 0;
    this.minuteries.push(setInterval(() => {
      o.onSeconde?.(++secondes);
      if (secondes >= o.maxSecondes) this.stop();
    }, 1000));

    if (o.mainsLibres) this.surveillerSilence();
  }

  /** Termine l'enregistrement ; `annuler` jette l'audio. */
  stop(annuler = false) {
    if (!this.enregistreur || this.enregistreur.state === 'inactive') return;
    if (annuler) this.raison = 'annule';
    this.enregistreur.stop();
  }

  private surveillerSilence() {
    this.contexte = new AudioContext();
    const analyseur = this.contexte.createAnalyser();
    analyseur.fftSize = 1024;
    this.contexte.createMediaStreamSource(this.flux!).connect(analyseur);
    const echantillons = new Float32Array(analyseur.fftSize);

    const debut = Date.now();
    let parole = 0;          // durée de parole cumulée
    let derniereParole = 0;  // instant de la dernière parole entendue

    this.minuteries.push(setInterval(() => {
      analyseur.getFloatTimeDomainData(echantillons);
      let somme = 0;
      for (const v of echantillons) somme += v * v;
      const niveau = Math.sqrt(somme / echantillons.length);
      const maintenant = Date.now();

      if (niveau > SEUIL_PAROLE) {
        parole += 100;
        derniereParole = maintenant;
      }
      const aParle = parole >= 300;
      if (aParle && maintenant - derniereParole > SILENCE_FIN_MS) {
        this.stop();
      } else if (!aParle && maintenant - debut > ATTENTE_MAX_MS) {
        this.raison = 'silence';
        this.enregistreur?.stop();
      }
    }, 100));
  }

  private nettoyer() {
    this.minuteries.forEach(m => clearInterval(m));
    this.minuteries = [];
    this.flux?.getTracks().forEach(t => t.stop());
    this.flux = null;
    void this.contexte?.close();
    this.contexte = null;
    this.enregistreur = null;
  }
}
