import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { dossierDEssai } from './aide-installation.js';
import { jouer, preparerServeur } from './revue-400/aide-essais.js';

/**
 * La passerelle d'une source à jeton secret, avec des routes à trou (« objets/:objet ») : une route publique ne prend
 * jamais la place d'une route réservée, quelle que soit l'écriture de l'adresse, et « lire un » n'ouvre pas la liste.
 */
const PROGRAMME = (port: number) => `serveur "atelier" :
    donnee fiche :
        nom : texte
    route "fiches" :
        connecte peut lire fiche
        connecte peut creer fiche
        connecte peut faire "chercher" sur fiche avec equipe : texte :
            envoyer requete vers "equipes/{equipe}/objets" de la source "depot" dans reponse
            changer fiche.nom par "cherché"
    emails
    inscription libre comme membre vers "confirmation"

source "depot" :
    adresse "https://localhost:${port}/v1"
    jeton secret depuis l'environnement "DEPOT_CLE" dans l'entete "X-Cle"
    donnee objet :
        id : texte
        nom : texte
    route "objets/:objet" :
        tout le monde peut lire un objet
    route "objets/prives" :
        seul admin peut lire une liste de objet
    route "equipes/:equipe/objets" :
        connecte peut lire une liste de objet
        seul admin peut supprimer objet
    route "livres" :
        seul admin peut lire une liste de objet
        tout le monde peut lire un objet
    route "reglage" :
        tout le monde peut lire un objet
    route "clients" :
        tout le monde peut lire un objet

page "accueil" avec parametre equipe :
    variable objets = []
    variable reglage = rien
    titre "Objets"
    quand la page se charge :
        envoyer requete vers "equipes/{equipe}/objets" de la source "depot" dans objets
        envoyer requete vers "reglage" de la source "depot" dans reglage
    pour chaque o dans objets :
        texte o.nom

page "confirmation" :
    titre "Votre compte"
    quand la page se charge :
        confirmer mon adresse
`;

type Cas = { statut: number; chemin: string | null };

describe('passerelle : les droits d’une route à trou', () => {
  let r: Record<string, Cas>;
  beforeAll(async () => {
    const port = await new Promise<number>((ok) => {
      const s = createServer().listen(0, '127.0.0.1', () => {
        const libre = (s.address() as { port: number }).port;
        s.close(() => ok(libre));
      });
    });
    const tls = dossierDEssai('humalis-passerelle-routes-tls');
    mkdirSync(tls, { recursive: true });
    execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', join(tls, 'cle.pem'), '-out', join(tls, 'cert.pem'), '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost'], { stdio: 'pipe' });
    r = jouer('../passerelle-routes-attaques.mjs', [preparerServeur(PROGRAMME(port), 'passerelle-routes'), String(port), join(tls, 'cert.pem'), join(tls, 'cle.pem')]) as typeof r;
  }, 900_000);

  it('la route publique et la route à trou répondent, la valeur arrive en un seul morceau', () => {
    expect(r.publique).toEqual({ statut: 200, chemin: '/v1/objets/abc' });
    expect(r.equipe).toEqual({ statut: 200, chemin: '/v1/equipes/a%20b%3F/objets' });
    expect(r.supprimerAdmin).toEqual({ statut: 200, chemin: '/v1/equipes/bleue/objets/7' });
    expect(r.priveAdmin).toEqual({ statut: 200, chemin: '/v1/objets/prives' });
  });

  it('une route réservée reste réservée, même déclarée après une route à trou qui lui ressemble', () => {
    for (const cas of ['prive', 'priveMajuscules', 'priveBarre', 'priveEncode', 'equipeVisiteur', 'supprimerConnecte', 'livres']) {
      expect(r[cas]!.chemin, cas).toBeNull();
      expect(r[cas]!.statut, cas).toBeGreaterThanOrEqual(400);
    }
    expect(r.livre).toEqual({ statut: 200, chemin: '/v1/livres/3' });
    // « lire un … » s'ouvre sans identifiant seulement si une page le lit ainsi ; sinon ce serait peut-être une liste.
    expect(r.reglage).toEqual({ statut: 200, chemin: '/v1/reglage' });
    expect(r.client).toEqual({ statut: 200, chemin: '/v1/clients/3' });
    expect(r.clients!.chemin).toBeNull();
    expect(r.clients!.statut).not.toBe(200);
  });

  it('une suppression porte sa confirmation jusqu’à l’API, et seulement pour qui en a le droit', () => {
    const s = r as unknown as Record<string, { statut: number; recu: [string, string | null, string] | null }>;
    expect(s.confirme).toEqual({ statut: 200, recu: ['DELETE', 'application/json', '{"confirmation":"Atelier","creeLe":"x"}'] });
    for (const cas of ['sansCorps', 'corpsVide']) expect(s[cas], cas).toEqual({ statut: 200, recu: ['DELETE', null, ''] });
    for (const cas of ['confirmeMembre', 'confirmeVisiteur', 'malForme', 'enorme']) {
      expect(s[cas]!.recu, cas).toBeNull();
      expect(s[cas]!.statut, cas).toBeGreaterThanOrEqual(400);
    }
  });

  it('une action du serveur appelle la source avec la valeur en un seul morceau, jamais une autre adresse', () => {
    expect(r.action).toEqual({ statut: 200, chemin: '/v1/equipes/a%20b%3F/objets' });
    for (const cas of ['actionBarre', 'actionDeuxPoints', 'actionVide']) {
      expect(r[cas]!.chemin, cas).toBeNull();
      expect(r[cas]!.statut, cas).toBeGreaterThanOrEqual(400);
    }
  });

  it('aucune écriture de l’adresse ne fait passer une route réservée pour la valeur d’une route ouverte', () => {
    const ecritures = Object.entries(r.ecritures as unknown as Record<string, Cas>);
    expect(ecritures.length).toBeGreaterThan(30);
    expect(ecritures.filter(([, cas]) => cas.chemin !== null)).toEqual([]);
  });

  it('une valeur ordinaire passe : accents, espace, « % », « ; », « # »', () => {
    for (const [valeur, cas] of Object.entries(r.valeurs as unknown as Record<string, Cas>)) expect(cas, valeur).toEqual({ statut: 200, chemin: '/v1/objets/' + encodeURIComponent(valeur) });
  });

  it('« .. », une barre encodée et un morceau en trop ne sortent pas de la route', () => {
    for (const cas of ['deuxPoints', 'deuxPointsEncodes', 'barreEncodee', 'morceauVide', 'enTrop']) {
      expect(r[cas]!.chemin, cas).toBeNull();
      expect(r[cas]!.statut, cas).toBeGreaterThanOrEqual(400);
    }
  });
});
