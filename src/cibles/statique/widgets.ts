/**
 * Les éléments d'écran sur le site statique (plan
 * 2026-10-30-mise-en-page-et-elements, chapitre 5) : icône, badge, avatar,
 * progression, chargement, étoiles, compteur, code QR, onglets, dépliants,
 * accordéon, carrousel, fil d'Ariane.
 *
 * Une page statique s'écrit deux fois : en HTML de départ, et en JavaScript
 * qui la redessine. Pour ne pas écrire chaque élément deux fois, chacun est
 * décrit ici par un petit arbre (`Noeud`) que `page.ts` écrit dans les deux
 * formes. Une valeur qui change (l'onglet ouvert) porte son expression
 * JavaScript et sa valeur de départ.
 */
import type { NoeudVue, Reglages, GenreWidget, LangueRI } from '../../ri/types.js';
import { messageEnCode, messageEnLangues } from '../../i18n/messages.js';
import { TEXTES_VERIFICATION, type ReglageVerification } from '../commun/verification-humaine.js';
import { NOM_DU_CHOIX } from '../../i18n/messages-langues.js';
import { chaine } from '../web/noms.js';

/** « Langue » dans chaque langue : le nom du sélecteur, lu par les lecteurs d'écran. */
import { chercherIcone } from '../../vocabulaire/icones.js';

/** Un attribut : fixe, ou calculé par le script avec sa valeur de départ. */
export type Attr = string | boolean | { js: string; initial: string | boolean };

export type Enfant =
  | Noeud
  | { texte: string }
  | { js: string; initial: string }
  /** Le contenu du bloc, écrit par le générateur de la page. */
  | { vue: NoeudVue[] }
  /** Une icône de Lucide, en SVG en ligne. */
  | { icone: string; classe?: string; label?: string | { js: string; initial: string } }
  /** Un code QR dessiné par le script (aucun encodeur dans le compilateur). */
  | { qr: string }
  | { signature: string }
  /** Un élément vivant, rendu par une fonction du module onde.js : le code JavaScript qui le crée. */
  | { vivant: string }
  /** Le contenu d'un avatar : sa photo ou ses initiales. */
  | { avatar: { nom: string; photo?: string; initialNom: string; initialPhoto?: string } }
  /** Des étoiles (dessinées par `etoiles` dans le script, calculées ici pour le HTML de départ). */
  | { etoiles: { js: string; initial: number; maximum: number; change?: string; label: string | { js: string; initial: string }; classes: string } };

export interface Noeud {
  tag: string;
  attrs: [string, Attr][];
  enfants: Enfant[];
}

const n = (tag: string, attrs: [string, Attr][], ...enfants: Enfant[]): Noeud => ({ tag, attrs, enfants });
const cls = (...parts: (string | undefined | false)[]) => parts.filter(Boolean).join(' ');

/** Ce que la page sait calculer pour un widget : la valeur et le texte, en JavaScript et au départ. */
export interface AideWidget {
  /** La page est vivante (moteur Humalis) : elle peut porter un élément créé par un module. */
  moteur?: boolean;
  /** La valeur comme expression JavaScript, et sa valeur de départ. */
  valeur: { js: string; initial: unknown };
  /** Le contenu texte (avec format français) : expression JS et texte de départ. */
  texte: { js: string; initial: string };
  /** Le texte si la valeur est un texte sans {variable}. */
  litteral?: string;
  /** Les classes (styles nommés + `avec style`). */
  classes: string;
  styles: string[];
  reglages: Reglages;
  minimum?: number;
  maximum?: number;
  /** « progression lus avec maximum serie.tomes » : le maximum (expression JS et valeur de départ). */
  maximumValeur?: { js: string; initial: unknown };
  /** La photo d'un avatar (expression JS et valeur de départ). */
  photo?: { js: string; initial: string };
  /** La variable liée (compteur, étoiles modifiables), en JavaScript. */
  variable?: string;
  /** `humalis-onglet-12` : de quoi fabriquer des identifiants. */
  id: string;
  /** Les langues du site, pour le sélecteur de langue. */
  langues?: LangueRI[];
  /** « verification humaine » : le fournisseur choisi au déploiement (rien : pas réglé). */
  verification?: ReglageVerification;
  /** « vue document » : l'adresse de la page relais (« humalis/apercu.html » sur le site statique, « /humalis/… » ailleurs). */
  relais?: string;
  /** Un audio : sa source et ses textes (fixes, ou calculés par le script). */
  audio?: { source: Attr; description?: Attr; transcription?: { js: string; initial: string } };
  /** Une description avec des {valeurs} : l'expression JS et le texte de départ. */
  description?: { js: string; initial: string };
}

/** Les droits d'une vue web : ses scripts, sa session, ses formulaires et ses fenêtres ; rien d'autre (ni la page qui l'encadre). */
const SANDBOX_VUE_WEB = 'allow-scripts allow-same-origin allow-forms allow-popups';
/** Une adresse de vue web venue d'une variable : seule une adresse https:// s'ouvre, sinon une page vide. */
export const adresseSure = (valeur: unknown): string => (typeof valeur === 'string' && /^https:\/\//i.test(valeur.trim()) ? valeur.trim() : 'about:blank');
/** La même règle, écrite dans le code produit. */
const adresseSureJs = (js: string): string => `((a) => (/^https:\\/\\//i.test(a) ? a : 'about:blank'))(String(${js} ?? '').trim())`;

const lucide = (nom: string | undefined) => chercherIcone(nom ?? '')?.lucide ?? 'circle-help';

export function arbreWidget(genre: GenreWidget, a: AideWidget): Enfant {
  // Avec des langues, la description suit la langue courante ; le HTML de départ est dans la langue de base.
  const description: string | { js: string; initial: string } | undefined = a.description ?? (a.reglages.descriptionLangues
    ? { js: messageEnCode(a.reglages.descriptionLangues, chaine), initial: a.reglages.description! }
    : a.reglages.description);
  switch (genre) {
    // L'image d'une réunion : un élément propre, rempli par src/humalis/reunion.js.
    case 'reunion':
      return n('humalis-reunion', [['class', cls('humalis-reunion', a.classes)]]);
    case 'icone':
      return { icone: lucide(a.litteral), classe: cls('humalis-icone', a.classes), label: a.reglages.decoratif ? undefined : description };
    case 'badge':
      return n('span', [['class', cls('humalis-badge', a.classes)]], a.texte);
    case 'avatar':
      return n(
        'span',
        [['class', cls('humalis-avatar', a.classes)], ['role', 'img'], ['aria-label', { js: a.texte.js, initial: a.texte.initial }]],
        { avatar: { nom: a.valeur.js, photo: a.photo?.js, initialNom: a.texte.initial, initialPhoto: a.photo?.initial } },
      );
    case 'progression': {
      const max = a.maximum ?? 100;
      const indeterminee = a.valeur.initial === null || a.valeur.initial === undefined;
      // « avec maximum serie.tomes » : le maximum suit la valeur ; 0 (une série sans tome) donne 0 %.
      const lu = a.maximumValeur;
      const maxJs = lu ? lu.js : String(max);
      const maxInitial = lu ? Number(lu.initial) || 0 : max;
      const barre = n('progress', [
        ['class', 'humalis-progression'],
        ['max', lu ? { js: `String(${lu.js})`, initial: String(lu.initial ?? '') } : String(max)],
        // Un maximum lu qui vaut 0 : le navigateur le remplacerait par 1 (barre pleine) ; la barre reste vide.
        ...(indeterminee
          ? []
          : ([['value', lu ? { js: `String(${maxJs} > 0 ? ${a.valeur.js} : 0)`, initial: String(maxInitial > 0 ? a.valeur.initial : 0) } : { js: `String(${a.valeur.js})`, initial: String(a.valeur.initial) }]] as [string, Attr][])),
        ...(description ? ([['aria-label', description]] as [string, Attr][]) : []),
      ]);
      if (!a.reglages.pourcentage && !a.classes) return barre;
      return n(
        'div',
        [['class', cls('humalis-progression-ligne', a.classes)]],
        barre,
        ...(a.reglages.pourcentage && !indeterminee
          ? [n('span', [], lu
              ? { js: `(${maxJs} > 0 ? Math.round((${a.valeur.js} / ${maxJs}) * 100) : 0) + ' %'`, initial: `${maxInitial > 0 ? Math.round((Number(a.valeur.initial) / maxInitial) * 100) : 0} %` }
              : { js: `Math.round((${a.valeur.js} / ${max}) * 100) + ' %'`, initial: `${Math.round((Number(a.valeur.initial) / max) * 100)} %` })]
          : []),
      );
    }
    case 'chargement':
      return n(
        'span',
        [['class', cls('humalis-chargement', a.classes)], ['role', 'status'], ...(a.litteral === '' ? ([['aria-label', 'Chargement']] as [string, Attr][]) : [])],
        n('span', [['class', 'humalis-chargement-rond'], ['aria-hidden', 'true']]),
        ...(a.litteral === '' ? [] : [a.texte]),
      );
    case 'etoiles':
      return {
        etoiles: {
          js: a.valeur.js,
          initial: Number(a.valeur.initial) || 0,
          maximum: a.maximum ?? 5,
          change: a.reglages.modifiable && a.variable ? `(valeur) => { ${a.variable} = valeur; }` : undefined,
          label: description ?? { js: `'Note : ' + formaterNombre(${a.valeur.js}) + ' sur ${a.maximum ?? 5}'`, initial: `Note : ${a.valeur.initial} sur ${a.maximum ?? 5}` },
          classes: cls('humalis-etoiles', a.classes),
        },
      };
    case 'compteur': {
      const v = a.variable!;
      const min = a.minimum;
      const max = a.maximum;
      const initial = Number(a.valeur.initial);
      return n(
        'div',
        [['class', cls('humalis-compteur', a.classes)], ['role', 'group'], ['aria-label', description ?? 'Quantité']],
        n('button', [['type', 'button'], ['aria-label', 'Diminuer'], ['data-humalis', `${a.id}-moins`], ['disabled', min === undefined ? false : { js: `${v} <= ${min}`, initial: initial <= min }], ['onclick', `() => { ${v} = ${min === undefined ? `${v} - 1` : `Math.max(${min}, ${v} - 1)`}; }`]], { texte: '–' }),
        n('output', [['aria-live', 'polite']], { js: `String(${v})`, initial: String(initial) }),
        n('button', [['type', 'button'], ['aria-label', 'Augmenter'], ['data-humalis', `${a.id}-plus`], ['disabled', max === undefined ? false : { js: `${v} >= ${max}`, initial: initial >= max }], ['onclick', `() => { ${v} = ${max === undefined ? `${v} + 1` : `Math.min(${max}, ${v} + 1)`}; }`]], { texte: '+' }),
      );
    }
    case 'qr':
      return n('span', [['class', cls('humalis-qr', a.classes)], ['role', 'img'], ['aria-label', description ?? 'Code QR']], { qr: a.valeur.js });
    case 'ondeMicro':
      return n('span', [['class', cls('humalis-onde-micro-place', a.classes)]], ...(a.moteur ? [{ vivant: 'ondeDuMicro()' }] : []));
    case 'signature':
      return n('span', [['class', cls('humalis-signature', a.classes)]], { signature: a.valeur.js });
    case 'vueWeb': {
      // La page d'un autre site, dans un cadre sans droits superflus ; le lien dessous l'ouvre quand le site refuse d'être encadré.
      const adresse: Attr = a.litteral !== undefined ? a.litteral : { js: adresseSureJs(a.valeur.js), initial: adresseSure(a.valeur.initial) };
      return n(
        'div',
        [['class', cls('humalis-vue-web', a.classes)]],
        // Les droits du cadre sont posés avant son adresse.
        n('iframe', [
          ['sandbox', SANDBOX_VUE_WEB],
          ['referrerpolicy', 'strict-origin-when-cross-origin'],
          ['loading', 'lazy'],
          ['title', description ?? 'Page web'],
          ['class', 'humalis-vue-web-cadre'],
          ['src', adresse],
        ]),
        n('a', [['class', 'humalis-vue-web-lien'], ['href', adresse], ['target', '_blank'], ['rel', 'noopener noreferrer']], { texte: 'Ouvrir le site' }),
      );
    }
    case 'verificationHumaine': {
      // Le contrôle anti-robots : rendu par le script du fournisseur (commun/verification-humaine.ts).
      const message = (fr: string): string | { js: string; initial: string } => {
        const versions = a.langues && messageEnLangues(fr, a.langues.map((l) => l.code));
        return versions ? { js: messageEnCode(versions, chaine), initial: fr } : fr;
      };
      const nonReglee = message(TEXTES_VERIFICATION.nonReglee);
      return n('div', [
        ['class', cls('humalis-verification', a.classes)],
        ['data-humalis-verification', 'oui'],
        ['role', 'group'],
        ['aria-label', TEXTES_VERIFICATION.nom],
        ...(a.verification ? ([['data-script', a.verification.script], ['data-cle', a.verification.cle], ['data-objet', a.verification.objet]] as [string, Attr][]) : []),
        ['data-indisponible', message(TEXTES_VERIFICATION.indisponible)],
      ], ...(a.verification ? [] : [n('p', [['class', 'humalis-verification-message']], typeof nonReglee === 'string' ? { texte: nonReglee } : nonReglee)]));
    }
    case 'vueDocument': {
      // Un document écrit par le programme, dans un cadre isolé que le script bâtit (commun/vue-document.ts).
      const contenu: Attr = a.litteral !== undefined ? a.litteral : { js: `String(${a.valeur.js} ?? '')`, initial: typeof a.valeur.initial === 'string' ? a.valeur.initial : '' };
      return n('div', [
        ['class', cls('humalis-vue-document', a.classes)],
        ['data-humalis-vue-document', 'oui'],
        ...(a.reglages.scripts ? ([['data-scripts', 'oui']] as [string, Attr][]) : []),
        ['data-titre', description ?? 'Aperçu'],
        ...(a.reglages.scripts && a.relais ? ([['data-relais', a.relais]] as [string, Attr][]) : []),
        ['data-document', contenu],
      ]);
    }
    case 'selecteurLangue': {
      // Chaque langue écrite dans sa langue ; le HTML de départ choisit la première, le script la langue courante.
      const langues = a.langues ?? [];
      const nom = { js: `t({ ${langues.map((l) => `${l.code}: '${NOM_DU_CHOIX[l.code] ?? 'Langue'}'`).join(', ')} })`, initial: NOM_DU_CHOIX[langues[0]?.code] ?? 'Langue' };
      return n(
        'select',
        [['class', cls('humalis-selecteur-langue', a.classes)], ['aria-label', nom], ['oninput', '(evenement) => changerLangue(evenement.target.value)']],
        ...langues.map((l, i) => n('option', [['value', l.code], ['lang', l.code], ['selected', { js: `langue() === '${l.code}'`, initial: i === 0 }]], { texte: l.nom })),
      );
    }
    case 'video': {
      // Jamais de lecture automatique ; seules les premières images sont chargées d'avance.
      const film = a.audio!;
      const lecteur = n('video', [
        ['controls', true],
        ['preload', 'metadata'],
        ['playsinline', true],
        ['src', film.source],
        ...(film.description !== undefined ? ([['aria-label', film.description]] as [string, Attr][]) : []),
        ...(a.reglages.boucle ? ([['loop', true]] as [string, Attr][]) : []),
        ...(film.transcription ? [] : ([['class', cls('humalis-video', a.classes)]] as [string, Attr][])),
      ]);
      if (!film.transcription) return lecteur;
      return n(
        'figure',
        [['class', cls('humalis-video', a.classes)]],
        lecteur,
        n('details', [['class', 'humalis-audio-transcription']], n('summary', [], { texte: 'Lire la transcription' }), n('p', [], film.transcription)),
      );
    }
    case 'audio': {
      // Jamais de lecture automatique ; rien n'est téléchargé avant que la personne lance le son.
      const son = a.audio!;
      const lu = (v: Attr | undefined) => (v === undefined || typeof v === 'boolean' ? "''" : typeof v === 'string' ? JSON.stringify(v) : v.js);
      if (a.reglages.onde && a.moteur) {
        const source = typeof son.source === 'string' && !/^([a-z][a-z0-9+.-]*:|\/)/i.test(son.source) ? `/${son.source}` : son.source;
        return n(
          'figure',
          [['class', cls('humalis-audio humalis-audio-onde', a.classes)]],
          n('span', [], { vivant: `lecteurOnde(${lu(source)}, ${lu(son.description)}, ${a.reglages.boucle === true})` }),
          ...(son.transcription ? [n('details', [['class', 'humalis-audio-transcription']], n('summary', [], { texte: 'Lire la transcription' }), n('p', [], son.transcription))] : []),
        );
      }
      const lecteur = n('audio', [
        ['controls', true],
        ['preload', 'none'],
        ['src', son.source],
        ...(son.description !== undefined ? ([['aria-label', son.description]] as [string, Attr][]) : []),
        ...(a.reglages.boucle ? ([['loop', true]] as [string, Attr][]) : []),
        ...(son.transcription ? [] : ([['class', cls('humalis-audio', a.classes)]] as [string, Attr][])),
      ]);
      if (!son.transcription) return lecteur;
      return n(
        'figure',
        [['class', cls('humalis-audio', a.classes)]],
        lecteur,
        n('details', [['class', 'humalis-audio-transcription']], n('summary', [], { texte: 'Lire la transcription' }), n('p', [], son.transcription)),
      );
    }
    case 'fichier':
      // Refusé avant d'arriver ici (cibles/sources.ts : verifierMediasPourLaCible).
      throw new Error('le choix d’un fichier n’est pas encore produit pour le site statique');
  }
}

/** Les initiales d'un nom : « Camille Martin » donne « CM » (le même calcul que humalis.initiales). */
export function initiales(nom: string): string {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  return ((mots[0]?.[0] ?? '') + (mots.length > 1 ? (mots[mots.length - 1][0] ?? '') : '')).toUpperCase();
}

// ─── Les blocs ───────────────────────────────────────────────────────────

export interface AideComposite {
  genre: 'onglets' | 'deroulant' | 'accordeon' | 'carrousel' | 'filAriane';
  id: string;
  classes: string;
  reglages: Reglages;
  /** Une description avec des {valeurs} : l'expression JS et le texte de départ. */
  description?: { js: string; initial: string };
  /** Chaque partie : son titre (expression et texte de départ), son icône, son contenu. */
  parties: { titre: { js: string; initial: string }; icone?: string; corps: NoeudVue[] }[];
  /** L'état caché : son nom JavaScript et sa valeur de départ. */
  etat?: { js: string; initial: number | boolean };
  /** Un dépliant : vrai quand il est ouvert (JavaScript et départ), et ce qui le bascule. */
  ouvert?: { js: string; initial: boolean };
  basculer?: string;
  /** Le contenu du bloc (carrousel, accordéon). */
  corps: NoeudVue[];
  /** Un deroulant posé dans un menu : un sous-menu (src/ri/construire.ts). */
  sousMenu?: 'ligne' | 'colonne';
}

export function arbreComposite(c: AideComposite): Noeud {
  switch (c.genre) {
    case 'onglets': {
      const sel = c.etat!.js;
      const depart = Number(c.etat!.initial);
      return n(
        'div',
        [['class', cls('humalis-onglets', c.classes)]],
        n(
          'div',
          [['role', 'tablist'], ['class', 'humalis-onglets-barre']],
          ...c.parties.map((p, i) =>
            n(
              'button',
              [
                ['type', 'button'],
                ['role', 'tab'],
                ['id', `${c.id}-onglet-${i}`],
                ['data-humalis', `${c.id}-onglet-${i}`],
                ['aria-selected', { js: `String(${sel} === ${i})`, initial: String(depart === i) }],
                ['aria-controls', `${c.id}-panneau-${i}`],
                ['tabindex', { js: `${sel} === ${i} ? '0' : '-1'`, initial: depart === i ? '0' : '-1' }],
                ['class', 'humalis-onglet'],
                ['onclick', `() => { ${sel} = ${i}; }`],
              ],
              ...(p.icone ? [{ icone: lucide(p.icone), classe: 'humalis-icone' }] : []),
              p.titre,
            ),
          ),
        ),
        ...c.parties.map((p, i) =>
          n(
            'div',
            [['role', 'tabpanel'], ['id', `${c.id}-panneau-${i}`], ['aria-labelledby', `${c.id}-onglet-${i}`], ['class', 'humalis-onglets-panneau'], ['hidden', { js: `${sel} !== ${i}`, initial: depart !== i }]],
            { vue: p.corps },
          ),
        ),
      );
    }
    case 'deroulant': {
      const ouvert = c.ouvert!;
      // « menu : … deroulant "Ressources" : » : un sous-menu. Le bouton ouvre et ferme sa liste (le même état que le
      // déroulant) ; le clavier, Échap, le clic à côté et la page active viennent du script des sous-menus.
      if (c.sousMenu) {
        return n(
          'div',
          [['class', cls('humalis-sous-menu', c.classes)]],
          n(
            'button',
            [['type', 'button'], ['id', `${c.id}-titre`], ['data-humalis', `${c.id}-titre`], ['aria-expanded', { js: `String(${ouvert.js})`, initial: String(ouvert.initial) }], ['aria-controls', `${c.id}-zone`], ['class', 'humalis-sous-menu-bouton'], ['onclick', `() => { ${c.basculer}; }`]],
            ...(c.parties[0].icone ? [{ icone: lucide(c.parties[0].icone), classe: 'humalis-icone' }] : []),
            n('span', [], c.parties[0].titre),
          ),
          n('div', [['id', `${c.id}-zone`], ['aria-labelledby', `${c.id}-titre`], ['class', 'humalis-sous-menu-liste'], ['hidden', { js: `!(${ouvert.js})`, initial: !ouvert.initial }]], { vue: c.corps }),
        );
      }
      return n(
        'div',
        [['class', cls('humalis-deroulant', c.classes)]],
        n(
          'button',
          [['type', 'button'], ['id', `${c.id}-titre`], ['data-humalis', `${c.id}-titre`], ['aria-expanded', { js: `String(${ouvert.js})`, initial: String(ouvert.initial) }], ['aria-controls', `${c.id}-zone`], ['class', 'humalis-deroulant-titre'], ['onclick', `() => { ${c.basculer}; }`]],
          ...(c.parties[0].icone ? [{ icone: lucide(c.parties[0].icone), classe: 'humalis-icone' }] : []),
          n('span', [], c.parties[0].titre),
        ),
        n('div', [['role', 'region'], ['id', `${c.id}-zone`], ['aria-labelledby', `${c.id}-titre`], ['class', 'humalis-deroulant-zone'], ['hidden', { js: `!(${ouvert.js})`, initial: !ouvert.initial }]], { vue: c.parties[0] ? c.corps : [] }),
      );
    }
    case 'accordeon':
      return n('div', [['class', cls('humalis-accordeon', c.classes)]], { vue: c.corps });
    case 'carrousel':
      return n(
        'section',
        [
          ['class', cls('humalis-carrousel', c.classes)],
          ['aria-roledescription', 'carrousel'],
          ['aria-label', c.description ?? (c.reglages.descriptionLangues ? { js: messageEnCode(c.reglages.descriptionLangues, chaine), initial: c.reglages.description! } : (c.reglages.description ?? 'Carrousel'))],
          ['data-humalis-carrousel', c.id],
          ...(c.reglages.automatique ? ([['data-automatique', String(c.reglages.automatique)]] as [string, Attr][]) : []),
          ...(c.reglages.visibles ? ([['style', `--humalis-visibles: ${c.reglages.visibles}`]] as [string, Attr][]) : []),
        ],
        n('div', [['class', 'humalis-carrousel-piste']], { vue: c.corps }),
      );
    case 'filAriane':
      return n(
        'nav',
        [['aria-label', "Fil d'Ariane"], ['class', cls('humalis-fil', c.classes)]],
        n('ol', [], ...c.parties.map((p, i) => n('li', i === c.parties.length - 1 ? [['aria-current', 'page']] : [], { vue: p.corps }))),
      );
  }
}
