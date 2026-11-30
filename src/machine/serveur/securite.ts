/**
 * La double authentification et les clés d'accès dans la machine (humalis lancer), sur le contrat du serveur
 * produit (src/cibles/serveur/securite.ts) : les mêmes adresses, les mêmes réponses, pour que la page ne voie pas la
 * différence. Tout reste en mémoire et disparaît à l'arrêt.
 *
 * La machine tourne aussi dans le navigateur (l'aperçu) : tout passe par WebCrypto (crypto.subtle), jamais par
 * node:crypto. Le code à six chiffres suit la RFC 6238 (SHA-1, 30 secondes) ; une clé d'accès est vérifiée pour de vrai
 * (CBOR de l'attestation, clé COSE, signature ES256, RS256 ou Ed25519), comme le ferait le serveur.
 */

const PAS = 30;
const CHIFFRES = 6;
const ESSAIS = 5;
const BLOCAGE = 15 * 60 * 1000;
const DUREE_ETAPE = 5 * 60 * 1000;
const NOMBRE_CODES = 10;
const CODE_TOTP = /^\d{6}$/;
const CODE_SECOURS = /^[0-9a-f]{4}-[0-9a-f]{4}$/i;

const subtle = () => globalThis.crypto.subtle;
const aleatoire = (n: number): Uint8Array => globalThis.crypto.getRandomValues(new Uint8Array(n));
const hex = (o: Uint8Array): string => [...o].map((b) => b.toString(16).padStart(2, '0')).join('');

export function enBase64Url(o: Uint8Array): string {
  return btoa(String.fromCharCode(...o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function deBase64Url(t: string): Uint8Array {
  const b = t.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b.padEnd(Math.ceil(b.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function enBase32(octets: Uint8Array): string {
  let bits = 0;
  let valeur = 0;
  let texte = '';
  for (const octet of octets) {
    valeur = (valeur << 8) | octet;
    bits += 8;
    while (bits >= 5) {
      texte += ALPHABET[(valeur >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) texte += ALPHABET[(valeur << (5 - bits)) & 31];
  return texte;
}

/** Le code d'un pas de temps (RFC 4226, tronqué à six chiffres). */
export async function codeDuPas(secret: Uint8Array, pas: number): Promise<string> {
  const compteur = new Uint8Array(8);
  new DataView(compteur.buffer).setBigUint64(0, BigInt(pas));
  const cle = await subtle().importKey('raw', secret as BufferSource, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const empreinte = new Uint8Array(await subtle().sign('HMAC', cle, compteur));
  const debut = empreinte[empreinte.length - 1]! & 0x0f;
  const nombre = new DataView(empreinte.buffer).getUint32(debut) & 0x7fffffff;
  return String(nombre).slice(-CHIFFRES).padStart(CHIFFRES, '0');
}

/** Le code du moment : le panneau de la machine le montre, pour se connecter sans application d'authentification. */
export const codeDuMoment = (secret: Uint8Array, maintenant: number) => codeDuPas(secret, Math.floor(maintenant / 1000 / PAS));

async function pasDuCode(secret: Uint8Array, code: string, maintenant: number): Promise<number | null> {
  const courant = Math.floor(maintenant / 1000 / PAS);
  let trouve: number | null = null;
  for (const pas of [courant - 1, courant, courant + 1]) if (pas >= 0 && (await codeDuPas(secret, pas)) === code) trouve = pas;
  return trouve;
}

async function empreinte(texte: string): Promise<string> {
  return hex(new Uint8Array(await subtle().digest('SHA-256', new TextEncoder().encode(texte))));
}

// ─── CBOR (RFC 8949), juste ce que WebAuthn emploie ───────────────────────────

type ValeurCbor = number | Uint8Array | string | ValeurCbor[] | Map<ValeurCbor, ValeurCbor> | boolean | null | undefined;

/** Lit une valeur CBOR ; rend aussi où elle finit (une clé COSE est suivie d'autres octets dans authData). */
export function lireCbor(octets: Uint8Array, debut = 0): { valeur: ValeurCbor; fin: number } {
  let i = debut;
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  const longueur = (info: number): number => {
    if (info < 24) return info;
    if (info === 24) return octets[i++]!;
    if (info === 25) { const n = vue.getUint16(i); i += 2; return n; }
    if (info === 26) { const n = vue.getUint32(i); i += 4; return n; }
    if (info === 27) { const n = Number(vue.getBigUint64(i)); i += 8; return n; }
    throw new Error('CBOR : longueur indéfinie non prise en charge');
  };
  const lire = (): ValeurCbor => {
    if (i >= octets.length) throw new Error('CBOR : données tronquées');
    const tete = octets[i++]!;
    const genre = tete >> 5;
    const info = tete & 31;
    switch (genre) {
      case 0: return longueur(info);
      case 1: return -1 - longueur(info);
      case 2: { const n = longueur(info); const v = octets.slice(i, i + n); i += n; return v; }
      case 3: { const n = longueur(info); const v = new TextDecoder().decode(octets.slice(i, i + n)); i += n; return v; }
      case 4: { const n = longueur(info); return Array.from({ length: n }, lire); }
      case 5: { const n = longueur(info); const m = new Map<ValeurCbor, ValeurCbor>(); for (let k = 0; k < n; k++) { const cle = lire(); m.set(cle, lire()); } return m; }
      case 7: return info === 20 ? false : info === 21 ? true : info === 22 ? null : undefined;
      default: throw new Error('CBOR : genre non pris en charge');
    }
  };
  const valeur = lire();
  return { valeur, fin: i };
}

// ─── WebAuthn ────────────────────────────────────────────────────────────────

interface CleEnregistree { id: string; compte: string; jwk: JsonWebKey; alg: number; compteur: number; nom: string; creeLe: number }

/** La clé publique COSE d'une clé d'accès, en JWK : EC2 P-256 (ES256), RSA (RS256) ou OKP Ed25519. */
function jwkDeCose(cose: ValeurCbor): { jwk: JsonWebKey; alg: number } {
  if (!(cose instanceof Map)) throw new Error('clé COSE illisible');
  const kty = cose.get(1);
  const alg = Number(cose.get(3));
  const octetsDe = (k: number) => {
    const v = cose.get(k);
    if (!(v instanceof Uint8Array)) throw new Error('clé COSE incomplète');
    return enBase64Url(v);
  };
  if (kty === 2 && alg === -7) return { jwk: { kty: 'EC', crv: 'P-256', x: octetsDe(-2), y: octetsDe(-3) }, alg };
  if (kty === 3 && alg === -257) return { jwk: { kty: 'RSA', n: octetsDe(-1), e: octetsDe(-2) }, alg };
  if (kty === 1 && alg === -8) return { jwk: { kty: 'OKP', crv: 'Ed25519', x: octetsDe(-2) }, alg };
  throw new Error(`algorithme de clé non pris en charge (${alg})`);
}

/** Une signature ECDSA arrive en DER ; WebCrypto la veut en r||s, 32 octets chacun. */
function derVersBrut(der: Uint8Array): Uint8Array {
  let i = 2;
  const entier = () => {
    if (der[i++] !== 0x02) throw new Error('signature ECDSA illisible');
    const n = der[i++]!;
    let v = der.slice(i, i + n);
    i += n;
    while (v.length > 32 && v[0] === 0) v = v.slice(1);
    const plein = new Uint8Array(32);
    plein.set(v, 32 - v.length);
    return plein;
  };
  const r = entier();
  const s = entier();
  const brut = new Uint8Array(64);
  brut.set(r, 0);
  brut.set(s, 32);
  return brut;
}

async function verifierSignature(cle: CleEnregistree, donnees: Uint8Array, signature: Uint8Array): Promise<boolean> {
  if (cle.alg === -7) {
    const k = await subtle().importKey('jwk', cle.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return subtle().verify({ name: 'ECDSA', hash: 'SHA-256' }, k, derVersBrut(signature) as BufferSource, donnees as BufferSource);
  }
  if (cle.alg === -257) {
    const k = await subtle().importKey('jwk', cle.jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return subtle().verify('RSASSA-PKCS1-v1_5', k, signature as BufferSource, donnees as BufferSource);
  }
  const k = await subtle().importKey('jwk', cle.jwk, { name: 'Ed25519' }, false, ['verify']);
  return subtle().verify('Ed25519', k, signature as BufferSource, donnees as BufferSource);
}

// ─── Le service ──────────────────────────────────────────────────────────────

export class Refus extends Error {
  constructor(readonly statut: number, message: string, readonly plus: Record<string, unknown> = {}) {
    super(message);
  }
}

interface LigneDouble { secret: Uint8Array; actif: boolean; dernierPas: number; echecs: number; bloqueJusqua: number; codes: Set<string> }

export interface CompteSecurite { id: string; email: string; passwordHash: string | null }

export class SecuriteMachine {
  private readonly double = new Map<string, LigneDouble>();
  private readonly cles = new Map<string, CleEnregistree>();
  private readonly defis = new Map<string, { defi: string; fin: number }>();
  private readonly etapes = new Map<string, { compte: string; fin: number }>();

  constructor(
    private readonly nom: string,
    /** L'adresse du site (http://localhost:5173) : son origine et son nom d'hôte, le domaine des clés. */
    private readonly adresse: () => string,
    private readonly verifierMotDePasse: (compte: CompteSecurite, motDePasse: string) => Promise<boolean>,
    private readonly maintenant: () => number = Date.now,
  ) {}

  private get origine(): string { return new URL(this.adresse()).origin; }
  private get domaine(): string { return new URL(this.adresse()).hostname; }

  // ── La double authentification ──

  /** Vrai si ce compte demande un code après son mot de passe. */
  aLeCode(compte: string): boolean { return this.double.get(compte)?.actif === true; }

  /** Après un mot de passe juste, pour un compte qui a le code : un jeton d'étape, pas de session. */
  etape(compte: string): string {
    const jeton = hex(aleatoire(24));
    this.etapes.set(jeton, { compte, fin: this.maintenant() + DUREE_ETAPE });
    return jeton;
  }

  /** Le code à six chiffres du moment pour ce compte (le panneau de la machine le montre). */
  async codeActuel(compte: string): Promise<string | undefined> {
    const ligne = this.double.get(compte);
    return ligne ? codeDuMoment(ligne.secret, this.maintenant()) : undefined;
  }

  private async preuve(compte: CompteSecurite, entree: Record<string, unknown>): Promise<void> {
    if (compte.passwordHash === null) return;
    if (typeof entree.motDePasse !== 'string' || !(await this.verifierMotDePasse(compte, entree.motDePasse))) throw new Refus(403, 'ce mot de passe est incorrect', { motDePasseRequis: true });
  }

  private async verifierPourCompte(id: string, code: unknown): Promise<void> {
    const ligne = this.double.get(id);
    if (!ligne?.actif) throw new Refus(400, "la double authentification n'est pas active sur ce compte");
    if (ligne.bloqueJusqua > this.maintenant()) throw new Refus(429, 'trop de codes incorrects : réessayez dans quelques minutes');
    const texte = typeof code === 'string' ? code.replace(/\s/g, '') : '';
    if (CODE_SECOURS.test(texte)) {
      if (ligne.codes.delete(await empreinte(texte.toLowerCase()))) {
        Object.assign(ligne, { echecs: 0, bloqueJusqua: 0 });
        return;
      }
    } else if (CODE_TOTP.test(texte)) {
      const pas = await pasDuCode(ligne.secret, texte, this.maintenant());
      if (pas !== null && pas > ligne.dernierPas) {
        Object.assign(ligne, { dernierPas: pas, echecs: 0, bloqueJusqua: 0 });
        return;
      }
    }
    this.echec(ligne);
    throw new Refus(401, 'ce code est incorrect');
  }

  private echec(ligne: LigneDouble): void {
    ligne.echecs += 1;
    if (ligne.echecs >= ESSAIS) Object.assign(ligne, { echecs: 0, bloqueJusqua: this.maintenant() + BLOCAGE });
  }

  private async nouveauxCodes(ligne: LigneDouble): Promise<string[]> {
    const codes = Array.from({ length: NOMBRE_CODES }, () => {
      const brut = hex(aleatoire(4));
      return brut.slice(0, 4) + '-' + brut.slice(4);
    });
    ligne.codes = new Set(await Promise.all(codes.map((c) => empreinte(c))));
    return codes;
  }

  /** POST /auth/double/verifier { jeton, code } : le compte, si le code est juste. */
  async verifierEtape(entree: Record<string, unknown>): Promise<string> {
    const etape = typeof entree.jeton === 'string' ? this.etapes.get(entree.jeton) : undefined;
    if (!etape || etape.fin <= this.maintenant()) throw new Refus(401, 'cette connexion a expiré : recommencez');
    await this.verifierPourCompte(etape.compte, entree.code);
    this.etapes.delete(entree.jeton as string);
    return etape.compte;
  }

  etatDouble(compte: CompteSecurite): Record<string, unknown> {
    const ligne = this.double.get(compte.id);
    return { actif: ligne?.actif === true, codesRestants: ligne?.actif ? ligne.codes.size : 0, motDePasseRequis: compte.passwordHash !== null };
  }

  async activer(compte: CompteSecurite, entree: Record<string, unknown>): Promise<Record<string, unknown>> {
    await this.preuve(compte, entree);
    if (this.double.get(compte.id)?.actif) throw new Refus(409, 'la double authentification est déjà active sur ce compte');
    const secret = aleatoire(20);
    this.double.set(compte.id, { secret, actif: false, dernierPas: -1, echecs: 0, bloqueJusqua: 0, codes: new Set() });
    const base32 = enBase32(secret);
    const libelle = encodeURIComponent(this.nom) + ':' + encodeURIComponent(compte.email || compte.id);
    return { secret: base32, uri: `otpauth://totp/${libelle}?secret=${base32}&issuer=${encodeURIComponent(this.nom)}&algorithm=SHA1&digits=${CHIFFRES}&period=${PAS}` };
  }

  async confirmer(compte: CompteSecurite, entree: Record<string, unknown>): Promise<Record<string, unknown>> {
    const ligne = this.double.get(compte.id);
    if (!ligne) throw new Refus(400, 'commencez par demander le code QR');
    if (ligne.actif) throw new Refus(409, 'la double authentification est déjà active sur ce compte');
    if (ligne.bloqueJusqua > this.maintenant()) throw new Refus(429, 'trop de codes incorrects : réessayez dans quelques minutes');
    const code = typeof entree.code === 'string' ? entree.code.trim() : '';
    const pas = CODE_TOTP.test(code) ? await pasDuCode(ligne.secret, code, this.maintenant()) : null;
    if (pas === null) {
      this.echec(ligne);
      throw new Refus(401, 'ce code est incorrect');
    }
    Object.assign(ligne, { actif: true, dernierPas: pas, echecs: 0, bloqueJusqua: 0 });
    return { codesSecours: await this.nouveauxCodes(ligne) };
  }

  async codesDeSecours(compte: CompteSecurite, entree: Record<string, unknown>): Promise<Record<string, unknown>> {
    await this.verifierPourCompte(compte.id, entree.code);
    return { codesSecours: await this.nouveauxCodes(this.double.get(compte.id)!) };
  }

  async desactiver(compte: CompteSecurite, entree: Record<string, unknown>): Promise<void> {
    await this.verifierPourCompte(compte.id, entree.code);
    this.double.delete(compte.id);
  }

  // ── Les clés d'accès ──

  private defi(cle: string): string {
    const defi = enBase64Url(aleatoire(32));
    this.defis.set(cle, { defi, fin: this.maintenant() + DUREE_ETAPE });
    return defi;
  }
  private prendreDefi(cle: string): string {
    const lu = this.defis.get(cle);
    this.defis.delete(cle);
    if (!lu || lu.fin <= this.maintenant()) throw new Refus(401, "cette clé d'accès n'a pas pu être vérifiée : recommencez");
    return lu.defi;
  }

  /** Les données du client : la bonne cérémonie, le bon défi, la bonne origine. */
  private lireClient(texte: unknown, type: string, defi: string): Uint8Array {
    if (typeof texte !== 'string') throw new Refus(400, 'réponse manquante');
    const octets = deBase64Url(texte);
    const client = JSON.parse(new TextDecoder().decode(octets)) as { type?: string; challenge?: string; origin?: string };
    if (client.type !== type || client.challenge !== defi || client.origin !== this.origine) throw new Refus(401, "cette clé d'accès n'a pas pu être vérifiée");
    return octets;
  }

  private async verifierAuthData(authData: Uint8Array): Promise<void> {
    const attendu = new Uint8Array(await subtle().digest('SHA-256', new TextEncoder().encode(this.domaine)));
    if (authData.length < 37 || !attendu.every((o, i) => o === authData[i])) throw new Refus(401, "cette clé d'accès n'est pas pour ce site");
    if ((authData[32]! & 0x01) === 0) throw new Refus(401, "cette clé d'accès n'a pas été confirmée par la personne");
  }

  async optionsInscription(compte: CompteSecurite, entree: Record<string, unknown>): Promise<Record<string, unknown>> {
    await this.preuve(compte, entree);
    return {
      challenge: this.defi(`inscription:${compte.id}`),
      rp: { name: this.nom, id: this.domaine },
      user: { id: enBase64Url(new TextEncoder().encode(compte.id)), name: compte.email || compte.id, displayName: compte.email || compte.id },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -8 }, { type: 'public-key', alg: -257 }],
      timeout: 60_000,
      attestation: 'none',
      excludeCredentials: [...this.cles.values()].filter((c) => c.compte === compte.id).map((c) => ({ type: 'public-key', id: c.id })),
      authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'preferred' },
    };
  }

  async verifierInscription(compte: CompteSecurite, entree: Record<string, unknown>): Promise<void> {
    const reponse = entree.reponse as { id?: unknown; response?: { clientDataJSON?: unknown; attestationObject?: unknown } } | undefined;
    if (!reponse || typeof reponse.id !== 'string' || typeof reponse.response?.attestationObject !== 'string') throw new Refus(400, 'réponse manquante');
    this.lireClient(reponse.response.clientDataJSON, 'webauthn.create', this.prendreDefi(`inscription:${compte.id}`));
    const attestation = lireCbor(deBase64Url(reponse.response.attestationObject)).valeur;
    const authData = attestation instanceof Map ? attestation.get('authData') : undefined;
    if (!(authData instanceof Uint8Array)) throw new Refus(400, "l'attestation de la clé est illisible");
    await this.verifierAuthData(authData);
    if ((authData[32]! & 0x40) === 0) throw new Refus(400, "l'attestation ne contient pas de clé");
    const longueurId = new DataView(authData.buffer, authData.byteOffset).getUint16(53);
    const id = enBase64Url(authData.slice(55, 55 + longueurId));
    if (id !== reponse.id) throw new Refus(400, "l'identifiant de la clé ne correspond pas");
    if (this.cles.has(id)) throw new Refus(409, "cette clé d'accès est déjà enregistrée");
    const { jwk, alg } = jwkDeCose(lireCbor(authData, 55 + longueurId).valeur);
    const compteur = new DataView(authData.buffer, authData.byteOffset).getUint32(33);
    const nom = typeof entree.nom === 'string' ? entree.nom.slice(0, 80) : 'Appareil';
    this.cles.set(id, { id, compte: compte.id, jwk, alg, compteur, nom, creeLe: this.maintenant() });
  }

  /** Sans adresse : l'appareil propose ses clés (clé découvrable). */
  optionsConnexion(): Record<string, unknown> {
    const ceremonie = 'ceremonie:' + hex(aleatoire(24));
    return { ceremonie, options: { challenge: this.defi(ceremonie), rpId: this.domaine, timeout: 60_000, userVerification: 'preferred', allowCredentials: [] } };
  }

  /** Le compte d'une clé reconnue, sa signature vérifiée. */
  async verifierConnexion(entree: Record<string, unknown>): Promise<string> {
    const reponse = entree.reponse as { id?: unknown; response?: { clientDataJSON?: unknown; authenticatorData?: unknown; signature?: unknown; userHandle?: unknown } } | undefined;
    if (typeof entree.ceremonie !== 'string' || !entree.ceremonie.startsWith('ceremonie:') || typeof reponse?.id !== 'string') throw new Refus(400, 'réponse manquante');
    const defi = this.prendreDefi(entree.ceremonie);
    const cle = this.cles.get(reponse.id);
    if (!cle) throw new Refus(401, "cette clé d'accès n'est pas reconnue");
    if (typeof reponse.response?.userHandle === 'string' && reponse.response.userHandle !== '' && new TextDecoder().decode(deBase64Url(reponse.response.userHandle)) !== cle.compte) throw new Refus(401, "cette clé d'accès n'est pas reconnue");
    const client = this.lireClient(reponse.response?.clientDataJSON, 'webauthn.get', defi);
    if (typeof reponse.response?.authenticatorData !== 'string' || typeof reponse.response.signature !== 'string') throw new Refus(400, 'réponse manquante');
    const authData = deBase64Url(reponse.response.authenticatorData);
    await this.verifierAuthData(authData);
    const empreinteClient = new Uint8Array(await subtle().digest('SHA-256', client as BufferSource));
    const signe = new Uint8Array(authData.length + empreinteClient.length);
    signe.set(authData, 0);
    signe.set(empreinteClient, authData.length);
    if (!(await verifierSignature(cle, signe, deBase64Url(reponse.response.signature)))) throw new Refus(401, "cette clé d'accès n'a pas pu être vérifiée");
    // Un compteur qui recule : la clé a peut-être été copiée.
    const compteur = new DataView(authData.buffer, authData.byteOffset).getUint32(33);
    if (compteur !== 0 && compteur <= cle.compteur) throw new Refus(401, "cette clé d'accès n'a pas pu être vérifiée");
    cle.compteur = compteur;
    return cle.compte;
  }

  listerCles(compte: string): Record<string, unknown>[] {
    return [...this.cles.values()].filter((c) => c.compte === compte).map((c) => ({ id: c.id, nom: c.nom, creeLe: c.creeLe }));
  }

  retirerCle(compte: string, id: string): boolean {
    if (this.cles.get(id)?.compte !== compte) return false;
    return this.cles.delete(id);
  }

  /** Un compte supprimé repart sans ses clés ni son secret. */
  oublier(compte: string): void {
    this.double.delete(compte);
    for (const [id, cle] of this.cles) if (cle.compte === compte) this.cles.delete(id);
  }
}
