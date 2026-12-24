/**
 * Le serveur est-il joignable ? Une seule réponse pour toute l'application, avec « pages gardees sur l'appareil ».
 *
 *  - le système dit qu'il n'y a aucun réseau : hors ligne tout de suite ;
 *  - sinon, trois échecs de suite sans réponse, en trente secondes. Des appels ratés ensemble (moins de 0,8 seconde) comptent pour un ;
 *  - après le premier échec, une petite question part toute seule : 1 seconde, puis 3 secondes plus tard ;
 *  - hors ligne, elle repart après 5 secondes, 15 secondes, puis toutes les 30 ;
 *  - une seule réponse suffit pour revenir. Ce qui est affiché tient au moins cinq secondes, pour ne pas clignoter.
 *
 * Le temps est donné par celui qui appelle. Le même calcul est écrit en Swift, en Kotlin et en C# ; tests/donnees/etat-serveur.json
 * les vérifie tous.
 */
export const REGLE_ETAT_JS = String.raw`
const GROUPE_ECHECS = 800, FENETRE_ECHECS = 30000, ECHECS_DE_SUITE = 3, POSES = [1000, 3000], RELANCES = [5000, 15000, 30000], TENUE = 5000;
class EtatServeur {
  horsLigne = false; affiche = false;
  /** L'heure de la prochaine question ; rien quand tout va bien, ou pendant une question. */
  prochaine = null;
  echecs = []; posees = 0; enQuestion = false; change = -Infinity;
  /** La question part. */
  poser() { this.enQuestion = true; this.prochaine = null; }
  /** Un appel, ou la question, est resté sans réponse du serveur. */
  echec(t, question = false) {
    if (question) this.enQuestion = false;
    if (this.horsLigne) {
      if (question) this.prochaine = t + RELANCES[Math.min(this.posees++, RELANCES.length - 1)];
    } else {
      const dernier = this.echecs.at(-1);
      this.echecs = this.echecs.filter((e) => t - e <= FENETRE_ECHECS);
      if (dernier === undefined || t - dernier >= GROUPE_ECHECS) this.echecs.push(t);
      if (this.echecs.length >= ECHECS_DE_SUITE) this.couper(t);
      else if (question || (this.prochaine === null && !this.enQuestion)) this.prochaine = t + POSES[Math.min(this.posees++, POSES.length - 1)];
    }
    this.montrer(t);
  }
  couper(t) {
    this.horsLigne = true; this.echecs = []; this.posees = 1;
    if (!this.enQuestion) this.prochaine = t + RELANCES[0];
  }
  /** Le serveur a répondu, même par un refus. Rend vrai si quelque chose avait manqué. */
  reussite(t) {
    const revenu = this.horsLigne || this.echecs.length > 0;
    this.horsLigne = false; this.echecs = []; this.posees = 0; this.prochaine = null; this.enQuestion = false;
    this.montrer(t);
    return revenu;
  }
  /** Ce que dit le système : son « il y a du réseau » n'est pas une preuve, la question part. */
  reseau(present, t) {
    if (present) return this.demander(t);
    if (!this.horsLigne) this.couper(t);
    this.montrer(t);
  }
  /** Le réseau revient, la personne revient : la question part sans attendre, si quelque chose a manqué. */
  demander(t) {
    if ((this.horsLigne || this.echecs.length > 0) && !this.enQuestion) this.prochaine = t;
    this.montrer(t);
  }
  montrer(t) { if (this.affiche !== this.horsLigne && t - this.change >= TENUE) { this.affiche = this.horsLigne; this.change = t; } }
  /** Dans combien de temps l'affichage pourra suivre ; rien s'il est juste. */
  retard(t) { return this.affiche === this.horsLigne ? null : Math.max(0, this.change + TENUE - t); }
}
`;
