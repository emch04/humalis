import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';

/**
 * « emails » : celui qui déploie choisit le service d'envoi dans le .env. Un serveur SMTP
 * (HUMALIS_EMAILS_HOTE…) ou la clé de l'API de Brevo (BREVO_API_KEY), sans serveur SMTP à régler.
 * Le programme, lui, ne nomme toujours aucun service.
 */
const SOURCE = ['serveur "boutique" :', '    emails', '    donnee note :', '        nom : texte', '    route "notes" :', '        tout le monde peut lire note', '', 'page "accueil" :', '    titre "Accueil"', ''].join('\n');
const fichiers = genererProjetServeur(compiler(SOURCE).application!.serveurs[0]!, { nom: 'boutique', source: 'boutique.humalis' });

/** Le module des e-mails produit, chargé tel quel ; le pack d'envoi et nodemailer sont remplacés par des doublures. */
async function chargerEmails(): Promise<Record<string, any>> {
  const doublures = `
const createMailer = ({ channels }) => ({
  async send(m) {
    try {
      await channels.transactional.send({ to: Array.isArray(m.to) ? m.to : [m.to], subject: m.subject, text: m.text, html: m.html });
      return { sent: true };
    } catch (erreur) {
      return { sent: false, reason: erreur.message };
    }
  },
});
const nodemailer = { createTransport() { throw new Error('SMTP ne doit pas servir ici'); } };
`;
  const code = fichiers
    .get('src/humalis/emails.ts')!
    .replace("import { createMailer } from '@astratra/notify';", '')
    .replace("import nodemailer from 'nodemailer';", doublures);
  const chemin = join(mkdtempSync(join(tmpdir(), 'humalis-emails-')), 'emails.ts');
  writeFileSync(chemin, code);
  return import(/* @vite-ignore */ chemin);
}

/** Un faux fetch qui garde les appels et répond ce qu'on lui dit. */
function fauxFetch(statut = 201) {
  const appels: { url: string; options: RequestInit }[] = [];
  const fetch = async (url: string, options: RequestInit) => {
    appels.push({ url, options });
    return new Response(JSON.stringify({ messageId: 'essai' }), { status: statut, headers: { 'content-type': 'application/json' } });
  };
  return { appels, fetch };
}

describe('les e-mails par la clé Brevo, sans serveur SMTP', () => {
  it('BREVO_API_KEY et BREVO_EXPEDITEUR suffisent : l’e-mail part par l’API de Brevo', async () => {
    const { creerEmails } = await chargerEmails();
    const { appels, fetch } = fauxFetch();
    const smtp: unknown[] = [];
    const emails = creerEmails({ nom: 'Boutique', env: { BREVO_API_KEY: 'cle-essai', BREVO_EXPEDITEUR: 'envoi@essai.test' }, fetch, transport: async (...a: unknown[]) => void smtp.push(a) });
    expect(emails.pret()).toBe(true);
    expect(await emails.envoyer({ a: 'client@essai.test', sujet: 'Bienvenue', texte: 'Bonjour', html: '<p>Bonjour</p>' })).toBe(true);
    expect(smtp).toEqual([]);
    expect(appels).toHaveLength(1);
    expect(appels[0]!.url).toBe('https://api.brevo.com/v3/smtp/email');
    expect((appels[0]!.options.headers as Record<string, string>)['api-key']).toBe('cle-essai');
    expect(JSON.parse(String(appels[0]!.options.body))).toEqual({
      sender: { name: 'Boutique', email: 'envoi@essai.test' },
      to: [{ email: 'client@essai.test' }],
      subject: 'Bienvenue',
      textContent: 'Bonjour',
      htmlContent: '<p>Bonjour</p>',
    });
  });

  it('l’adresse d’envoi peut aussi venir de HUMALIS_EMAILS_EXPEDITEUR', async () => {
    const { creerEmails } = await chargerEmails();
    const { appels, fetch } = fauxFetch();
    const emails = creerEmails({ nom: 'Boutique', env: { BREVO_API_KEY: 'cle-essai', HUMALIS_EMAILS_EXPEDITEUR: 'site@essai.test' }, fetch });
    expect(await emails.envoyer({ a: ['a@essai.test'], sujet: 'S', texte: 'T' })).toBe(true);
    expect(JSON.parse(String(appels[0]!.options.body)).sender.email).toBe('site@essai.test');
  });

  it('un serveur SMTP réglé passe avant la clé Brevo', async () => {
    const { creerEmails } = await chargerEmails();
    const { appels, fetch } = fauxFetch();
    const smtp: unknown[] = [];
    const env = { HUMALIS_EMAILS_HOTE: 'localhost', HUMALIS_EMAILS_PORT: '2525', HUMALIS_EMAILS_EXPEDITEUR: 'envoi@essai.test', BREVO_API_KEY: 'cle-essai' };
    const emails = creerEmails({ nom: 'Boutique', env, fetch, transport: async (_r: unknown, envoi: unknown) => void smtp.push(envoi) });
    expect(await emails.envoyer({ a: 'c@essai.test', sujet: 'S', texte: 'T' })).toBe(true);
    expect(smtp).toHaveLength(1);
    expect(appels).toEqual([]);
  });

  it('un refus de Brevo rend faux, sans jamais montrer la clé', async () => {
    const { creerEmails } = await chargerEmails();
    const { fetch } = fauxFetch(401);
    const journal: string[] = [];
    const erreur = console.error;
    console.error = (...a: unknown[]) => void journal.push(a.join(' '));
    try {
      const emails = creerEmails({ nom: 'Boutique', env: { BREVO_API_KEY: 'cle-tres-secrete', BREVO_EXPEDITEUR: 'envoi@essai.test' }, fetch });
      expect(await emails.envoyer({ a: 'c@essai.test', sujet: 'S', texte: 'T' })).toBe(false);
    } finally {
      console.error = erreur;
    }
    expect(journal.join('\n')).toContain('401');
    expect(journal.join('\n')).not.toContain('cle-tres-secrete');
  });

  it('sans rien de réglé, rien ne part et le message cite les deux façons', async () => {
    const { creerEmails, reglagesEmails } = await chargerEmails();
    const emails = creerEmails({ nom: 'Boutique', env: {} });
    expect(emails.pret()).toBe(false);
    const manque = reglagesEmails({}).manque as string;
    expect(manque).toContain('HUMALIS_EMAILS_HOTE');
    expect(manque).toContain('BREVO_API_KEY');
  });

  it('une clé Brevo sans adresse d’envoi valable n’est pas prête', async () => {
    const { creerEmails } = await chargerEmails();
    expect(creerEmails({ nom: 'Boutique', env: { BREVO_API_KEY: 'cle-essai' } }).pret()).toBe(false);
    expect(creerEmails({ nom: 'Boutique', env: { BREVO_API_KEY: 'cle-essai', BREVO_EXPEDITEUR: 'pas-une-adresse' } }).pret()).toBe(false);
  });

  it('le .env d’exemple et le coffre proposent la clé Brevo', () => {
    const env = fichiers.get('.env.exemple')!;
    expect(env).toMatch(/^BREVO_API_KEY=$/m);
    expect(env).toMatch(/^BREVO_EXPEDITEUR=$/m);
    expect(fichiers.get('src/humalis/coffre.ts')).toContain("key: 'BREVO_API_KEY'");
  });

  it('l’ancienne forme « emails par brevo » dit qu’on garde la clé Brevo dans le .env', () => {
    const source = SOURCE.replace('    emails\n', '    emails par brevo\n');
    const messages = compiler(source).diagnostics.map((d) => d.message);
    expect(messages.join('\n')).toContain('BREVO_API_KEY');
  });
});
