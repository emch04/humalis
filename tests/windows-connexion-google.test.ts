import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

/**
 * « se connecter avec google par "auth/externe" de la source "…" » sur Windows : le navigateur du système, un retour sur
 * 127.0.0.1, le défi PKCE de l'API et un « state » vérifié, l'échange du code chez Google, puis le jeton à l'API (qui le
 * vérifie). Apple garde son refus clair : ces routes n'ont pas de retour https pour Windows.
 */
const SOURCE = ['source "atelier" :', '>adresse "https://api.exemple.org"', '>session astratra', ''];
const PAGE = (ligne: string) => programme(...SOURCE, 'page "connexion" :', '>titre "Connexion"', '>champ texte "Code d\'invitation"', '>bouton "Entrer"', '>quand l\'utilisateur clique sur "Entrer" :', `>>${ligne}`, '>>rediriger vers "accueil"', 'page "accueil" :', '>titre "Accueil"');
const GOOGLE = PAGE('se connecter avec google par "auth/externe" de la source "atelier" avec code champ "Code d\'invitation"');
const APPLE = PAGE('se connecter avec apple par "auth/externe" de la source "atelier"');
const options = { nom: 'Essai', source: 'a.humalis' } as never;
const projet = (source: string) => genererProjetWindows(compiler(source).application! as never, options);
const tout = (f: Map<string, unknown>) => [...f].filter(([n, c]) => n.endsWith('.cs') && typeof c === 'string').map(([, c]) => String(c)).join('\n');

describe('Windows : se connecter avec Google par une API', () => {
  it('l’action appelle la connexion de l’application installée ; ConnexionGoogle.cs est écrit', () => {
    const r = projet(GOOGLE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(r.diagnostics.some((d) => d.message.includes('se connecter avec google par'))).toBe(false);
    expect(tout(r.fichiers)).toMatch(/Session\.AfficherSiRefus\(\(\) => ConnexionGoogleHumalis\.SeConnecterParAPI\("auth\/externe", /);
    expect(r.fichiers.has('Humalis/ConnexionGoogle.cs')).toBe(true);
    expect(projet(APPLE).fichiers.has('Humalis/ConnexionGoogle.cs')).toBe(false);
  });

  it('Apple garde son refus clair, et son avertissement porte la ligne de la phrase (défaut 78)', () => {
    const r = projet(APPLE);
    expect(tout(r.fichiers)).toContain("La connexion avec Apple n'est pas proposée sur Windows par ce serveur.");
    const ligne = APPLE.split('\n').findIndex((l) => l.includes('se connecter avec apple')) + 1;
    const avertissements = r.diagnostics.filter((d) => d.gravite === 'avertissement' && d.message.includes('« se connecter avec apple par … » sur Windows'));
    expect(avertissements.map((d) => d.ligne)).toEqual([ligne]);
  });

  const dotnet = process.env.HUMALIS_DOTNET || 'dotnet';
  it.skipIf(spawnSync(dotnet, ['--version']).status !== 0)('l’échange, exécuté (dotnet) : un faux navigateur, un faux Google, une fausse API', () => {
    const cs = String(projet(GOOGLE).fichiers.get('Humalis/ConnexionGoogle.cs'));
    const d = mkdtempSync(join(tmpdir(), 'humalis-google-win-'));
    try {
      writeFileSync(join(d, 'Essai.csproj'), `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>${process.env.HUMALIS_DOTNET_TFM?.replace('-windows', '') || 'net10.0'}</TargetFramework><Nullable>enable</Nullable><ImplicitUsings>disable</ImplicitUsings><TreatWarningsAsErrors>true</TreatWarningsAsErrors></PropertyGroup></Project>\n`);
      writeFileSync(join(d, 'ConnexionGoogle.cs'), cs);
      writeFileSync(join(d, 'Bouchons.cs'), BOUCHONS);
      writeFileSync(join(d, 'Programme.cs'), PROGRAMME);
      const r = spawnSync(dotnet, ['run', '--project', join(d, 'Essai.csproj'), '-v', 'q', '-p:UseSharedCompilation=false'], { encoding: 'utf8', timeout: 400_000 });
      expect(r.status, (r.stdout + r.stderr).split('\n').filter((l) => /error|warning|Exception/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const lignes = r.stdout.trim().split('\n').filter((l) => l.startsWith('§'));
      expect(lignes).toEqual([
        '§ réussite : session ouverte, jeton envoyé avec le nonce et le code',
        '§ page : client_id=id-windows response_type=code scope=openid email profile code_challenge=defi-123 methode=S256 nonce=nonce-123 retour=127.0.0.1 state=oui',
        '§ jetons : code=code-google client_secret=secret-windows code_verifier=verif-123 grant_type=authorization_code même retour=oui',
        '§ écoute fermée après le premier retour : oui',
        '§ state faux : page 400, l’attente continue ; La connexion avec Google n’a pas abouti à temps (la fenêtre a peut-être été fermée) : rien n’est parti. ; rien envoyé à l’API : oui',
        '§ relancée : La connexion avec Google a été annulée. ; la seconde aboutit : oui',
        '§ serveur : code=code-google PKCE=oui nonce=oui retour=oui invitation=INVITE-2 ; session ouverte : oui ; aucun secret, aucun jeton dans l’application : oui',
        '§ serveur Humalis : /auth/google puis /auth/google/echange ; session ouverte : oui',
        '§ accord : code=code-google preuve=oui retour=oui sans nonce=oui ; un seul appel, /auth/google ; session ouverte : non',
        '§ accord d’une API : client_id=id-api appels=0 ; vide : La connexion avec Google n’est pas proposée sur Windows par ce serveur.',
        '§ accord refusé : rendu=rien, dit « La connexion avec Google a été annulée. » ; dans essayer : La connexion avec Google a été annulée.',
        '§ refus : La connexion avec Google a été annulée. ; l’application revient devant : 1',
        '§ délai : La connexion avec Google n’a pas abouti à temps (la fenêtre a peut-être été fermée) : rien n’est parti.',
        '§ sans identifiant Windows : La connexion avec Google n’est pas proposée sur Windows par ce serveur.',
      ].map((l) => l.replaceAll('’', "'")));
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 500_000);
});

const BOUCHONS = String.raw`using System;
using System.Collections.Generic;
using System.Threading.Tasks;
namespace Humalis;
public class Fiche : Dictionary<string, object?> { }
public sealed class ErreurHumalis : Exception { public ErreurHumalis(string m) : base(m) { } }
public static class V
{
    public static object? Champ(object? o, string k) => o is Dictionary<string, object?> d && d.TryGetValue(k, out var v) ? v : null;
    public static string T(object? o) => o?.ToString() ?? "";
    public static Fiche FicheDe(params (string, object?)[] paires) { var f = new Fiche(); foreach (var (k, v) in paires) f[k] = v; return f; }
}
public static class UI { public static int Devant; public static void PasserDevant() => Devant++; }
public static class Messages { public static List<string> Dits = new(); public static void Afficher(string t, string g) => Dits.Add(t); }
public static class Session
{
    public static Func<string, (int, object?)> Repondre = _ => (404, null);
    public static List<(string chemin, Fiche? corps)> Appels = new();
    public static object? Ouverte;
    public static Task<(int statut, object? corps)> Direct(string chemin, string methode, Fiche? corps, bool renouveler = false)
    {
        Appels.Add((chemin, corps));
        return Task.FromResult(Repondre(chemin));
    }
    public static Task<(int statut, object? corps)> DirectVisiteur(string amorce, string chemin, Fiche corps) => Direct(chemin, "POST", corps);
    public static Fiche AvecEtape(Fiche envoi) => envoi;
    public static Task<bool> Entrer(object? donnees) { Ouverte = donnees; return Task.FromResult(true); }
}
`;

const PROGRAMME = String.raw`using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Threading.Tasks;
using Humalis;

public static class Programme
{
    static Dictionary<string, string> Lire(string requete) => requete.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries)
        .Select(p => p.Split('=', 2)).ToDictionary(p => Uri.UnescapeDataString(p[0]), p => p.Length > 1 ? Uri.UnescapeDataString(p[1]) : "");

    static Fiche F(params (string, object?)[] p) => V.FicheDe(p);

    public static async Task Main()
    {
        // Le faux Google qui échange le code : il note le formulaire reçu.
        var port = ((Func<int>)(() => { var t = new TcpListener(IPAddress.Loopback, 0); t.Start(); var p = ((IPEndPoint)t.LocalEndpoint).Port; t.Stop(); return p; }))();
        var serveurJetons = new HttpListener();
        serveurJetons.Prefixes.Add("http://127.0.0.1:" + port + "/token/");
        serveurJetons.Start();
        Dictionary<string, string>? formulaire = null;
        _ = Task.Run(async () =>
        {
            while (true)
            {
                var c = await serveurJetons.GetContextAsync();
                formulaire = Lire(await new StreamReader(c.Request.InputStream).ReadToEndAsync());
                var corps = System.Text.Encoding.UTF8.GetBytes("{\"id_token\":\"jeton-google-123\"}");
                c.Response.ContentType = "application/json";
                await c.Response.OutputStream.WriteAsync(corps);
                c.Response.Close();
            }
        });
        ConnexionGoogleHumalis.JetonsGoogle = "http://127.0.0.1:" + port + "/token/";
        ConnexionGoogleHumalis.PageGoogle = "https://accounts.google.example/auth";

        var reglage = F(("disponible", true), ("google", F(("web", "id-web"), ("windows", "id-windows"), ("windowsSecret", "secret-windows"))));
        var emis = F(("nonce", "nonce-123"), ("pkce", F(("verificateur", "verif-123"), ("defi", "defi-123"), ("methode", "S256"))));
        Session.Repondre = chemin => chemin switch
        {
            "/auth/externe/fournisseurs" => (200, reglage),
            "/auth/externe/nonce" => (200, emis),
            "/auth/externe/google" => (200, F(("data", F(("jeton", "session-1"))))),
            _ => (404, null),
        };

        // Le faux navigateur : il lit la page demandée, puis revient sur l'écoute locale comme Google le ferait.
        Dictionary<string, string>? page = null;
        string? retour = null;
        using var navigateur = new HttpClient();
        Func<Dictionary<string, string>, string> reponse = p => "?code=code-google&state=" + Uri.EscapeDataString(p["state"]);
        ConnexionGoogleHumalis.OuvrirNavigateur = adresse =>
        {
            page = Lire(new Uri(adresse).Query);
            retour = page["redirect_uri"];
            var cible = retour + "/" + reponse(page);
            _ = Task.Run(async () => { try { await navigateur.GetAsync(retour + "/favicon.ico"); await navigateur.GetAsync(cible); } catch (Exception) { } });
        };

        await ConnexionGoogleHumalis.SeConnecterParAPI("auth/externe", "INVITE-1");
        var envoye = Session.Appels.Last(a => a.chemin == "/auth/externe/google").corps!;
        var reussite = V.T(V.Champ(Session.Ouverte, "jeton")) == "session-1" && V.T(envoye["idToken"]) == "jeton-google-123" && V.T(envoye["nonce"]) == "nonce-123" && V.T(envoye["code"]) == "INVITE-1";
        Console.WriteLine("§ réussite : " + (reussite ? "session ouverte, jeton envoyé avec le nonce et le code" : "NON"));
        var hote = new Uri(retour!).Host;
        Console.WriteLine($"§ page : client_id={page!["client_id"]} response_type={page["response_type"]} scope={page["scope"]} code_challenge={page["code_challenge"]} methode={page["code_challenge_method"]} nonce={page["nonce"]} retour={hote} state={(page["state"].Length >= 40 ? "oui" : "non")}");
        Console.WriteLine($"§ jetons : code={formulaire!["code"]} client_secret={formulaire["client_secret"]} code_verifier={formulaire["code_verifier"]} grant_type={formulaire["grant_type"]} même retour={(formulaire["redirect_uri"] == retour ? "oui" : "non")}");
        var fermee = false;
        try { await navigateur.GetAsync(retour + "/?code=x&state=y"); } catch (HttpRequestException) { fermee = true; }
        Console.WriteLine("§ écoute fermée après le premier retour : " + (fermee ? "oui" : "non"));

        async Task<string> Echec(Func<Task> faire)
        {
            try { await faire(); return "aucune erreur"; } catch (ErreurHumalis e) { return e.Message; }
        }

        Session.Appels.Clear();
        // Un autre programme appelle l'écoute avec un « state » inventé : il ne peut ni entrer, ni faire échouer la connexion.
        var statutFaux = 0;
        ConnexionGoogleHumalis.OuvrirNavigateur = adresse =>
        {
            page = Lire(new Uri(adresse).Query);
            _ = Task.Run(async () => { statutFaux = (int)(await navigateur.GetAsync(page["redirect_uri"] + "/?code=vole&state=autre")).StatusCode; });
        };
        ConnexionGoogleHumalis.Delai = TimeSpan.FromSeconds(2);
        var etat = await Echec(() => ConnexionGoogleHumalis.SeConnecterParAPI("auth/externe", null));
        ConnexionGoogleHumalis.Delai = TimeSpan.FromMinutes(3);
        Console.WriteLine("§ state faux : page " + statutFaux + ", l'attente continue ; " + etat + " ; rien envoyé à l'API : " + (Session.Appels.Any(a => a.chemin.EndsWith("/google")) ? "non" : "oui"));

        // Relancée : la première connexion s'arrête, la seconde aboutit.
        Session.Ouverte = null;
        ConnexionGoogleHumalis.OuvrirNavigateur = _ => { };
        var premiere = Echec(() => ConnexionGoogleHumalis.SeConnecterParAPI("auth/externe", null));
        await Task.Delay(300);
        ConnexionGoogleHumalis.OuvrirNavigateur = adresse =>
        {
            page = Lire(new Uri(adresse).Query);
            retour = page["redirect_uri"];
            var cible = retour + "/" + reponse(page);
            _ = Task.Run(async () => { try { await navigateur.GetAsync(cible); } catch (Exception) { } });
        };
        await ConnexionGoogleHumalis.SeConnecterParAPI("auth/externe", null);
        Console.WriteLine("§ relancée : " + await premiere + " ; la seconde aboutit : " + (Session.Ouverte is not null ? "oui" : "non"));

        // Le serveur échange le code : l'application n'a ni secret, ni jeton.
        string Oui(bool b) => b ? "oui" : "non";
        var defi = "";
        void Preuve(Fiche e) => defi = Convert.ToBase64String(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.ASCII.GetBytes(V.T(e["codeVerifier"])))).TrimEnd('=').Replace('+', '-').Replace('/', '_');
        reglage["google"] = F(("bureau", "id-bureau"));
        Session.Appels.Clear(); Session.Ouverte = null; formulaire = null;
        var avant = Session.Repondre;
        Session.Repondre = chemin => chemin == "/auth/externe/google/echange" ? (200, F(("data", F(("jeton", "session-2"))))) : avant(chemin);
        await ConnexionGoogleHumalis.SeConnecterParAPI("auth/externe", "INVITE-2");
        var echange = Session.Appels.Single(a => a.chemin == "/auth/externe/google/echange").corps!;
        Preuve(echange);
        Console.WriteLine($"§ serveur : code={echange["code"]} PKCE={Oui(defi == page!["code_challenge"] && V.T(echange["codeVerifier"]).Length >= 43)} nonce={Oui(V.T(echange["nonce"]) == page["nonce"])} retour={Oui(V.T(echange["redirectUri"]) == retour)} invitation={echange["invitation"]} ; session ouverte : {Oui(Session.Ouverte is not null)} ; aucun secret, aucun jeton dans l'application : {Oui(formulaire is null && page["client_id"] == "id-bureau")}");

        Session.Appels.Clear(); Session.Ouverte = null;
        Session.Repondre = chemin => chemin switch { "/auth/google" => (200, F(("clientId", null), ("clientIdBureau", "id-humalis"))), "/auth/google/echange" => (200, F(("token", "t"))), _ => (404, null) };
        await ConnexionGoogleHumalis.SeConnecter();
        Console.WriteLine("§ serveur Humalis : " + string.Join(" puis ", Session.Appels.Select(a => a.chemin)) + " ; session ouverte : " + Oui(V.T(V.Champ(Session.Ouverte, "token")) == "t"));
        // L'accord : les trois valeurs reviennent à la page ; rien d'autre ne part, et aucune session ne s'ouvre.
        Session.Appels.Clear(); Session.Ouverte = null;
        var accord = (Fiche)(await ConnexionGoogleHumalis.Accord(true))!;
        Preuve(F(("codeVerifier", accord["preuve"])));
        Console.WriteLine($"§ accord : code={accord["code"]} preuve={Oui(defi == page!["code_challenge"])} retour={Oui(V.T(accord["retour"]) == retour && accord.Count == 3)} sans nonce={Oui(!page.ContainsKey("nonce"))} ; un seul appel, {string.Join(" puis ", Session.Appels.Select(a => a.chemin))} ; session ouverte : {Oui(Session.Ouverte is not null)}");
        Session.Appels.Clear();
        await ConnexionGoogleHumalis.Accord(true, "id-api");
        Console.WriteLine($"§ accord d'une API : client_id={page!["client_id"]} appels={Session.Appels.Count} ; vide : {await Echec(() => ConnexionGoogleHumalis.Accord(true, ""))}");
        var bonne = reponse;
        reponse = p => "?error=access_denied&state=" + Uri.EscapeDataString(p["state"]);
        var rendu = await ConnexionGoogleHumalis.Accord(false);
        Console.WriteLine($"§ accord refusé : rendu={(rendu is null ? "rien" : "?")}, dit « {string.Join("", Messages.Dits)} » ; dans essayer : {await Echec(() => ConnexionGoogleHumalis.Accord(true))}");
        reponse = bonne;
        Session.Repondre = avant;
        reglage["google"] = F(("web", "id-web"), ("windows", "id-windows"), ("windowsSecret", "secret-windows"));

        reponse = p => "?error=access_denied&state=" + Uri.EscapeDataString(p["state"]);
        UI.Devant = 0;
        Console.WriteLine("§ refus : " + await Echec(() => ConnexionGoogleHumalis.SeConnecterParAPI("auth/externe", null)) + " ; l'application revient devant : " + UI.Devant);

        ConnexionGoogleHumalis.Delai = TimeSpan.FromSeconds(1);
        ConnexionGoogleHumalis.OuvrirNavigateur = _ => { };
        Console.WriteLine("§ délai : " + await Echec(() => ConnexionGoogleHumalis.SeConnecterParAPI("auth/externe", null)));

        reglage["google"] = F(("web", "id-web"));
        Console.WriteLine("§ sans identifiant Windows : " + await Echec(() => ConnexionGoogleHumalis.SeConnecterParAPI("auth/externe", null)));
        serveurJetons.Stop();
    }
}
`;
