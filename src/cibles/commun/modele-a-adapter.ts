/** Un modèle de code que l'on adapte morceau par morceau : un morceau qui n'y est plus arrête la compilation, au lieu de produire un code faux. */
export class ModeleAAdapter {
  constructor(readonly texte: string, private readonly fichier: string) {}
  replace(de: string, par: string | (() => string)): ModeleAAdapter {
    if (!this.texte.includes(de)) throw new Error(`${this.fichier} : ce morceau du modèle a changé, sa variante ne peut plus s'écrire : ${de.trim().slice(0, 80)}`);
    return new ModeleAAdapter(this.texte.replace(de, typeof par === 'string' ? () => par : par), this.fichier);
  }
}
