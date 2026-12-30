import { existsSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import type { DiagnosticHumalis } from './diagnostics.js';

export interface DemandeDeVerification {
  numero: number;
  source: string;
  chemin?: string;
  /** Les documents ouverts dans l'éditeur, même pas enregistrés, par chemin. */
  ouverts: Map<string, string>;
  /** Dossiers racines de l'espace de travail ouvert, s'il y en a. */
  racinesEspace?: readonly string[];
}
export interface ReponseDeVerification { numero: number; diagnostics: DiagnosticHumalis[] }

interface Attente { demande: Omit<DemandeDeVerification, 'numero'>; rendre: (diagnostics: DiagnosticHumalis[]) => void }

/**
 * Vérifie dans un fil à part : une demande à la fois, et pour chaque document seulement la dernière. Sans ce fil (son fichier
 * manque, il s'arrête), la vérification se fait ici, comme avant : une erreur se voit toujours.
 */
export class VerificationAPart {
  private fil: Worker | undefined;
  private numero = 0;
  private enCours: (Attente & { cle: string }) | undefined;
  private readonly enAttente = new Map<string, Attente>();

  constructor(fichier: string, private readonly ici: (demande: Omit<DemandeDeVerification, 'numero'>) => DiagnosticHumalis[]) {
    if (!existsSync(fichier)) return;
    const fil = new Worker(fichier);
    this.fil = fil;
    fil.unref();
    fil.on('message', ({ numero, diagnostics }: ReponseDeVerification) => {
      if (numero !== this.numero || !this.enCours) return;
      const { rendre } = this.enCours;
      this.enCours = undefined;
      rendre(diagnostics);
      this.suivante();
    });
    fil.on('error', (erreur) => { console.error('Humalis (vérification à part) :', erreur); this.sansFil(); });
    fil.on('exit', () => this.sansFil());
  }

  demander(cle: string, demande: Attente['demande'], rendre: Attente['rendre']): void {
    if (!this.fil) { rendre(this.ici(demande)); return; }
    this.enAttente.delete(cle);
    this.enAttente.set(cle, { demande, rendre });
    this.suivante();
  }

  /** Le document est fermé : sa demande ne sert plus. */
  oublier(cle: string): void { this.enAttente.delete(cle); }

  fermer(): void {
    const { fil } = this;
    this.fil = undefined;
    this.enCours = undefined;
    this.enAttente.clear();
    void fil?.terminate();
  }

  private suivante(): void {
    if (!this.fil || this.enCours) return;
    const [premiere] = this.enAttente;
    if (!premiere) return;
    const [cle, attente] = premiere;
    this.enAttente.delete(cle);
    this.enCours = { ...attente, cle };
    this.numero += 1;
    this.fil.postMessage({ numero: this.numero, ...attente.demande } satisfies DemandeDeVerification);
  }

  /** Le fil s'est arrêté : ce qui attendait se vérifie ici. */
  private sansFil(): void {
    if (!this.fil) return;
    this.fil = undefined;
    const restes = [...(this.enCours && !this.enAttente.has(this.enCours.cle) ? [this.enCours] : []), ...this.enAttente.values()];
    this.enCours = undefined;
    this.enAttente.clear();
    for (const { demande, rendre } of restes) rendre(this.ici(demande));
  }
}
