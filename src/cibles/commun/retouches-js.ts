/**
 * Les retouches d'un envoi « hors ligne » : ce qu'il a changé à l'écran, retrouvé en comparant l'écran d'avant et celui
 * d'après, puis posé sur les réponses déjà lues. La réponse du serveur, elle, est gardée telle quelle.
 *
 *  - `{ t, id, c }` : les champs changés d'une fiche connue, partout où une réponse la contient ;
 *  - `{ t, id, r }` : une fiche retirée ;
 *  - `{ k, n, c }` : une fiche sans identifiant, dans la réponse `k`, au bout du chemin `n` ;
 *  - `{ k, n, a, fin }` : une fiche ajoutée à la liste, au début ou à la fin ;
 *  - `{ k, n, e }` : une liste de fiches sans identifiant, gardée entière.
 *
 * `FORMES` dit de quelle donnée est chaque champ (src/ri/envois-gardes.ts). Le même calcul est écrit en Swift, en Kotlin et en
 * C# ; tests/donnees/retouches.json les vérifie tous.
 */
export const RETOUCHES_JS = String.raw`
const estFicheGardee = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const identifiantDe = (v) => (estFicheGardee(v) && v.id !== undefined && v.id !== null && v.id !== '' ? String(v.id) : null);
/** Une liste dont aucune fiche n'a d'identifiant : rien ne dit laquelle a changé, elle se garde entière. */
const sansIdentifiants = (l) => Array.isArray(l) && l.length > 0 && l.every((x) => identifiantDe(x) === null);
const pareils = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** Ce qui a changé entre l'écran d'avant et celui d'après. « lecture » : la réponse qui a rempli cette variable, et le chemin dedans. */
function differences(forme, avant, apres, lecture) {
  const trouvees = [];
  const comparer = (f, a, b, chemin) => {
    if (Array.isArray(f)) {
      if (!Array.isArray(a) || !Array.isArray(b)) return;
      if (sansIdentifiants(a)) { if (chemin && !pareils(a, b)) trouvees.push({ k: lecture.cle, n: chemin, e: b }); return; }
      const anciennes = new Map(a.flatMap((x) => { const id = identifiantDe(x); return id === null ? [] : [[id, x]]; }));
      const presentes = new Set(b.map(identifiantDe));
      let vue = false;
      for (const x of b) {
        const id = identifiantDe(x);
        if (id !== null && anciennes.has(id)) { vue = true; comparer(f[0], anciennes.get(id), x, null); }
        else if (chemin && estFicheGardee(x) && !a.some((y) => pareils(x, y))) trouvees.push({ k: lecture.cle, n: chemin, a: x, fin: vue || a.length === 0 });
      }
      for (const id of anciennes.keys()) if (!presentes.has(id)) trouvees.push({ t: f[0], id, r: true });
      return;
    }
    if (!estFicheGardee(a) || !estFicheGardee(b)) return;
    const champs = {};
    for (const nom of Object.keys(b)) {
      const dedans = FORMES[f]?.[nom];
      if (dedans && a[nom] && b[nom] && !sansIdentifiants(a[nom])) comparer(dedans, a[nom], b[nom], chemin && [...chemin, nom]);
      else if (!pareils(a[nom], b[nom])) champs[nom] = b[nom];
    }
    if (Object.keys(champs).length === 0) return;
    const id = identifiantDe(b);
    if (id !== null) trouvees.push({ t: f, id, c: champs });
    else if (chemin) trouvees.push({ k: lecture.cle, n: chemin, c: champs });
  };
  comparer(forme, avant, apres, lecture ? lecture.chemin : null);
  return trouvees;
}
/** La réponse « cle » avec les retouches, dans l'ordre. Elle-même ne change pas. */
function poserRetouches(forme, valeur, cle, retouches) {
  if (retouches.length === 0 || valeur === null || typeof valeur !== 'object') return valeur;
  const passer = (f, v, r) => {
    if (Array.isArray(f)) {
      if (!Array.isArray(v)) return v;
      const gardees = r.r && f[0] === r.t ? v.filter((x) => identifiantDe(x) !== r.id) : v;
      return gardees.map((x) => passer(f[0], x, r));
    }
    if (!estFicheGardee(v)) return v;
    const neuve = r.c && f === r.t && identifiantDe(v) === r.id ? { ...v, ...r.c } : { ...v };
    for (const [nom, dedans] of Object.entries(FORMES[f] ?? {})) if (neuve[nom]) neuve[nom] = passer(dedans, neuve[nom], r);
    return neuve;
  };
  const auBout = (v, chemin, r) => {
    if (chemin.length > 0) return estFicheGardee(v) && v[chemin[0]] ? { ...v, [chemin[0]]: auBout(v[chemin[0]], chemin.slice(1), r) } : v;
    if (r.c) return estFicheGardee(v) ? { ...v, ...r.c } : v;
    if (r.e) return Array.isArray(v) ? r.e : v;
    if (!r.a || !Array.isArray(v) || v.some((x) => pareils(x, r.a) || (identifiantDe(r.a) !== null && identifiantDe(x) === identifiantDe(r.a)))) return v;
    return r.fin ? [...v, r.a] : [r.a, ...v];
  };
  let lue = valeur;
  for (const r of retouches) lue = r.k === undefined ? passer(forme, lue, r) : r.k === cle ? auBout(lue, r.n, r) : lue;
  return lue;
}
`;
