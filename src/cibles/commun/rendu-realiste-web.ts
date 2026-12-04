/**
 * Le rendu réaliste (palier R2) sur le web et le bureau : le module `humalis/realiste.js`, la chaîne d'image sur
 * WebGL 2, écrit seulement quand une scène de l'application a « rendu realiste ». Les programmes viennent de
 * `rendu-realiste.ts` (écrits une fois) ; ce module crée les textures, enchaîne les passes et adapte la résolution.
 */
import { filtrerMesures } from './mesures-scene.js';
import { filtrerAccroche } from './lumiere-indirecte.js';
import { glslEcran } from './reflets-ecran.js';
import { ATTENTE_REMONTEE_MAX_MS, ATTENTE_REMONTEE_MS, CRANS_RESOLUTION, DECALAGES_LISSAGE, DUREE_BAISSE_MS, FLOU_DEFAUT, FORCE_CONTACT, GLSL_PLEIN_ECRAN, GLSL_REALISTE, HALO_DEFAUT, HALO_PART, MELANGE_LISSAGE, SEUIL_BAISSE_MS, SEUIL_TENUE_MS, TAILLE_LUMINANCE } from './rendu-realiste.js';

const chaine = (t: string) => JSON.stringify(t);

export const REALISTE_JS_SOURCE = String.raw`// Produit par Humalis : le rendu réaliste (haute dynamique, ombre de contact, lissage, exposition, mise au point, halo, AgX, étalonnage).
import { enregistrerEffetsMesures } from './mesures.js'; // @mesures

const PLEIN_ECRAN = ${chaine(GLSL_PLEIN_ECRAN)};
const PROGRAMMES = ${JSON.stringify(GLSL_REALISTE)};
PROGRAMMES.ecran = ${JSON.stringify(glslEcran())}; // @ecran
const DECALAGES = ${JSON.stringify(DECALAGES_LISSAGE)};

/**
 * La résolution du rendu, adaptée à l'appareil : un cran de moins quand l'image dépasse ${SEUIL_BAISSE_MS} ms (les 60 images
 * par seconde manquées de 10 %) pendant ${DUREE_BAISSE_MS} ms ; un cran de plus après ${ATTENTE_REMONTEE_MS} ms à 60 images par seconde,
 * attente doublée à chaque échec (une baisse moins de 5 s après une remontée), ${ATTENTE_REMONTEE_MAX_MS} ms au plus.
 */
class ResolutionAdaptative {
  static CRANS = ${JSON.stringify(CRANS_RESOLUTION)};
  constructor() {
    this.cran = 0;
    this.echelle = 1;
    this.moyenne = 16.7;
    this.lentDepuis = -1;
    this.tenuDepuis = -1;
    this.attente = ${ATTENTE_REMONTEE_MS};
    this.derniereRemontee = -Infinity;
  }
  noter(dureeMs, maintenantMs) {
    this.moyenne = this.moyenne * 0.9 + Math.min(dureeMs, 100) * 0.1;
    if (this.moyenne > ${SEUIL_BAISSE_MS}) {
      this.tenuDepuis = -1;
      if (this.lentDepuis < 0) this.lentDepuis = maintenantMs;
      if (maintenantMs - this.lentDepuis >= ${DUREE_BAISSE_MS} && this.cran < ResolutionAdaptative.CRANS.length - 1) {
        this.cran++;
        this.echelle = ResolutionAdaptative.CRANS[this.cran];
        this.lentDepuis = maintenantMs;
        if (maintenantMs - this.derniereRemontee < 5000) this.attente = Math.min(this.attente * 2, ${ATTENTE_REMONTEE_MAX_MS});
        return true;
      }
      return false;
    }
    this.lentDepuis = -1;
    if (this.moyenne < ${SEUIL_TENUE_MS}) {
      if (this.tenuDepuis < 0) this.tenuDepuis = maintenantMs;
      if (maintenantMs - this.tenuDepuis >= this.attente && this.cran > 0) {
        this.cran--;
        this.echelle = ResolutionAdaptative.CRANS[this.cran];
        this.tenuDepuis = maintenantMs;
        this.derniereRemontee = maintenantMs;
        return true;
      }
    } else {
      this.tenuDepuis = -1;
    }
    return false;
  }
}

// @mesures:debut
const decimale = (n) => n.toFixed(1).replace('.', ',');
function texteEffets(d) {
  const morceaux = ['Réaliste ' + Math.round(d.echelle * 100) + ' %', 'scène ' + decimale(d.sceneMs)];
  for (const [nom, cle] of [['contact', 'contactMs'], ['lissage', 'lissageMs'], ['exposition', 'expositionMs'], ['halo', 'haloMs'], ['mise au point', 'miseAuPointMs'], ['finition', 'finitionMs']]) { // @!ecran
  for (const [nom, cle] of [['contact', 'contactMs'], ['reflets écran', 'ecranMs'], ['lissage', 'lissageMs'], ['exposition', 'expositionMs'], ['halo', 'haloMs'], ['mise au point', 'miseAuPointMs'], ['finition', 'finitionMs']]) { // @ecran
    if (d[cle] !== undefined) morceaux.push(nom + ' ' + decimale(d[cle]));
  }
  return morceaux.join(' · ') + ' ms';
}
// @mesures:fin

/** Vrai sur un appareil au doigt (téléphone, tablette) : l'ombre de contact et le halo y travaillent à demi-résolution. */
function estTelephone() {
  try {
    return (navigator.maxTouchPoints ?? 0) > 0 && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

let averti = false;
/** Vrai si la carte sait dessiner dans une texture RGBA16F ; sinon la scène garde son rendu d'avant (dit une fois). */
export function hauteDynamiquePossible(gl) {
  if (gl.getExtension('EXT_color_buffer_float')) return true;
  if (!averti) {
    averti = true;
    console.warn('Humalis : cette carte graphique ne sait pas dessiner en haute dynamique (EXT_color_buffer_float) : la scène garde son rendu sans « rendu realiste ».');
  }
  return false;
}

function texture2d(gl, l, h, interne, format, type, filtre) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, interne, l, h, 0, format, type, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filtre);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filtre);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

/** Une cible de dessin : sa texture de couleur (RGBA16F par défaut), son framebuffer, sa taille. */
function cible(gl, l, h, interne = gl.RGBA16F, type = gl.HALF_FLOAT) {
  const tex = texture2d(gl, l, h, interne, gl.RGBA, type, gl.LINEAR);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fbo, l, h };
}
function libererCible(gl, c) {
  if (!c) return;
  gl.deleteFramebuffer(c.fbo);
  gl.deleteTexture(c.tex);
  if (c.profondeur) gl.deleteTexture(c.profondeur);
}

/**
 * La chaîne d'image d'une scène réaliste. reglages : { exposition?, halo?, sansHalo?, sansContact?, etalonnage?, force? }.
 * programme(gl, sommets, pixels) est celui du moteur 3d. À chaque image : commencer() (avant la scène), decaler(vp)
 * (le décalage du lissage), puis terminer({...}) (les passes, jusqu'à l'écran).
 */
export function chaineRealiste(gl, reglages, programme, redessiner) {
  const telephone = estTelephone();
  const contactActif = !reglages.sansContact;
  const haloActif = !reglages.sansHalo;
  const forceHalo = haloActif ? (reglages.halo ?? ${HALO_DEFAUT}) * ${HALO_PART} : 0;
  const niveauxHalo = telephone ? 4 : 5;
  const premierHalo = telephone ? 2 : 1;
  const resolution = new ResolutionAdaptative();
  const programmes = {};
  const prog = (nom) => (programmes[nom] ??= programme(gl, PLEIN_ECRAN, PROGRAMMES[nom]));
  // Les textures 1 × 1 de secours : blanche (pas d'ombre de contact) et une table d'étalonnage neutre 2 × 2 × 2.
  const blanc = texture2d(gl, 1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  const tableEnTexture = (taille, texels) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, tex);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, taille, taille, taille, 0, gl.RGBA, gl.UNSIGNED_BYTE, texels);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  };
  const neutre = new Uint8Array(32);
  for (let i = 0; i < 8; i++) neutre.set([(i & 1) * 255, ((i >> 1) & 1) * 255, ((i >> 2) & 1) * 255, 255], i * 4);
  let etalonnage = { tex: tableEnTexture(2, neutre), taille: 2, pret: false };
  if (reglages.etalonnage) {
    fetch(reglages.etalonnage)
      .then((r) => { if (!r.ok) throw new Error('introuvable'); return r.arrayBuffer(); })
      .then((buf) => {
        const vue = new DataView(buf);
        if (buf.byteLength < 12 || vue.getUint32(0) !== 0x484c5554) throw new Error('ce n’est pas un .hlut');
        const taille = vue.getUint32(8, true);
        if (taille < 2 || taille > 256) throw new Error('la dimension de la table d’étalonnage est invalide.');
        const attendu = taille * taille * taille * 4;
        if (buf.byteLength - 12 < attendu) throw new Error('la table d’étalonnage est tronquée.');
        gl.deleteTexture(etalonnage.tex);
        etalonnage = { tex: tableEnTexture(taille, new Uint8Array(buf, 12, attendu)), taille, pret: true };
        redessiner();
      })
      .catch((e) => console.warn('Humalis : la table d’étalonnage « ' + reglages.etalonnage + ' » ne se lit pas : ' + e.message));
  }
  let cibles = null;
  let ecranActif = false; // @ecran
  let rl = 0, rh = 0;
  let courant = 0, expoCourante = 0, image = 0;
  let reinit = true;
  let dernier;
  let vpPrecedente = null;
  // @mesures:debut
  const durees = {};
  let mesurerCetteImage = false;
  let debutScene = 0;
  const attendre = () => { gl.finish(); return performance.now(); };
  const noter = (cle, debut) => {
    const ms = attendre() - debut;
    durees[cle] = durees[cle] === undefined ? ms : durees[cle] * 0.7 + ms * 0.3;
    return performance.now();
  };
  // @mesures:fin

  const allouer = () => {
    if (cibles) {
      for (const c of [cibles.scene, cibles.contact, ...cibles.historique, cibles.flou, ...cibles.halo, ...cibles.luminance, ...cibles.expo]) libererCible(gl, c);
      if (cibles.ecran) { libererCible(gl, cibles.ecran); gl.deleteTexture(cibles.scene.terme); gl.deleteTexture(cibles.scene.poids); } // @ecran
    }
    const scene = cible(gl, rl, rh);
    scene.profondeur = texture2d(gl, rl, rh, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, scene.profondeur, 0);
    // @ecran:debut
    // Les reflets à l'écran (palier R3) : le terme et le poids du reflet, deux sorties de plus de la scène.
    if (ecranActif) {
      scene.terme = texture2d(gl, rl, rh, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.NEAREST);
      scene.poids = texture2d(gl, rl, rh, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, scene.terme, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT2, gl.TEXTURE_2D, scene.poids, 0);
    }
    // @ecran:fin
    const div = telephone ? 2 : 1;
    const halo = [];
    for (let i = 0; i < niveauxHalo; i++) halo.push(cible(gl, Math.max(1, rl >> (premierHalo + i)), Math.max(1, rh >> (premierHalo + i))));
    cibles = {
      scene,
      contact: contactActif ? cible(gl, Math.max(1, Math.round(rl / div)), Math.max(1, Math.round(rh / div)), gl.RGBA8, gl.UNSIGNED_BYTE) : null,
      historique: [cible(gl, rl, rh), cible(gl, rl, rh)],
      flou: cible(gl, Math.max(1, rl >> 1), Math.max(1, rh >> 1)),
      halo: haloActif ? halo : [],
      luminance: [${TAILLE_LUMINANCE}, 16, 4, 1].map((t) => cible(gl, t, t)),
      expo: [cible(gl, 1, 1), cible(gl, 1, 1)],
    };
    if (!haloActif) for (const c of halo) libererCible(gl, c);
    cibles.ecran = ecranActif ? cible(gl, rl, rh) : null; // @ecran
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    reinit = true;
  };

  const lier = (unite, tex, cible3d = false) => {
    gl.activeTexture(gl.TEXTURE0 + unite);
    gl.bindTexture(cible3d ? gl.TEXTURE_3D : gl.TEXTURE_2D, tex);
  };
  const dessinerDans = (c, nom, reglerUniformes) => {
    const p = prog(nom);
    gl.bindFramebuffer(gl.FRAMEBUFFER, c ? c.fbo : null);
    if (c) gl.viewport(0, 0, c.l, c.h);
    gl.useProgram(p.p);
    reglerUniformes(p.u);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const passeContact = (o) => {
    if (!cibles.contact) return;
    dessinerDans(cibles.contact, 'contact', (u) => {
      lier(0, cibles.scene.profondeur);
      gl.uniform1i(u.uProfondeur, 0);
      gl.uniformMatrix4fv(u.uInvProj, false, o.invProjection);
      gl.uniform2f(u.uTexelProf, 1 / rl, 1 / rh);
      gl.uniform1f(u.uEchelleRayon, o.projection[5] * rh * 0.5);
      gl.uniform1f(u.uImage, image % 64);
    });
  };
  // @ecran:debut
  /** Les reflets à l'écran : la marche dans la profondeur, et le terme de reflet remplacé là où elle touche. */
  const passeEcran = (o) => {
    dessinerDans(cibles.ecran, 'ecran', (u) => {
      lier(0, cibles.scene.tex);
      lier(1, cibles.scene.profondeur);
      lier(2, cibles.scene.terme);
      lier(3, cibles.scene.poids);
      gl.uniform1i(u.uCouleur, 0);
      gl.uniform1i(u.uProfondeur, 1);
      gl.uniform1i(u.uTerme, 2);
      gl.uniform1i(u.uPoids, 3);
      gl.uniformMatrix4fv(u.uInvProj, false, o.invProjection);
      gl.uniformMatrix4fv(u.uProj, false, o.projection);
      gl.uniform2f(u.uTexel, 1 / rl, 1 / rh);
    });
  };
  // @ecran:fin
  const passeLissage = (o) => {
    const h = cibles.historique[courant];
    const avant = cibles.historique[1 - courant];
    dessinerDans(h, 'lissage', (u) => {
      lier(0, cibles.scene.tex); // @!ecran
      lier(0, cibles.ecran ? cibles.ecran.tex : cibles.scene.tex); // @ecran
      lier(1, cibles.contact ? cibles.contact.tex : blanc);
      lier(2, cibles.scene.profondeur);
      lier(3, avant.tex);
      gl.uniform1i(u.uCouleur, 0);
      gl.uniform1i(u.uContact, 1);
      gl.uniform1i(u.uProfondeur, 2);
      gl.uniform1i(u.uHistorique, 3);
      gl.uniformMatrix4fv(u.uInvVueProj, false, o.invVueProjection);
      gl.uniformMatrix4fv(u.uVueProjPrec, false, vpPrecedente ?? o.vueProjection);
      gl.uniform2f(u.uTexel, 1 / rl, 1 / rh);
      gl.uniform1f(u.uMelange, reinit ? 1 : ${MELANGE_LISSAGE});
      gl.uniform1f(u.uForceContact, cibles.contact ? ${FORCE_CONTACT} : 0);
    });
  };
  const passeExposition = (o) => {
    if (reglages.exposition !== undefined) return;
    const source = cibles.historique[courant];
    const [l64, l16, l4, l1] = cibles.luminance;
    dessinerDans(l64, 'luminance', (u) => { lier(0, source.tex); gl.uniform1i(u.uSource, 0); });
    for (const [de, vers] of [[l64, l16], [l16, l4], [l4, l1]]) {
      dessinerDans(vers, 'reduction', (u) => { lier(0, de.tex); gl.uniform1i(u.uSource, 0); gl.uniform2f(u.uTexelSource, 1 / de.l, 1 / de.h); });
    }
    expoCourante = 1 - expoCourante;
    dessinerDans(cibles.expo[expoCourante], 'exposition', (u) => {
      lier(0, l1.tex);
      lier(1, cibles.expo[1 - expoCourante].tex);
      gl.uniform1i(u.uLuminance, 0);
      gl.uniform1i(u.uPrecedente, 1);
      gl.uniform1f(u.uDt, o.dt);
      gl.uniform1f(u.uReinit, reinit ? 1 : 0);
    });
  };
  const passeMiseAuPoint = (o) => {
    if (!o.miseAuPoint) return;
    dessinerDans(cibles.flou, 'miseAuPoint', (u) => {
      lier(0, cibles.historique[courant].tex);
      lier(1, cibles.scene.profondeur);
      gl.uniform1i(u.uHistorique, 0);
      gl.uniform1i(u.uProfondeur, 1);
      gl.uniformMatrix4fv(u.uInvProj, false, o.invProjection);
      gl.uniform2f(u.uTexel, 1 / rl, 1 / rh);
      gl.uniform1f(u.uNette, Math.max(0.05, o.miseAuPoint.nette));
      gl.uniform1f(u.uFlou, o.miseAuPoint.flou);
      gl.uniform1f(u.uRayonMax, (2 + 12 * o.miseAuPoint.flou) * (rh / 1080));
    });
  };
  const passeHalo = () => {
    const niveaux = cibles.halo;
    if (!niveaux.length) return;
    niveaux.forEach((n, i) => {
      const source = i === 0 ? cibles.historique[courant] : niveaux[i - 1];
      dessinerDans(n, 'haloDescente', (u) => {
        lier(0, source.tex);
        gl.uniform1i(u.uSource, 0);
        gl.uniform2f(u.uTexelSource, 1 / source.l, 1 / source.h);
        gl.uniform1f(u.uPremier, i === 0 ? 1 : 0);
      });
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = niveaux.length - 2; i >= 0; i--) {
      const source = niveaux[i + 1];
      dessinerDans(niveaux[i], 'haloRemontee', (u) => {
        lier(0, source.tex);
        gl.uniform1i(u.uSource, 0);
        gl.uniform2f(u.uTexelSource, 1 / source.l, 1 / source.h);
      });
    }
    gl.disable(gl.BLEND);
  };
  const passeFinition = (o) => {
    dessinerDans(null, 'finition', (u) => {
      gl.viewport(0, 0, o.largeurEcran, o.hauteurEcran);
      lier(0, cibles.historique[courant].tex);
      lier(1, cibles.flou.tex);
      lier(2, cibles.halo.length ? cibles.halo[0].tex : blanc);
      lier(3, cibles.expo[expoCourante].tex);
      lier(4, etalonnage.tex, true);
      gl.uniform1i(u.uHistorique, 0);
      gl.uniform1i(u.uFlou, 1);
      gl.uniform1i(u.uHalo, 2);
      gl.uniform1i(u.uExposition, 3);
      gl.uniform1i(u.uEtalonnage, 4);
      gl.uniform1f(u.uMiseAuPoint, o.miseAuPoint ? 1 : 0);
      gl.uniform1f(u.uForceHalo, cibles.halo.length ? ${chaine('§FORCE§')} : 0);
      gl.uniform1f(u.uNormeHalo, cibles.halo.length ? 1 / cibles.halo.length : 0);
      gl.uniform1f(u.uExpositionFixe, reglages.exposition ?? 0);
      gl.uniform1f(u.uForceEtalonnage, etalonnage.pret ? (reglages.force ?? 1) : 0);
      gl.uniform1f(u.uTailleEtalonnage, etalonnage.taille);
      gl.uniform1f(u.uImage, image % 64);
    });
  };

  return {
    /** Avant la scène : la taille du rendu (adaptée à l'appareil), et la cible de la scène, liée et effacée par l'appelant. */
    commencer(largeurEcran, hauteurEcran) {
      const maintenant = performance.now();
      const duree = dernier === undefined ? 16.7 : maintenant - dernier;
      dernier = maintenant;
      const change = resolution.noter(duree, maintenant);
      const l = Math.max(1, Math.round(largeurEcran * resolution.echelle));
      const h = Math.max(1, Math.round(hauteurEcran * resolution.echelle));
      if (change || l !== rl || h !== rh || !cibles) {
        rl = l;
        rh = h;
        allouer();
      }
      // @mesures:debut
      mesurerCetteImage = Boolean(this.mesurer) && image % 30 === 0;
      if (mesurerCetteImage) debutScene = attendre();
      // @mesures:fin
      gl.bindFramebuffer(gl.FRAMEBUFFER, cibles.scene.fbo);
      gl.viewport(0, 0, rl, rh);
      // @ecran:debut
      if (ecranActif) {
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
        gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]);
        gl.clearBufferfv(gl.COLOR, 2, [0, 0, 0, 0]);
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE, gl.NONE]);
      }
      // @ecran:fin
      return { largeur: rl, hauteur: rh };
    },
    // @ecran:debut
    /** Les reflets à l'écran : la scène écrit aussi le terme et le poids du reflet (sur ordinateur seulement, choix C4). */
    activerEcran() {
      if (ecranActif || telephone) return;
      ecranActif = true;
      rl = 0;
    },
    /** Pendant les formes opaques : les trois sorties ; avant et après (ciel, eau, transparents) : la couleur seule. */
    sortiesEcran(toutes) {
      if (!ecranActif) return;
      gl.drawBuffers(toutes ? [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2] : [gl.COLOR_ATTACHMENT0, gl.NONE, gl.NONE]);
    },
    get ecran() { return ecranActif; },
    // @ecran:fin
    /** La vue-projection décalée d'une fraction de pixel (suite de Halton) : le lissage voit chaque bord sous 8 angles. */
    decaler(vp) {
      const [jx, jy] = DECALAGES[image % DECALAGES.length];
      const ox = (2 * jx) / rl, oy = (2 * jy) / rh;
      const r = Array.from(vp);
      for (let c = 0; c < 4; c++) {
        r[c * 4] = vp[c * 4] + ox * vp[c * 4 + 3];
        r[c * 4 + 1] = vp[c * 4 + 1] + oy * vp[c * 4 + 3];
      }
      return r;
    },
    /** Après la scène : les passes, jusqu'à l'écran. o : { vueProjection, invVueProjection, projection, invProjection, miseAuPoint?, largeurEcran, hauteurEcran }. */
    terminer(o) {
      const maintenant = performance.now();
      o.dt = Math.min(0.25, (maintenant - (this.dernierTerminer ?? maintenant - 16.7)) / 1000);
      this.dernierTerminer = maintenant;
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.bindVertexArray(null);
      let t = 0; // @mesures
      if (mesurerCetteImage) t = noter('sceneMs', debutScene); // @mesures
      passeContact(o);
      if (mesurerCetteImage && cibles.contact) t = noter('contactMs', t); // @mesures
      if (cibles.ecran) passeEcran(o); // @ecran
      if (mesurerCetteImage && cibles.ecran) t = noter('ecranMs', t); // @mesures // @ecran
      passeLissage(o);
      if (mesurerCetteImage) t = noter('lissageMs', t); // @mesures
      passeExposition(o);
      if (mesurerCetteImage && reglages.exposition === undefined) t = noter('expositionMs', t); // @mesures
      passeMiseAuPoint(o);
      if (mesurerCetteImage && o.miseAuPoint) t = noter('miseAuPointMs', t); // @mesures
      passeHalo(o);
      if (mesurerCetteImage && cibles.halo.length) t = noter('haloMs', t); // @mesures
      passeFinition(o);
      // @mesures:debut
      if (mesurerCetteImage) {
        noter('finitionMs', t);
        if (this.idMesures) enregistrerEffetsMesures(this.idMesures, texteEffets({ echelle: resolution.echelle, ...durees }));
      }
      // @mesures:fin
      for (let u = 0; u < 5; u++) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindTexture(gl.TEXTURE_3D, null); }
      gl.activeTexture(gl.TEXTURE0);
      gl.enable(gl.DEPTH_TEST);
      vpPrecedente = o.vueProjection;
      courant = 1 - courant;
      reinit = false;
      image++;
    },
    /** La résolution du rendu, de 0,7 à 1 (lue par les mesures). */
    get echelle() { return resolution.echelle; },
    detruire() {
      if (cibles) for (const c of [cibles.scene, cibles.contact, ...cibles.historique, cibles.flou, ...cibles.halo, ...cibles.luminance, ...cibles.expo]) libererCible(gl, c);
      if (cibles && cibles.ecran) { libererCible(gl, cibles.ecran); gl.deleteTexture(cibles.scene.terme); gl.deleteTexture(cibles.scene.poids); } // @ecran
      cibles = null;
      for (const p of Object.values(programmes)) gl.deleteProgram(p.p);
      gl.deleteTexture(blanc);
      gl.deleteTexture(etalonnage.tex);
    },
  };
}
`.replace(JSON.stringify('§FORCE§'), 'forceHalo');

/** Le module, avec ou sans les mesures des effets (points d'accroche `// @mesures`). */
export const realisteJs = (avecMesures = false, avecEcran = false): string => filtrerMesures(filtrerAccroche(REALISTE_JS_SOURCE, 'ecran', avecEcran), avecMesures);

/** Le flou par défaut, pour la forme « mise au point » sans « avec flou ». */
export const FLOU_DEFAUT_JS = FLOU_DEFAUT;
