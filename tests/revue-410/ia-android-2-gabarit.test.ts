/**
 * Revue 4.1.0 — IA de l'appareil sur Android, constat (l'auteur d'un projet partagé, ou de son `humalis.modeles.json`) :
 * `IaAppareil.kt` passait par `kotlin(paquet, …)`, qui change tout « #{ » en « ${ », après que le chemin, l'adresse et
 * l'empreinte des modèles, les noms des IA et les schémas y ont été écrits. `chaineKotlin` protège « $ », pas « #{ » :
 * un « #{…} » dans un nom de modèle ou dans une adresse devenait une expression Kotlin, exécutée au lancement.
 *
 * Le vrai `IaAppareil.kt` produit est compilé et lancé sur la JVM.
 */
import { rmSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validerTableModelesIa } from '../../src/cibles/commun/ia-appareil.js';
import { bancIaAndroid, lignes, RAISON_JVM } from './aide-android-ia.js';

const CHEMIN = 'modeles/test #{1+1} [fr éà] 5 $ et ${x}.gguf';

const SOURCE = `ia "maison" sur l'appareil avec le modele "${CHEMIN}"

page "notes" :
    titre "Notes"
    variable resume = ""
    bouton "Résumer"
    texte resume
    quand l'utilisateur clique sur "Résumer" :
        demander a ia "maison" "Résume" dans resume
`;

const PRINCIPAL = String.raw`
import kotlinx.coroutines.runBlocking

fun main(): Unit = runBlocking {
    // L'empreinte est fausse exprès : le refus cite le chemin du modèle, tel que l'application l'a gardé.
    val message = try { IaAppareil.demanderOuEchouer("maison", "Bonjour") { }; "aucun refus" } catch (e: ErreurHumalis) { e.raison }
    println("message=" + message)
}
`;

describe.skipIf(RAISON_JVM !== undefined)(`Revue 4.1.0 — Android, IaAppareil.kt : « #{…} » reste du texte${RAISON_JVM ? ' (sauté : ' + RAISON_JVM + ')' : ''}`, () => {
  it('un « #{…} » dans le chemin d’un modèle n’est pas calculé', async () => {
    const banc = bancIaAndroid('notes', SOURCE, { [CHEMIN]: { adresse: 'https://exemple.fr/m.gguf', sha256: 'pas-une-empreinte' } }, PRINCIPAL);
    try {
      const r = await banc.lancer();
      expect(r.status, r.stderr).toBe(0);
      expect(lignes(r.stdout).message).toBe(`Le modèle « ${CHEMIN} » n'a pas d'empreinte SHA-256 valide dans humalis.modeles.json.`);
    } finally {
      rmSync(banc.dossier, { recursive: true, force: true });
    }
  }, 300_000);

  it('un « #{…} » dans l’adresse d’un modèle, acceptée par la commande, n’est pas exécuté au lancement', async () => {
    // Le fragment d'une adresse https: est libre : la validation de humalis.modeles.json l'accepte.
    const adresse = 'https://exemple.fr/m.gguf#{kotlin.system.exitProcess(7)}';
    const { table, erreurs } = validerTableModelesIa({ [CHEMIN]: { adresse, sha256: 'a'.repeat(64) } });
    expect(erreurs).toEqual([]);
    const banc = bancIaAndroid('notes', SOURCE, table, PRINCIPAL.replace('"aucun refus"', '"aucun refus"').replace('IaAppareil.demanderOuEchouer("maison", "Bonjour") { }', 'IaAppareil.estSha256Valide("x")'));
    try {
      const r = await banc.lancer();
      // Sur l'ancien code, l'application s'arrêtait là, avec le code 7 choisi par l'auteur du fichier.
      expect({ status: r.status, sortie: r.stdout.trim() }).toEqual({ status: 0, sortie: 'message=aucun refus' });
    } finally {
      rmSync(banc.dossier, { recursive: true, force: true });
    }
  }, 300_000);
});
