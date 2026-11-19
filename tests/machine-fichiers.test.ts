import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Machine } from '../src/machine/machine.js';
import { demarrer, type MachineLancee } from '../src/machine/lancer.js';

/**
 * Les fichiers des données dans la machine (« humalis lancer ») : la même API que le serveur produit (formulaire
 * multipart, { nom, type, taille, adresse }, GET /:id/<champ> avec les plages, DELETE), les fichiers gardés en mémoire
 * avec une limite totale, dite dans le panneau.
 */
const SOURCE = `serveur "medias" :
    donnee tome par compte :
        serie : texte
        numero : nombre
        fichier : fichier accepte ".cbz", ".pdf" avec maximum 4 Ko
    route "tomes" :
        connecte peut lire tome
        connecte peut creer tome
        connecte peut supprimer tome

page "accueil" :
    titre "Accueil"
`;

/** Un formulaire multipart écrit à la main : des champs, puis un fichier. */
function formulaire(champs: Record<string, string>, fichier?: { nom: string; octets: Buffer }) {
  const limite = 'limite-humalis-essai';
  const morceaux: Buffer[] = [];
  for (const [nom, valeur] of Object.entries(champs)) morceaux.push(Buffer.from(`--${limite}\r\nContent-Disposition: form-data; name="${nom}"\r\n\r\n${valeur}\r\n`));
  if (fichier) morceaux.push(Buffer.from(`--${limite}\r\nContent-Disposition: form-data; name="fichier"; filename="${fichier.nom}"\r\nContent-Type: application/octet-stream\r\n\r\n`), fichier.octets, Buffer.from('\r\n'));
  morceaux.push(Buffer.from(`--${limite}--\r\n`));
  return { brut: new Uint8Array(Buffer.concat(morceaux)), type: `multipart/form-data; boundary=${limite}` };
}

const contenu = Buffer.from(Array.from({ length: 3000 }, (_, i) => (i * 7) % 256));

async function preparer() {
  const machine = new Machine({ adresse: () => 'http://localhost:5173' });
  const resultat = await machine.charger(SOURCE);
  if (!resultat.ok) throw new Error(machine.erreurs);
  const serveur = machine.serveur!;
  await serveur.creerCompteDEssai('bob@essai.test', 'membre', 'Essai-Solide-2026!');
  const jeton = async (email: string, motDePasse: string) => {
    // Comme un navigateur : la première lecture pose le jeton CSRF, la connexion le renvoie.
    const amorce = await machine.traiter({ methode: 'GET', chemin: '/auth/me', requete: new URLSearchParams(), entetes: {} });
    const csrf = /astratra_csrf=([^;]+)/.exec(([] as string[]).concat(amorce.entetes['set-cookie'] ?? []).join(';'))![1]!;
    const r = await machine.traiter({ methode: 'POST', chemin: '/auth/login', requete: new URLSearchParams(), entetes: { cookie: `astratra_csrf=${csrf}`, 'x-csrf-token': csrf }, corps: { email, password: motDePasse } });
    return `Bearer ${JSON.parse(String(r.corps)).data.token}`;
  };
  const admin = await jeton('admin@machine.humalis', serveur.comptesDEssai[0]!.motDePasse);
  const bob = await jeton('bob@essai.test', 'Essai-Solide-2026!');
  const appel = async (methode: string, chemin: string, autorisation?: string, envoi?: { brut: Uint8Array; type: string }, plus: Record<string, string> = {}) => {
    const r = await machine.traiter({ methode, chemin, requete: new URLSearchParams(), entetes: { ...(autorisation ? { authorization: autorisation } : {}), ...(envoi ? { 'content-type': envoi.type } : {}), ...plus }, ...(envoi ? { brut: envoi.brut } : {}) });
    let json: unknown;
    try { json = typeof r.corps === 'string' && r.corps !== '' ? JSON.parse(r.corps) : undefined; } catch { json = undefined; }
    return { ...r, json: json as Record<string, unknown> };
  };
  return { machine, admin, bob, appel };
}

describe('les fichiers des données dans la machine', () => {
  it('envoi, lecture, plages, séparation par compte et suppression, comme le serveur produit', async () => {
    const { admin, bob, appel } = await preparer();
    const cree = await appel('POST', '/api/tomes', admin, formulaire({ serie: 'Frieren', numero: '1' }, { nom: 'tome-1.cbz', octets: contenu }));
    expect(cree.statut).toBe(201);
    expect(cree.json).toMatchObject({ serie: 'Frieren', numero: 1 });
    const id = String(cree.json.id);
    expect(cree.json.fichier).toEqual({ nom: 'tome-1.cbz', type: 'application/vnd.comicbook+zip', taille: 3000, adresse: `/api/tomes/${id}/fichier` });

    const liste = await appel('GET', '/api/tomes', admin);
    expect(JSON.stringify(liste.json)).not.toContain('"cle"');
    expect((await appel('GET', '/api/tomes', bob)).json).toEqual([]);

    const fichier = await appel('GET', `/api/tomes/${id}/fichier`, admin);
    expect(fichier.statut).toBe(200);
    expect(Buffer.from(fichier.corps as Uint8Array).equals(contenu)).toBe(true);
    expect(fichier.entetes).toMatchObject({ 'content-type': 'application/vnd.comicbook+zip', 'content-disposition': "attachment; filename*=UTF-8''tome-1.cbz", 'accept-ranges': 'bytes' });
    const plage = await appel('GET', `/api/tomes/${id}/fichier`, admin, undefined, { range: 'bytes=10-19' });
    expect(plage.statut).toBe(206);
    expect(Buffer.from(plage.corps as Uint8Array).equals(contenu.subarray(10, 20))).toBe(true);
    expect(plage.entetes['content-range']).toBe('bytes 10-19/3000');
    expect((await appel('GET', `/api/tomes/${id}/fichier`, bob)).statut).toBe(404);

    expect((await appel('DELETE', `/api/tomes/${id}`, admin)).statut).toBe(204);
    expect((await appel('GET', `/api/tomes/${id}/fichier`, admin)).statut).toBe(404);
  });

  it('refuse une extension, un fichier trop gros, du JSON, un champ manquant ; rien n’est gardé', async () => {
    const { machine, admin, appel } = await preparer();
    expect((await appel('POST', '/api/tomes', admin, formulaire({ serie: 'a', numero: '1' }, { nom: 'virus.exe', octets: contenu }))).statut).toBe(415);
    const gros = await appel('POST', '/api/tomes', admin, formulaire({ serie: 'a', numero: '1' }, { nom: 'gros.cbz', octets: Buffer.alloc(9000) }));
    expect([gros.statut, gros.json.erreur]).toEqual([413, 'ce fichier dépasse 4 Ko']);
    const json = await machine.traiter({ methode: 'POST', chemin: '/api/tomes', requete: new URLSearchParams(), entetes: { authorization: admin }, corps: { serie: 'a', numero: 1 } });
    expect(json.statut).toBe(400);
    expect((await appel('POST', '/api/tomes', admin, formulaire({ serie: 'a' }, { nom: 'a.cbz', octets: contenu }))).statut).toBe(400);
    expect(machine.serveur!.octetsDesFichiers()).toBe(0);
  });

  it('la limite totale des fichiers en mémoire est dite dans le panneau', async () => {
    const { machine } = await preparer();
    expect(machine.limites()).toContainEqual(expect.objectContaining({ fonction: 'fichiers des données', traitement: 'memoire' }));
  });
});

let lancee: MachineLancee | undefined;
let dossier: string | undefined;
afterEach(async () => {
  await lancee?.arreter();
  lancee = undefined;
  if (dossier) rmSync(dossier, { recursive: true, force: true });
  dossier = undefined;
});

describe('humalis lancer : un vrai envoi de fichier', () => {
  it('reçoit le formulaire sur un vrai port et sert le fichier', async () => {
    dossier = mkdtempSync(join(tmpdir(), 'humalis-lancer-fichiers-'));
    const fichier = join(dossier, 'app.humalis');
    writeFileSync(fichier, SOURCE);
    lancee = await demarrer(fichier, { port: 0, ouvrir: false, dire: () => undefined });
    const base = lancee!.adresse;
    const motDePasse = lancee!.machine.serveur!.comptesDEssai[0]!.motDePasse;
    const csrf = /astratra_csrf=([^;]+)/.exec((await fetch(`${base}/auth/me`)).headers.getSetCookie().join(';'))![1]!;
    const connexion = await (await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: `astratra_csrf=${csrf}`, 'x-csrf-token': csrf }, body: JSON.stringify({ email: 'admin@machine.humalis', password: motDePasse }) })).json();
    const autorisation = { authorization: `Bearer ${connexion.data.token}` };
    const envoi = new FormData();
    envoi.append('serie', 'Frieren');
    envoi.append('numero', '2');
    envoi.append('fichier', new Blob([contenu]), 'tome-2.pdf');
    const cree = await fetch(`${base}/api/tomes`, { method: 'POST', headers: autorisation, body: envoi });
    expect(cree.status).toBe(201);
    const fiche = await cree.json();
    expect(fiche.fichier).toMatchObject({ nom: 'tome-2.pdf', type: 'application/pdf', taille: 3000 });
    const lu = await fetch(`${base}${fiche.fichier.adresse}`, { headers: autorisation });
    expect(lu.headers.get('content-disposition')).toBe("inline; filename*=UTF-8''tome-2.pdf");
    expect(Buffer.from(await lu.arrayBuffer()).equals(contenu)).toBe(true);
  });
});
