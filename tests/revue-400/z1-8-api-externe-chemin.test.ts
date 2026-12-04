import { beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { dossierDEssai } from '../aide-installation.js';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * R400-Z1-8 (revue de sécurité de la 4.0.0, zone 1). Dans l'adresse d'une API externe, une valeur placée après l'hôte
 * est encodée, mais « .. » et « . » ne changent pas à l'encodage : « https://…/v1/objets/{cle}/detail » avec la clé
 * « .. » devient « /v1/objets/../detail », que le serveur appelle comme « /v1/detail ». La personne choisit ainsi une
 * autre adresse de l'API que celle écrite dans le programme (avec la clé secrète de la source, s'il y en a une).
 * L'essai demande openssl (un certificat pour « localhost », le temps de l'essai).
 */
const PROGRAMME = (port: number) => `serveur "fiches" :
    donnee fiche :
        nom : texte
        externe : texte
    route "fiches" :
        connecte peut lire fiche
        seul admin peut modifier fiche
        connecte peut faire "completer" sur fiche avec cle : texte :
            envoyer requete vers "https://localhost:${port}/v1/objets/{cle}/detail" dans reponse
            changer fiche.externe par reponse.valeur

source "depot" :
    adresse "https://localhost:${port}/v1"
    jeton secret depuis l'environnement "DEPOT_CLE" dans l'entete "X-Cle"
    donnee objet :
        nom : texte
    route "objets" :
        connecte peut lire une liste de objet

page "accueil" :
    variable objets = []
    titre "Fiches"
    quand la page se charge :
        envoyer requete vers "objets" de la source "depot" dans objets
`;

describe('R400-Z1-8 : une valeur ne change pas le chemin d’une API externe', () => {
  let r: Record<string, { statut: number; cheminRecu: string | null; externe: string | null }>;
  let passerelle: Record<string, { statut: number; cheminRecu: string | null; cleRecue: boolean }>;
  let autres: Record<string, { statut: number; cheminRecu: string | null; externe: string | null }>;

  beforeAll(async () => {
    const port = await new Promise<number>((ok) => {
      const s = createServer().listen(0, '127.0.0.1', () => {
        const libre = (s.address() as { port: number }).port;
        s.close(() => ok(libre));
      });
    });
    const tls = dossierDEssai('humalis-revue-400-z1-8-tls');
    mkdirSync(tls, { recursive: true });
    execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', join(tls, 'cle.pem'), '-out', join(tls, 'cert.pem'), '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost'], { stdio: 'pipe' });
    const dossier = preparerServeur(PROGRAMME(port), 'z1-8');
    const releve = jouer('./z1-8-api-externe-chemin.mjs', [dossier, String(port), join(tls, 'cert.pem'), join(tls, 'cle.pem')]) as Releve;
    r = releve as typeof r;
    passerelle = releve.passerelle as typeof passerelle;
    autres = releve.autres as typeof autres;
  }, 900_000);

  it('le témoin : une clé ordinaire appelle l’adresse écrite dans le programme', () => {
    expect(r.temoin).toEqual({ statut: 200, cheminRecu: '/v1/objets/abc/detail', externe: 'fiche publique' });
  });

  it('« .. » et « . » ne font pas appeler une autre adresse de l’API', () => {
    // Refusée par le serveur, ou envoyée comme un nom d'objet : jamais une autre adresse.
    for (const cas of ['deuxPoints', 'unPoint'] as const) {
      expect(r[cas]!.cheminRecu === null || /^\/v1\/objets\/[^/]+\/detail$/.test(r[cas]!.cheminRecu!), cas + ' : ' + r[cas]!.cheminRecu).toBe(true);
      expect(String(r[cas]!.externe), cas).not.toContain('AUTRE ADRESSE');
    }
  });

  it('les autres écritures (encodées, avec une barre, vides) ne sortent pas non plus de l’adresse écrite', () => {
    expect(Object.keys(autres)).toHaveLength(6);
    for (const [cas, a] of Object.entries(autres)) {
      expect(a.cheminRecu === null || /^\/v1\/objets\/[^/]+\/detail$/.test(a.cheminRecu), cas + ' : ' + a.cheminRecu).toBe(true);
      expect(String(a.externe), cas).not.toContain('AUTRE ADRESSE');
      expect(a.statut, cas).toBeLessThan(500);
    }
    // Une barre dans la valeur : refusée, plutôt qu'envoyée encodée (« ..%2Fprive ») à une API qui la décoderait.
    for (const cas of ['deuxPointsBarre', 'barreDeuxPoints']) expect(autres[cas], cas).toEqual({ statut: 400, cheminRecu: null, externe: null });
    expect(r.barre).toEqual({ statut: 400, cheminRecu: null, externe: null });
    // Une valeur ordinaire, dans les paramètres de l'adresse cette fois, n'est pas concernée (voir le témoin).
  });

  it('la passerelle d’une source à clé secrète : le témoin appelle l’adresse de la route, avec la clé', () => {
    expect(passerelle.temoin).toEqual({ statut: 200, cheminRecu: '/v1/objets/abc', cleRecue: true });
  });

  it('par la passerelle, « .. » (écrit tel quel ou encodé) ne fait pas partir la clé secrète vers une autre adresse', () => {
    expect(Object.keys(passerelle)).toHaveLength(6);
    for (const [cas, p] of Object.entries(passerelle)) {
      if (cas === 'temoin') continue;
      expect(p.cheminRecu === null || /^\/v1\/objets\/[^/]+$/.test(p.cheminRecu), cas + ' : ' + p.cheminRecu).toBe(true);
      expect(p.statut, cas).toBeLessThan(500);
    }
  });
});
