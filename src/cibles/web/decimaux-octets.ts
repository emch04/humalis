/** Arithmétique commune aux sorties JavaScript et au calcul en mémoire. */
export const DECIMAUX_OCTETS_JS = String.raw`
  const marqueDecimalHumalis = Symbol('decimal');
  const erreurPrecisionDecimaleHumalis = 'un décimal exact est limité à 28 chiffres et à 28 décimales.';
  const erreurUtf8Humalis = '« texte de » : les octets ne forment pas un texte UTF-8 valide.';
  const erreurPositionOctetsHumalis = '« element … de » : la position dans les octets est hors des bornes.';

  /**
   * « arrondi de x a 2 chiffres » : la moitié s'éloigne de zéro, sur le nombre tel qu'il s'écrit (1,005 donne 1,01, alors
   * que 1,005 × 100 vaut 100,49999999999999 en machine). Loin d'une moitié, la multiplication suffit et va plus vite.
   */
  function arrondirNombreHumalis(n, chiffres) {
    if (!Number.isFinite(n) || Number.isInteger(n)) return n;
    const absolu = Math.abs(n);
    if (chiffres <= 22) {
      const facteur = 10 ** chiffres;
      const p = absolu * facteur;
      if (p < 1099511627776 && Math.abs(p - Math.floor(p) - 0.5) > 1e-3) return Math.sign(n) * Math.round(p) / facteur || 0;
    }
    const [mantisse, exposant] = absolu.toExponential().split('e');
    const suite = mantisse.replace('.', '');
    const garde = Number(exposant) + 1 + chiffres;
    if (garde >= suite.length) return n;
    if (garde < 0) return 0;
    const entier = BigInt(suite.slice(0, garde)) + BigInt(suite[garde] >= '5');
    return Math.sign(n) * Number(String(entier) + 'e-' + chiffres) || 0;
  }

  function estDecimalHumalis(valeur) {
    return valeur?.[marqueDecimalHumalis] === true;
  }

  function ecritDecimalHumalis(coefficient, echelle) {
    const chiffres = (coefficient < 0n ? -coefficient : coefficient).toString().padStart(echelle + 1, '0');
    const signe = coefficient < 0n ? '-' : '';
    return signe + (echelle === 0 ? chiffres : chiffres.slice(0, -echelle) + '.' + chiffres.slice(-echelle));
  }

  function decimalHumalis(coefficient, echelle) {
    while (echelle > 0 && coefficient % 10n === 0n) {
      coefficient /= 10n;
      echelle--;
    }
    if (echelle > 28 || coefficient <= -(10n ** 28n) || coefficient >= 10n ** 28n) {
      throw new RangeError(erreurPrecisionDecimaleHumalis);
    }
    return Object.freeze({
      [marqueDecimalHumalis]: true,
      coefficient,
      echelle,
      toJSON: () => ecritDecimalHumalis(coefficient, echelle),
      toString: () => afficherDecimalHumalis(coefficient, echelle),
    });
  }

  function enDecimalHumalis(valeur) {
    if (estDecimalHumalis(valeur)) return valeur;
    const texte = (typeof valeur === 'string' || typeof valeur === 'number' ? String(valeur) : '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
    const lu = /^([+-]?)([0-9]+)(?:\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?$/.exec(texte);
    if (!lu) throw new TypeError('« en decimal de » attend un nombre ou un texte décimal valide.');
    const fraction = lu[3] ?? '';
    let chiffres = (lu[2] + fraction).replace(/^0+/, '');
    if (!chiffres) return decimalHumalis(0n, 0);
    let echelle = fraction.length - Number(lu[4] ?? 0);
    if (echelle > 0) {
      const zeros = Math.min(echelle, /0*$/.exec(chiffres)?.[0].length ?? 0);
      if (zeros > 0) chiffres = chiffres.slice(0, -zeros);
      echelle -= zeros;
    }
    if (echelle > 28 || chiffres.length + Math.max(0, -echelle) > 28) throw new RangeError(erreurPrecisionDecimaleHumalis);
    if (echelle < 0) chiffres += '0'.repeat(-echelle);
    return decimalHumalis(BigInt(lu[1] + chiffres), Math.max(0, echelle));
  }

  function alignerDecimauxHumalis(gauche, droite) {
    const echelle = Math.max(gauche.echelle, droite.echelle);
    return [
      gauche.coefficient * 10n ** BigInt(echelle - gauche.echelle),
      droite.coefficient * 10n ** BigInt(echelle - droite.echelle),
      echelle,
    ];
  }

  function additionDecimaleHumalis(gauche, droite) {
    const [premier, second, echelle] = alignerDecimauxHumalis(gauche, droite);
    return bornerQuotientDecimalHumalis(premier + second, 10n ** BigInt(echelle), echelle);
  }

  function soustractionDecimaleHumalis(gauche, droite) {
    const [premier, second, echelle] = alignerDecimauxHumalis(gauche, droite);
    return bornerQuotientDecimalHumalis(premier - second, 10n ** BigInt(echelle), echelle);
  }

  function produitDecimalHumalis(gauche, droite) {
    const echelle = gauche.echelle + droite.echelle;
    return bornerQuotientDecimalHumalis(gauche.coefficient * droite.coefficient, 10n ** BigInt(echelle), echelle);
  }

  function arrondirQuotientDecimalHumalis(dividende, diviseur) {
    if (diviseur === 0n) throw new RangeError('division par zéro : le diviseur décimal est nul.');
    const negatif = (dividende < 0n) !== (diviseur < 0n);
    const numerateur = dividende < 0n ? -BigInt(dividende) : BigInt(dividende);
    const denominateur = diviseur < 0n ? -BigInt(diviseur) : BigInt(diviseur);
    const resultat = numerateur / denominateur + (2n * (numerateur % denominateur) >= denominateur ? 1n : 0n);
    return negatif ? -resultat : resultat;
  }

  // Chaque essai d'échelle part du quotient exact, y compris si une retenue oblige à réduire l'échelle.
  function bornerQuotientDecimalHumalis(dividende, diviseur, maximum) {
    const numerateur = BigInt(dividende);
    const denominateur = BigInt(diviseur);
    if (denominateur === 0n) throw new RangeError('division par zéro : le diviseur décimal est nul.');
    const entier = numerateur / denominateur;
    const chiffres = entier === 0n ? 0 : (entier < 0n ? -entier : entier).toString().length;
    const limite = 10n ** 28n;
    for (let echelle = Math.min(maximum, 28 - chiffres, 28); echelle >= 0; echelle--) {
      const coefficient = arrondirQuotientDecimalHumalis(numerateur * 10n ** BigInt(echelle), denominateur);
      if (coefficient > -limite && coefficient < limite) return decimalHumalis(coefficient, echelle);
    }
    throw new RangeError(erreurPrecisionDecimaleHumalis);
  }

  function divisionDecimaleHumalis(gauche, droite) {
    const dividende = gauche.coefficient * 10n ** BigInt(droite.echelle);
    const diviseur = droite.coefficient * 10n ** BigInt(gauche.echelle);
    return bornerQuotientDecimalHumalis(dividende, diviseur, 20);
  }

  function comparerDecimauxHumalis(gauche, droite) {
    const [premier, second] = alignerDecimauxHumalis(gauche, droite);
    return premier < second ? -1 : premier > second ? 1 : 0;
  }

  function trierDecimauxHumalis(liste, decroissant) {
    const signe = decroissant ? -1 : 1;
    const valeurs = Array.from(liste, enDecimalHumalis);
    return valeurs.sort((gauche, droite) => signe * comparerDecimauxHumalis(gauche, droite));
  }

  function agregatDecimalHumalis(liste, operation) {
    const valeurs = liste.map(enDecimalHumalis);
    if (valeurs.length === 0) return decimalHumalis(0n, 0);
    if (operation === 'minimum' || operation === 'maximum') {
      const signe = operation === 'minimum' ? -1 : 1;
      let extreme = valeurs[0];
      for (const valeur of valeurs) {
        if (signe * comparerDecimauxHumalis(valeur, extreme) > 0) extreme = valeur;
      }
      return extreme;
    }
    let somme = 0n;
    let echelle = 0;
    for (const valeur of valeurs) echelle = Math.max(echelle, valeur.echelle);
    for (const valeur of valeurs) somme += BigInt(valeur.coefficient) * 10n ** BigInt(echelle - valeur.echelle);
    const moyenne = operation === 'moyenne';
    const diviseur = 10n ** BigInt(echelle) * (moyenne ? BigInt(valeurs.length) : 1n);
    return bornerQuotientDecimalHumalis(somme, diviseur, moyenne ? 20 : echelle);
  }

  function afficherDecimalHumalis(coefficient, echelle) {
    const [entier, fraction] = ecritDecimalHumalis(coefficient, echelle).split('.');
    return entier.replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f') + (fraction ? ',' + fraction : '');
  }

  function formaterDecimalHumalis(valeur, devise) {
    if (valeur == null) return '';
    if (!devise) return String(valeur);
    const echelle = devise === 'FC' ? 0 : 2;
    const decalage = valeur.echelle - echelle;
    const coefficient = decalage > 0
      ? arrondirQuotientDecimalHumalis(valeur.coefficient, 10n ** BigInt(decalage))
      : valeur.coefficient * 10n ** BigInt(-decalage);
    const symbole = devise === 'EUR' ? '€' : devise === 'USD' ? '$' : devise;
    return afficherDecimalHumalis(coefficient, echelle) + '\u00a0' + symbole;
  }

  function octetsHumalis(octets) {
    return Object.defineProperties(octets, {
      toJSON: { value: () => Array.from(octets) },
      toString: { value: () => octets.join(', ') },
    });
  }

  function octetsDeHumalis(texte) {
    return octetsHumalis(new TextEncoder().encode(texte));
  }

  function decimalDuServeurHumalis(valeur, verifier) {
    return valeur == null && !verifier ? valeur : enDecimalHumalis(valeur);
  }

  function octetsDuServeurHumalis(valeur, verifier) {
    if ((valeur == null && !verifier) || valeur instanceof Uint8Array) return valeur;
    if (!Array.isArray(valeur) || !valeur.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
      throw new TypeError('une suite d’octets en JSON contient des entiers de 0 à 255.');
    }
    return octetsHumalis(Uint8Array.from(valeur));
  }

  function texteDesOctetsHumalis(octets) {
    try {
      return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(octets);
    } catch {
      throw new TypeError(erreurUtf8Humalis);
    }
  }

  function comparerOctetsHumalis(gauche, droite) {
    if (gauche === droite) return 0;
    if (gauche == null || droite == null || gauche.length !== droite.length) return 1;
    for (let i = 0; i < gauche.length; i++) {
      if (gauche[i] !== droite[i]) return 1;
    }
    return 0;
  }

  function compterOctetsHumalis(octets) {
    return octets.length;
  }

  function elementOctetsHumalis(position, octets) {
    if (!Number.isInteger(position) || position < 1 || position > octets.length) throw new RangeError(erreurPositionOctetsHumalis);
    return octets[position - 1];
  }
`;
