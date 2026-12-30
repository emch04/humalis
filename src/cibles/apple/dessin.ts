/**
 * Le moteur de « dessinee pour 1440 par 900 » : boîtes, flex, grille, placement absolu, dégradés,
 * formes découpées et icônes tracées, à l'échelle de la fenêtre. Les styles viennent de css-exact.ts.
 */
import type { IconeDessinee } from '../../icones-svg.js';
import { BORDS_DE_PAGE_SWIFT } from '../commun/bords-de-page.js';
import { SENS_DU_DEFILEMENT_SWIFT } from '../commun/sens-du-defilement.js';
import { EFFETS_DESSIN_SWIFT } from './effets-dessin.js';

import { ANNEAU_SWIFT, FOCUS_SWIFT, ETAT_FOCUS, SUIVI_FOCUS } from './focus.js';
import { HAUTEUR_SWIFT, SELECTION_SWIFT } from './saisie-css.js';
import { RADIOS_SWIFT } from './radios.js';
import { PASSAGE_SWIFT } from './transitions.js';
export const dessinSwift = (css?: import('../commun/css-exact.js').CssExact) => String.raw`// Produit par Humalis : le rendu au point près des pages « dessinee pour ».
import SwiftUI
import CoreImage
#if os(macOS)
import AppKit
#else
import UIKit
#endif

/** zoneHaut : la hauteur de la zone sûre du haut, quand la page passe sous la barre d'état (sinon 0). */
struct ContexteDessin { let z: CGFloat; let vue: CGSize; var zoneHaut: CGFloat = 0; var zoneBas: CGFloat = 0 }

struct MesureHumalis: Codable, Hashable {
    var p: CGFloat?
    var c: CGFloat?
    var v: CGFloat?
    var w: CGFloat?
    var zt: CGFloat?
    var zb: CGFloat?
    var mx: [MesureHumalis]?
    var mn: [MesureHumalis]?
    /** nil : un pourcentage sans base connue vaut « auto ». */
    func en(_ base: CGFloat?, _ x: ContexteDessin) -> CGFloat? {
        if let mx { return mx.compactMap { $0.en(base, x) }.max() }
        if let mn { return mn.compactMap { $0.en(base, x) }.min() }
        var t = (p ?? 0) * x.z + (zb ?? 0) * x.zoneBas + (v ?? 0) * x.vue.height / 100 + (w ?? 0) * x.vue.width / 100 + (zt ?? 0) * x.zoneHaut
        if let c {
            guard let base else { return nil }
            t += base * c / 100
        }
        return t
    }
}

struct MargeHumalis: Codable, Hashable {
    var m: MesureHumalis?
    init(_ m: MesureHumalis?) { self.m = m }
    init(from d: Decoder) throws {
        let c = try d.singleValueContainer()
        m = (try? c.decode(String.self)) == "auto" ? nil : try c.decode(MesureHumalis.self)
    }
    func encode(to e: Encoder) throws {}
    var auto: Bool { m == nil }
}

/** af : « repeat(auto-fill, minmax(af, 1fr)) » ; ft : « auto-fit », sans colonne vide ; mi : le minimum d'un « minmax(mi, …) ». */
struct PisteHumalis: Codable, Hashable { var m: MesureHumalis?; var mi: MesureHumalis?; var fr: CGFloat?; var af: CGFloat?; var ft: Bool? }
struct ArretHumalis: Codable, Hashable { var c: [Double]; var p: CGFloat; var q: CGFloat? }
struct LineaireHumalis: Codable, Hashable { var a: Double; var rp: Bool?; var s: [ArretHumalis] }
struct RadialHumalis: Codable, Hashable { var x: CGFloat; var y: CGFloat; var px: CGFloat?; var py: CGFloat?; var rx: CGFloat; var ry: CGFloat; var ci: Bool?; var rp: Bool?; var s: [ArretHumalis] }
/** La place et la taille d'une couche de dégradé qui ne remplit pas sa boîte. */
struct TuileHumalis: Codable, Hashable {
    var w: MesureHumalis?; var h: MesureHumalis?; var x: MesureHumalis; var y: MesureHumalis; var rp: String?
    @MainActor func cadre(_ t: CGSize, _ c: ContexteDessin) -> CGRect {
        let l = w?.en(t.width, c) ?? t.width, h = h?.en(t.height, c) ?? t.height
        return CGRect(x: x.en(t.width - l, c) ?? 0, y: y.en(t.height - h, c) ?? 0, width: l, height: h)
    }
}
struct ImageFondHumalis: Codable, Hashable { var n: String; var s: String?; var w: MesureHumalis?; var h: MesureHumalis?; var x: MesureHumalis; var y: MesureHumalis; var rp: String? }
struct FondHumalis: Codable, Hashable { var im: ImageFondHumalis?; var c: [Double]?; var l: LineaireHumalis?; var r: RadialHumalis?; var co: ConiqueHumalis?; var t: TuileHumalis? }
struct OmbreHumalis: Codable, Hashable { var x: CGFloat; var y: CGFloat; var f: CGFloat; var e: CGFloat; var c: [Double]; var i: Bool? }
/** « animation » : chaque étape est un style entier ; « n » : combien de fois (0 : sans fin). */
struct AnimationDuCssHumalis: Codable, Hashable {
    struct Etape: Codable, Hashable { let p: Double; let s: StyleHumalis }
    let d: Double; var r: Double?; var c: [Double]?; var n: Double?; var v: String?; var f: String?; let e: [Etape]
    var avant: Bool { f == "backwards" || f == "both" }
    var apres: Bool { f == "forwards" || f == "both" }
    /** Ce tour va-t-il de l'arrivée au départ ? */
    func inverse(_ tour: Int) -> Bool { (v == "reverse" || v == "alternate-reverse") != ((v == "alternate" || v == "alternate-reverse") && tour % 2 == 1) }
    func courbe(_ duree: Double) -> Animation {
        let c = c ?? [0.25, 0.1, 0.25, 1]
        return .timingCurve(c[0], c[1], c[2], c[3], duration: duree)
    }
}

/** « animation-timeline: scroll() » : ce que l'élément devient pendant que la page défile de « de » à « a » points. */
struct TrajetHumalis: Codable, Hashable {
    let de: CGFloat, a: CGFloat
    var op: [CGFloat]?, sc: [CGFloat]?, ty: [MesureHumalis]?, fo: [[Double]]?, fl: [CGFloat]?, la: CGFloat?, ha: CGFloat?, ox: CGFloat, oy: CGFloat
    /** La part du chemin faite, de 0 à 1. */
    func part(_ defile: CGFloat, _ z: CGFloat) -> CGFloat { min(1, max(0, (defile / z - de) / (a - de))) }
}

/** « transition » : la durée, l'attente et la courbe d'un changement de style. */
struct TransitionHumalis: Codable, Hashable {
    let d: Double; var r: Double?; var c: [Double]?
    var animation: Animation {
        let c = c ?? [0.25, 0.1, 0.25, 1]
        return .timingCurve(c[0], c[1], c[2], c[3], duration: d).delay(r ?? 0)
    }
}

struct BordHumalis: Codable, Hashable {
    var e: CGFloat
    var c: [Double]
    init(from d: Decoder) throws {
        var u = try d.unkeyedContainer()
        e = try u.decode(CGFloat.self)
        c = try u.decode([Double].self)
    }
    func encode(to e: Encoder) throws {}
}

extension Array where Element == Double {
    var couleurHumalis: Color { Color(.sRGB, red: self[0], green: self[1], blue: self[2], opacity: self[3]) }
}

/** Les valeurs d'un style, telles que le JSON les écrit. */
struct DonneesStyleHumalis: Codable, Hashable {
    var d: String?, ix: Bool?, col: Bool?, wr: Bool?, jc: String?, ai: String?, ji: String?, ac: String?, as_: String?, js: String?
    var gl: CGFloat?, gc: CGFloat?, gm: [MesureHumalis?]?, rv: Bool?, wv: Bool?, co: [PisteHumalis]?, ro: [PisteHumalis]?, gcs: Int?, gce: Int?, grs: Int?, gre: Int?
    var pv: [Double]?, an: Bool?, au: Bool?, lr: Bool?, sn: Bool?${css?.barres ? ', baf: Bool?, bac: [[Double]]?' : ''}
    var pa: [CGFloat]?, pm: [MesureHumalis?]?, ma: [MargeHumalis]?, mk: FondHumalis?, bct: Bool?
    /** « width: max-content » (m) ou « fit-content » (f) : la largeur du contenu ; une place offerte ne l'étire pas. */
    var lk: String?
    /** Elle coupe (ou porte un verre) dans un « @media » seulement : sa vue garde la même forme dans tous les cas. */
    var cs: Bool?, vs: Bool?
    var la: MesureHumalis?, ha: MesureHumalis?, lm: MesureHumalis?, hm: MesureHumalis?, lM: MesureHumalis?, hM: MesureHumalis?
    var re: Bool?, ab: Bool?, to: MesureHumalis?, ri: MesureHumalis?, bo: MesureHumalis?, le: MesureHumalis?, z: Double?
    var fg: CGFloat?, fs: CGFloat?, fb: MesureHumalis?
    var tx: MesureHumalis?, ty: MesureHumalis?, ro2: Double?
    var fo: [FondHumalis]?, ar: [CGFloat]?, bd: [BordHumalis?]?, om: [OmbreHumalis]?, po: [[MesureHumalis]]?, op: Double?, oh: Bool?, sc: Bool?, cach: Bool?
    var ic: Int?, fi: Int?, fip: ImageFondHumalis?, cv: Bool?, ins: Bool?, lc: Int?, ra: [PisteHumalis]?, dn: Bool?, pz: CGFloat?, rt: CGFloat?, sx: Bool?, sp: Bool?, sa: String?
    var nu: Int?, dr: Bool?, ev: Int?, cn: Int?, cw: CGFloat?, pj: Int?, es: [CGFloat]?, cl: Bool?, tf: Bool?, cb: Bool?
    var oj: [CGFloat]?, cu: String?, se: Bool?, bt: String?, cr: [Double]?
    var tdc: [Double]?, tds: String?, tde: CGFloat?, uo: CGFloat?, ti: CGFloat?, ba: Bool?
    var xs: [String: String]?, ct: String?, nx: String?, xa: String?, xc: [CGFloat?]?
    var ${css?.contours ? 'anneau: [Double]?, ' : ''}${css?.ornementsControles ? 'ornementsDuControle: [StyleHumalis]?, ' : ''}${css?.selection ? 'choisiFond: [Double]?, choisiTexte: [Double]?, ' : ''}${css?.redimensionnable ? 'vertical: Bool?, ' : ''}fx: Bool?, sk: MesureHumalis?, or: Int?, td: String?, pe: Bool?, ph: [Double]?, aa: [Double]?, st: [Double]?, sw: Double?, ve: Bool?, fl: [Double]?, ec: [CGFloat]?, oo: [CGFloat]?, ${css?.deforme ? 'mt: [CGFloat]?, ' : ''}${css?.passages.size ? 'pas: [String: [Double]]?, ' : ''}tn: TransitionHumalis?, dz: TrajetHumalis?, bl: CGFloat?, bf: [FiltreHumalis]?, ft: [FiltreHumalis]?, mb: String?, sys: Bool?, lg: Int?, ka: AnimationDuCssHumalis?
    var t: CGFloat?, g: Double?, f: String?, c: [Double]?, li: CGFloat?, lp: CGFloat?, tr: CGFloat?, ta: String?, cas: String?, nw: Bool?, el: Bool?, it: Bool?, nb: Bool?, cm: String?

    enum CodingKeys: String, CodingKey {
        case nu, dr, ev, cn, cw, pj, es, cl, tf, cb, ${css?.contours ? 'anneau, ' : ''}${css?.ornementsControles ? 'ornementsDuControle, ' : ''}${css?.selection ? 'choisiFond, choisiTexte, ' : ''}${css?.redimensionnable ? 'vertical, ' : ''}oj, cu, se, bt, cr, d, ix, col, wr, jc, ai, ji, ac, js, gl, gc, gm, rv, wv, co, ro, gcs, gce, grs, gre, pv, an, au, lr, sn, ${css?.barres ? 'baf, bac, ' : ''}pa, pm, ma, mk, bct, lk, cs, vs, la, ha, lm, hm, lM, hM, re, sys, lg, ab, to, ri, bo, le, z, fg, fs, fb, tx, ty, ro2, fo, ar, bd, om, po, op, oh, sc, cach, ic, fi, fip, cv, ins, lc, ra, dn, pz, rt, sx, sp, sa, tdc, tds, tde, uo, ti, ba, xs, ct, nx, xa, xc, fx, sk, or, td, pe, ph, aa, st, sw, ve, fl, ec, oo, ${css?.deforme ? 'mt, ' : ''}${css?.passages.size ? 'pas, ' : ''}tn, dz, bl, bf, ft, mb, ka, t, g, f, c, li, lp, tr, ta, cas, nw, el, it, nb, cm
        case as_ = "as"
    }
}

/**
 * Un style de la page dessinée. Ses valeurs vivent sur le tas, partagées entre les copies et recopiées seulement à la
 * première écriture : une copie ne coûte qu'une référence. Les mises en page (flex, grille) copient beaucoup de styles ;
 * à 2 Ko chacun sur la pile, en Debug, la pile du fil principal d'un iPhone (1 Mo) débordait.
 */
struct StyleHumalis: Codable, Hashable {
    private final class Stockage: @unchecked Sendable { var v: DonneesStyleHumalis; init(_ v: DonneesStyleHumalis) { self.v = v } }
    private var stockage: Stockage

    init() { stockage = Stockage(DonneesStyleHumalis()) }
    /** « text-decoration-color », « -style » (w, d, p, l), « -thickness » et « text-underline-offset ». */
    var tdc: [Double]? { stockage.v.tdc }
    var tds: String? { stockage.v.tds }
    var tde: CGFloat? { stockage.v.tde }
    var uo: CGFloat? { stockage.v.uo }
    /** « text-indent » ; « text-wrap: balance ». */
    var ti: CGFloat? { stockage.v.ti }
    var ba: Bool { stockage.v.ba == true }
    init(from decoder: Decoder) throws { stockage = Stockage(try DonneesStyleHumalis(from: decoder)) }
    func encode(to encoder: Encoder) throws { try stockage.v.encode(to: encoder) }
    static func == (a: StyleHumalis, b: StyleHumalis) -> Bool { a.stockage === b.stockage || a.stockage.v == b.stockage.v }
    func hash(into hacheur: inout Hasher) { stockage.v.hash(into: &hacheur) }

    /** Une écriture : sur des valeurs à soi seul (recopiées d'abord si une autre copie les partage). */
    private mutating func ecrire(_ faire: (inout DonneesStyleHumalis) -> Void) {
        if !isKnownUniquelyReferenced(&stockage) { stockage = Stockage(stockage.v) }
        faire(&stockage.v)
    }

    var d: String? { get { stockage.v.d } set { ecrire { $0.d = newValue } } }
    var ix: Bool? { get { stockage.v.ix } set { ecrire { $0.ix = newValue } } }
    var col: Bool? { get { stockage.v.col } set { ecrire { $0.col = newValue } } }
    var wr: Bool? { get { stockage.v.wr } set { ecrire { $0.wr = newValue } } }
    var jc: String? { get { stockage.v.jc } set { ecrire { $0.jc = newValue } } }
    var ai: String? { get { stockage.v.ai } set { ecrire { $0.ai = newValue } } }
    var ji: String? { get { stockage.v.ji } set { ecrire { $0.ji = newValue } } }
    var ac: String? { get { stockage.v.ac } set { ecrire { $0.ac = newValue } } }
    var as_: String? { get { stockage.v.as_ } set { ecrire { $0.as_ = newValue } } }
    var js: String? { get { stockage.v.js } set { ecrire { $0.js = newValue } } }
    var gl: CGFloat? { get { stockage.v.gl } set { ecrire { $0.gl = newValue } } }
    var gc: CGFloat? { get { stockage.v.gc } set { ecrire { $0.gc = newValue } } }
    var rv: Bool { stockage.v.rv == true }
    var wv: Bool { stockage.v.wv == true }
    /** L'écart entre les rangées, ou entre les colonnes ; « base » : la taille du contenu, pour un écart en pour cent. */
    func ecart(rangees: Bool, _ base: CGFloat?, _ x: ContexteDessin) -> CGFloat {
        if let m = stockage.v.gm?[rangees ? 0 : 1] { return max(0, m.en(base, x) ?? 0) }
        return ((rangees ? gl : gc) ?? 0) * x.z
    }
    var co: [PisteHumalis]? { get { stockage.v.co } set { ecrire { $0.co = newValue } } }
    var ro: [PisteHumalis]? { get { stockage.v.ro } set { ecrire { $0.ro = newValue } } }
    var gcs: Int? { get { stockage.v.gcs } set { ecrire { $0.gcs = newValue } } }
    var gce: Int? { get { stockage.v.gce } set { ecrire { $0.gce = newValue } } }
    var grs: Int? { get { stockage.v.grs } set { ecrire { $0.grs = newValue } } }
    var gre: Int? { get { stockage.v.gre } set { ecrire { $0.gre = newValue } } }
    var pv: [Double]? { stockage.v.pv }
    /** « display: table » : « border-spacing » (colonnes, rangées), « border-collapse: collapse », « table-layout: fixed » ; une cellule posée en bas. */
    /** « direction: rtl » : son contenu se range de droite à gauche. « writing-mode: vertical-… » : les lignes de son texte sont debout. */
    var dr: Bool { stockage.v.dr == true }
    func numerote(_ rang: Int) -> StyleHumalis {
        guard let ct = stockage.v.ct else { return self }
        var t = self
        t.ecrire { $0.ct = ct.replacingOccurrences(of: "\u{E000}", with: String((stockage.v.nu ?? 0) + rang)) }
        return t
    }
    var ev: Int? { stockage.v.ev }
    /** « column-count », « column-width » : un contenu en colonnes de journal. */
    var cn: Int? { stockage.v.cn }
    /** « anchor-size(width) » : cette mesure s'ajoute à la largeur (ou à la hauteur) de l'élément nommé. */
    func aLaTaille(_ ancre: CGSize?, _ z: CGFloat) -> StyleHumalis {
        guard let dits = stockage.v.xs else { return self }
        var t = self
        func plus(_ m: MesureHumalis?, _ champ: String) -> MesureHumalis? { guard let dit = dits[champ] else { return m }; return ancre.map { MesureHumalis(p: (m?.p ?? 0) + (dit == "l" ? $0.width : $0.height) / z) } }
        t.la = plus(la, "la"); t.ha = plus(ha, "ha"); t.lm = plus(lm, "lm"); t.hm = plus(hm, "hm")
        return t
    }
    func selonLAncre(_ champ: String, _ m: MesureHumalis?, _ base: CGFloat?, _ x: ContexteDessin, _ ancre: CGSize?) -> CGFloat? {
        guard let dit = stockage.v.xs?[champ] else { return m?.en(base, x) }
        // L'élément nommé n'est pas là : la mesure ne vaut rien, comme dans un navigateur.
        guard let ancre else { return nil }
        return (m?.en(base, x) ?? 0) + (dit == "l" ? ancre.width : ancre.height)
    }
    var cw: CGFloat? { stockage.v.cw }
    /** À l'impression : 1, une feuille neuve avant lui ; 2, après lui ; 4, il ne se coupe pas. */
    var pj: Int? { stockage.v.pj }
    var es: [CGFloat]? { stockage.v.es }
    var cl: Bool { stockage.v.cl == true }
    var tf: Bool { stockage.v.tf == true }
    var cb: Bool { stockage.v.cb == true }
    var an: Bool? { stockage.v.an }
    var au: Bool? { stockage.v.au }
    var sn: Bool? { stockage.v.sn }
${css?.barres ? '    var baf: Bool? { stockage.v.baf }\n    var bac: [[Double]]? { stockage.v.bac }\n' : ''}    /** « largeur reglable » : la largeur que la personne a choisie, posée par l'application. */
    var lr: Bool? { get { stockage.v.lr } set { ecrire { $0.lr = newValue } } }
    var pm: [MesureHumalis?]? { get { stockage.v.pm } set { ecrire { $0.pm = newValue } } }
    var mk: FondHumalis? { get { stockage.v.mk } set { ecrire { $0.mk = newValue } } }
    var bct: Bool? { get { stockage.v.bct } set { ecrire { $0.bct = newValue } } }
    var pa: [CGFloat]? { get { stockage.v.pa } set { ecrire { $0.pa = newValue } } }
    var ma: [MargeHumalis]? { get { stockage.v.ma } set { ecrire { $0.ma = newValue } } }
    var lk: String? { stockage.v.lk }
    var cs: Bool { stockage.v.cs == true }
    var vs: Bool { stockage.v.vs == true }
    var la: MesureHumalis? { get { stockage.v.la } set { ecrire { $0.la = newValue } } }
    var ha: MesureHumalis? { get { stockage.v.ha } set { ecrire { $0.ha = newValue } } }
    var lm: MesureHumalis? { get { stockage.v.lm } set { ecrire { $0.lm = newValue } } }
    var hm: MesureHumalis? { get { stockage.v.hm } set { ecrire { $0.hm = newValue } } }
    var lM: MesureHumalis? { get { stockage.v.lM } set { ecrire { $0.lM = newValue } } }
    var hM: MesureHumalis? { get { stockage.v.hM } set { ecrire { $0.hM = newValue } } }
    var ab: Bool? { get { stockage.v.ab } set { ecrire { $0.ab = newValue } } }
    var re: Bool? { get { stockage.v.re } set { ecrire { $0.re = newValue } } }
    /** « position » autre que « static » : ce qu'elle contient en « absolute » se mesure sur elle. */
    var positionnee: Bool { re == true || ab == true || fx == true || sk != nil }
    var to: MesureHumalis? { get { stockage.v.to } set { ecrire { $0.to = newValue } } }
    var ri: MesureHumalis? { get { stockage.v.ri } set { ecrire { $0.ri = newValue } } }
    var bo: MesureHumalis? { get { stockage.v.bo } set { ecrire { $0.bo = newValue } } }
    var le: MesureHumalis? { get { stockage.v.le } set { ecrire { $0.le = newValue } } }
    var z: Double? { get { stockage.v.z } set { ecrire { $0.z = newValue } } }
    var fg: CGFloat? { get { stockage.v.fg } set { ecrire { $0.fg = newValue } } }
    var fs: CGFloat? { get { stockage.v.fs } set { ecrire { $0.fs = newValue } } }
    var fb: MesureHumalis? { get { stockage.v.fb } set { ecrire { $0.fb = newValue } } }
    var tx: MesureHumalis? { get { stockage.v.tx } set { ecrire { $0.tx = newValue } } }
    var ty: MesureHumalis? { get { stockage.v.ty } set { ecrire { $0.ty = newValue } } }
    var ro2: Double? { get { stockage.v.ro2 } set { ecrire { $0.ro2 = newValue } } }
    var fo: [FondHumalis]? { get { stockage.v.fo } set { ecrire { $0.fo = newValue } } }
    var ar: [CGFloat]? { get { stockage.v.ar } set { ecrire { $0.ar = newValue } } }
    var bd: [BordHumalis?]? { get { stockage.v.bd } set { ecrire { $0.bd = newValue } } }
    var om: [OmbreHumalis]? { get { stockage.v.om } set { ecrire { $0.om = newValue } } }
    var po: [[MesureHumalis]]? { get { stockage.v.po } set { ecrire { $0.po = newValue } } }
    var op: Double? { get { stockage.v.op } set { ecrire { $0.op = newValue } } }
    var oh: Bool? { get { stockage.v.oh } set { ecrire { $0.oh = newValue } } }
    var sc: Bool? { get { stockage.v.sc } set { ecrire { $0.sc = newValue } } }
    var cach: Bool? { get { stockage.v.cach } set { ecrire { $0.cach = newValue } } }
    var ic: Int? { get { stockage.v.ic } set { ecrire { $0.ic = newValue } } }
    var fi: Int? { get { stockage.v.fi } set { ecrire { $0.fi = newValue } } }
    var fip: ImageFondHumalis? { get { stockage.v.fip } set { ecrire { $0.fip = newValue } } }
    var cv: Bool? { get { stockage.v.cv } set { ecrire { $0.cv = newValue } } }
    var ins: Bool? { get { stockage.v.ins } set { ecrire { $0.ins = newValue } } }
    var lc: Int? { get { stockage.v.lc } set { ecrire { $0.lc = newValue } } }
    var ra: [PisteHumalis]? { get { stockage.v.ra } set { ecrire { $0.ra = newValue } } }
    var dn: Bool? { get { stockage.v.dn } set { ecrire { $0.dn = newValue } } }
    var pz: CGFloat? { get { stockage.v.pz } set { ecrire { $0.pz = newValue } } }
    var rt: CGFloat? { get { stockage.v.rt } set { ecrire { $0.rt = newValue } } }
    var sx: Bool? { get { stockage.v.sx } set { ecrire { $0.sx = newValue } } }
    var sp: Bool? { stockage.v.sp }
    var sa: String? { stockage.v.sa }
    var ct: String? { stockage.v.ct }
    var oj: [CGFloat]? { stockage.v.oj }
    var cu: String? { stockage.v.cu }
    /** Les bords en tirets ou en points, comme un navigateur : deux épaisseurs de trait, une de vide ; des ronds, espacés d'autant. */
    func traitDeBord(_ e: CGFloat) -> StrokeStyle { stockage.v.bt == "t" ? StrokeStyle(lineWidth: e, dash: [2 * e, e]) : stockage.v.bt == "p" ? StrokeStyle(lineWidth: e, lineCap: .round, dash: [0.01, 2 * e]) : StrokeStyle(lineWidth: e) }
    var cr: [Double]? { stockage.v.cr }
    var se: Bool { stockage.v.se == true }
    var nx: String? { stockage.v.nx }
    var xa: String? { stockage.v.xa }
    var xc: [CGFloat?]? { stockage.v.xc }
    var fx: Bool? { get { stockage.v.fx } set { ecrire { $0.fx = newValue } } }
    var sk: MesureHumalis? { get { stockage.v.sk } set { ecrire { $0.sk = newValue } } }
    var or: Int? { get { stockage.v.or } set { ecrire { $0.or = newValue } } }
    var td: String? { get { stockage.v.td } set { ecrire { $0.td = newValue } } }
    var pe: Bool? { get { stockage.v.pe } set { ecrire { $0.pe = newValue } } }
    var ph: [Double]? { get { stockage.v.ph } set { ecrire { $0.ph = newValue } } }
    var aa: [Double]? { get { stockage.v.aa } set { ecrire { $0.aa = newValue } } }
    var st: [Double]? { get { stockage.v.st } set { ecrire { $0.st = newValue } } }
    var ka: AnimationDuCssHumalis? { stockage.v.ka }
    var bl: CGFloat? { get { stockage.v.bl } set { ecrire { $0.bl = newValue } } }
    var bf: [FiltreHumalis]? { get { stockage.v.bf } set { ecrire { $0.bf = newValue } } }
    var ft: [FiltreHumalis]? { get { stockage.v.ft } set { ecrire { $0.ft = newValue } } }
    var mb: String? { get { stockage.v.mb } set { ecrire { $0.mb = newValue } } }
    /** « appearance: auto » : l'interrupteur du système à la place du bouton dessiné. */
    var sys: Bool? { get { stockage.v.sys } set { ecrire { $0.sys = newValue } } }
    /** « Liquid Glass » : 1 répond au doigt, 2 reste calme. */
    var lg: Int? { get { stockage.v.lg } set { ecrire { $0.lg = newValue } } }
    /** Ce système a le verre d'Apple : il remplace le fond, le trait et l'ombre écrits pour les autres. */
    var enVerre: Bool { if lg != nil, #available(iOS 26.0, macOS 26.0, *) { return true } else { return false } }
    var dz: TrajetHumalis? { get { stockage.v.dz } set { ecrire { $0.dz = newValue } } }
    var ec: [CGFloat]? { get { stockage.v.ec } set { ecrire { $0.ec = newValue } } }
    var oo: [CGFloat]? { get { stockage.v.oo } set { ecrire { $0.oo = newValue } } }
${css?.deforme ? '    var mt: [CGFloat]? { get { stockage.v.mt } set { ecrire { $0.mt = newValue } } }\n' : ''}    /** Le point fixe d'une taille, d'une rotation ou d'une inclinaison. */
    var pointFixe: UnitPoint { UnitPoint(x: (oo?[0] ?? 50) / 100, y: (oo?[1] ?? 50) / 100) }
    ${css?.passages.size ? 'var pas: [String: [Double]]? { stockage.v.pas }\n    ' : ''}${css?.contours ? 'var anneau: [Double]? { stockage.v.anneau }\n    ' : ''}${css?.ornementsControles ? 'var ornementsDuControle: [StyleHumalis]? { stockage.v.ornementsDuControle }\n    ' : ''}${css?.selection ? 'var choisiFond: [Double]? { stockage.v.choisiFond }\n    var choisiTexte: [Double]? { stockage.v.choisiTexte }\n    ' : ''}${css?.redimensionnable ? 'var vertical: Bool? { stockage.v.vertical }\n    ' : ''}var tn: TransitionHumalis? { get { stockage.v.tn } set { ecrire { $0.tn = newValue } } }
    var ve: Bool? { get { stockage.v.ve } set { ecrire { $0.ve = newValue } } }
    var sw: Double? { get { stockage.v.sw } set { ecrire { $0.sw = newValue } } }
    var fl: [Double]? { get { stockage.v.fl } set { ecrire { $0.fl = newValue } } }
    var t: CGFloat? { get { stockage.v.t } set { ecrire { $0.t = newValue } } }
    var g: Double? { get { stockage.v.g } set { ecrire { $0.g = newValue } } }
    var f: String? { get { stockage.v.f } set { ecrire { $0.f = newValue } } }
    var c: [Double]? { get { stockage.v.c } set { ecrire { $0.c = newValue } } }
    var li: CGFloat? { get { stockage.v.li } set { ecrire { $0.li = newValue } } }
    var lp: CGFloat? { get { stockage.v.lp } set { ecrire { $0.lp = newValue } } }
    var tr: CGFloat? { get { stockage.v.tr } set { ecrire { $0.tr = newValue } } }
    var ta: String? { get { stockage.v.ta } set { ecrire { $0.ta = newValue } } }
    var cas: String? { get { stockage.v.cas } set { ecrire { $0.cas = newValue } } }
    var nw: Bool? { get { stockage.v.nw } set { ecrire { $0.nw = newValue } } }
    var el: Bool? { get { stockage.v.el } set { ecrire { $0.el = newValue } } }
    var it: Bool? { get { stockage.v.it } set { ecrire { $0.it = newValue } } }
    var nb: Bool? { get { stockage.v.nb } set { ecrire { $0.nb = newValue } } }
    /** « overflow-wrap » : « a », un mot trop long se coupe n'importe où ; « m », sans changer la plus petite largeur ; rien, il reste entier. */
    var cm: String? { get { stockage.v.cm } set { ecrire { $0.cm = newValue } } }

    static func lire(_ json: String) -> StyleHumalis {
        (try? JSONDecoder().decode(StyleHumalis.self, from: Data(json.utf8))) ?? StyleHumalis()
    }
    static let racine: StyleHumalis = { var s = StyleHumalis(); s.d = "block"; return s }()
    /** Un élément qui prend toute la largeur, et la hauteur de son contenu. */
    static let ligne = StyleHumalis.lire(#"{"d":"block","la":{"c":100}}"#)
    /** Ce qui ne prend aucune place (AncreHumalis). */
    static let absent: StyleHumalis = { var s = StyleHumalis(); s.d = "none"; return s }()
    /** Ce qui remplit sa boîte : une icône, une image. */
    static let plein = StyleHumalis.lire(#"{"d":"block","la":{"c":100},"ha":{"c":100}}"#)

    var enLigne: Bool { ix == true }
    var estAbsolu: Bool { ab == true }
    var bordsEp: [CGFloat] { (0..<4).map { i in (bd?[i]?.e) ?? 0 } }
}

/** Choisit le style d'une ligne de boucle selon sa place. */
func rangHumalis(_ i: Int, _ n: Int, _ pp: StyleHumalis, _ pd: StyleHumalis, _ dp: StyleHumalis, _ dd: StyleHumalis) -> StyleHumalis {
    let premier = i == 0, dernier = i == n - 1
    return premier ? (dernier ? pp : pd) : (dernier ? dp : dd)
}

/** « content: counter(rang) » : le rang de la ligne, compté depuis ce qui précède la liste. */
func numeroHumalis(_ s: StyleHumalis, _ i: Int, _ n: Int) -> StyleHumalis { s.numerote(i + 1) }

/** Le même, quand une ligne sur deux a son style : la seule, la première, puis la dernière et les autres, impaires d'abord. */
func rangAlterneHumalis(_ i: Int, _ n: Int, _ seule: StyleHumalis, _ premiere: StyleHumalis, _ derniere: StyleHumalis, _ milieu: StyleHumalis, _ dernierePaire: StyleHumalis, _ paire: StyleHumalis) -> StyleHumalis {
    i % 2 == 1 ? (i == n - 1 ? dernierePaire : paire) : rangHumalis(i, n, seule, premiere, derniere, milieu)
}

/**
 * La variante en cours : la plage de largeur de l'écran (iPhone, iPad, rotation), puis clair ou sombre.
 * Posée par la page dessinée, lue par chaque style qui change d'une variante à l'autre.
 */
@MainActor @Observable final class VarianteDessinHumalis {
    static let commune = VarianteDessinHumalis()
    /**
     * Écrit pendant le calcul de la page (la première image a la bonne variante) : jamais observé, car une écriture observée
     * pendant une mise à jour (le passage en sombre avec une page poussée) arrête l'application. Les vues se réveillent par
     * « tour », incrémenté après la mise à jour.
     */
    @ObservationIgnored private(set) var index = 0
    /** Change après chaque nouvelle variante : réveille les vues déjà écrites pendant le changement. */
    private(set) var tour = 0
    @ObservationIgnored private var posee = 0
    /** Ce qui est écrit avant la page (son fond) a encore l'ancienne variante. */
    @ObservationIgnored private var aDire = false
    /** Posée pendant l'écriture de la page : la première image a déjà la bonne variante. */
    func regler(_ taille: CGSize, _ sombre: Bool, contraste: Bool = false, couleursForcees: Bool = false, mouvementReduit: Bool = false) {
        let i = Self.indexPour(taille, sombre, contraste: contraste, couleursForcees: couleursForcees, mouvementReduit: mouvementReduit)
        if i != posee { posee = i; index = i; aDire = true }
    }
    /** Après la mise à jour : un changement fait pendant l'écriture peut ne réveiller personne. */
    func confirmer() { if aDire { aDire = false; tour &+= 1 } }
    /** La place du papier, le temps d'une impression : elle choisit alors les styles à la place de la fenêtre, en clair. */
    nonisolated(unsafe) static var papier: CGSize?
    nonisolated static func indexPour(_ taille: CGSize, _ sombre: Bool, contraste: Bool = false, couleursForcees: Bool = false, mouvementReduit: Bool = false) -> Int {
        guard PlagesDessinees.imprimable, let papier else { return aLEcran(taille, sombre, contraste, couleursForcees, mouvementReduit) }
        // Les règles de « @media print » viennent après toutes celles de l'écran.
        let toutes = max(1, PlagesDessinees.hauteurs.count) * PlagesDessinees.debuts.count * [PlagesDessinees.orientation, PlagesDessinees.sombre, PlagesDessinees.contraste, PlagesDessinees.couleursForcees, PlagesDessinees.mouvementReduit].reduce(1) { $1 ? $0 * 2 : $0 }
        return (PlagesDessinees.impression ? toutes : 0) + aLEcran(papier, false, false, false, false)
    }
    nonisolated private static func aLEcran(_ taille: CGSize, _ sombre: Bool, _ contraste: Bool, _ couleursForcees: Bool, _ mouvementReduit: Bool) -> Int {
        let debut = PlagesDessinees.debuts.lastIndex { $0 <= taille.width } ?? 0
        // « (orientation: portrait) » : au moins aussi haut que large.
        let plage = PlagesDessinees.orientation ? debut * 2 + (taille.height >= taille.width ? 1 : 0) : debut
        let suite = PlagesDessinees.sombre ? plage * 2 + (sombre ? 1 : 0) : plage
        // « (max-height: 500px) » : les mêmes plages, une fois par hauteur, la plus haute d'abord.
        let rang = PlagesDessinees.hauteurs.firstIndex { $0 <= taille.height } ?? 0
        let nBase = PlagesDessinees.debuts.count * (PlagesDessinees.orientation ? 2 : 1) * (PlagesDessinees.sombre ? 2 : 1)
        var idx = rang * nBase + suite
        var cap = PlagesDessinees.hauteurs.count * nBase
        if PlagesDessinees.contraste { if contraste { idx += cap }; cap *= 2 }
        if PlagesDessinees.couleursForcees { if couleursForcees { idx += cap }; cap *= 2 }
        if PlagesDessinees.mouvementReduit { if mouvementReduit { idx += cap } }
        return idx
    }
}

extension GeometryProxy {
    /** La fenêtre entière, zones sûres et clavier compris : c'est elle que lisent « @media (max-width) » et « (orientation) ». */
    func fenetreHumalis(_ agrandi: CGFloat = 1) -> CGSize {
        CGSize(width: size.width / agrandi, height: (size.height + safeAreaInsets.top + safeAreaInsets.bottom) / agrandi)
    }
}

/** Un choix nommé dans StylesDessines : à partir de quelle plage de largeur chaque style vaut, en clair puis en sombre. */
@MainActor func choixHumalis(_ debuts: [Int], _ styles: [StyleHumalis], _ debutsSombres: [Int]? = nil, _ sombres: [StyleHumalis]? = nil) -> StyleHumalis {
    let v = VarianteDessinHumalis.commune
    _ = v.tour
    guard let debutsSombres, let sombres else { return styles[debuts.lastIndex { $0 <= v.index } ?? 0] }
    let plage = v.index / 2
    return v.index % 2 == 0 ? styles[debuts.lastIndex { $0 <= plage } ?? 0] : sombres[debutsSombres.lastIndex { $0 <= plage } ?? 0]
}

@MainActor func varianteHumalis(_ s: StyleHumalis...) -> StyleHumalis {
    let v = VarianteDessinHumalis.commune
    _ = v.tour
    return s[min(s.count - 1, v.index)]
}

#if os(iOS)
/** Sans barre de navigation, SwiftUI coupe le balayage depuis le bord gauche : il ramène quand même à la page d'avant. */
@MainActor private final class RetourParBalayageHumalis: NSObject, UIGestureRecognizerDelegate {
    static let commun = RetourParBalayageHumalis()
    weak var pile: UINavigationController?
    /** Seulement s'il y a une page d'avant : à la racine, le geste figerait l'écran. */
    func gestureRecognizerShouldBegin(_ g: UIGestureRecognizer) -> Bool { (pile?.viewControllers.count ?? 0) > 1 }
}

/**
 * À la racine d'un onglet, le balayage depuis le bord gauche ramène à l'onglet d'avant : la page suit le doigt, et la
 * précédente vient de dessous, comme dans une pile. Le système n'a pas ce geste ; l'historique vient du routeur.
 */
@MainActor final class RetourEntreOngletsHumalis: NSObject, UIGestureRecognizerDelegate {
    static let commun = RetourEntreOngletsHumalis()
    /** L'onglet où le geste ramène, et ce qui l'ouvre : le routeur les donne quand l'application a des onglets. */
    var precedent: (() -> Int?)?
    var ouvrir: ((Int) -> Void)?
    /** La dernière image de chaque onglet, prise quand on le quitte : elle glisse sous la page pendant le geste. */
    private var images: [Int: UIView] = [:]
    private weak var pile: UINavigationController?
    private var gestes = NSHashTable<UIScreenEdgePanGestureRecognizer>.weakObjects()
    private weak var dessous: UIView?
    private weak var ombre: UIView?
    private var rang: Int?

    func poser(_ pile: UINavigationController) {
        guard precedent != nil, pile.tabBarController != nil else { return }
        self.pile = pile
        if gestes.allObjects.contains(where: { $0.view === pile.view }) { return }
        let geste = UIScreenEdgePanGestureRecognizer(target: self, action: #selector(suivre))
        geste.edges = .left
        geste.delegate = self
        pile.view.addGestureRecognizer(geste)
        gestes.add(geste)
    }
    /** Avant de quitter un onglet : son image, pour le retour. */
    func garder(_ onglet: Int) {
        guard let vue = pile?.view, vue.window != nil, let image = vue.snapshotView(afterScreenUpdates: false) else { return }
        images[onglet] = image
    }

    func gestureRecognizerShouldBegin(_ g: UIGestureRecognizer) -> Bool {
        guard rang == nil, let pile, g.view === pile.view, pile.viewControllers.count == 1, pile.presentedViewController == nil else { return false }
        return precedent?() != nil
    }
    /** Une rangée qui défile de côté, sous le doigt, attend que ce geste ait renoncé. */
    func gestureRecognizer(_ g: UIGestureRecognizer, shouldBeRequiredToFailBy autre: UIGestureRecognizer) -> Bool { autre is UIPanGestureRecognizer }

    @objc private func suivre(_ g: UIScreenEdgePanGestureRecognizer) {
        guard let pile, let vue = pile.view, let hote = vue.superview else { return }
        let largeur = max(1, vue.bounds.width), x = max(0, g.translation(in: hote).x)
        switch g.state {
        case .began:
            guard let vers = precedent?() else { return }
            rang = vers
            let fond = UIView(frame: vue.frame)
            fond.backgroundColor = .systemBackground
            fond.clipsToBounds = true
            if let image = images[vers] { image.frame = fond.bounds; fond.addSubview(image) }
            let voile = UIView(frame: fond.bounds)
            voile.backgroundColor = UIColor.black.withAlphaComponent(0.12)
            fond.addSubview(voile)
            hote.insertSubview(fond, belowSubview: vue)
            (dessous, ombre) = (fond, voile)
            vue.layer.shadowColor = UIColor.black.cgColor
            vue.layer.shadowOpacity = 0.18
            vue.layer.shadowRadius = 12
            placer(x, largeur)
        case .changed: placer(x, largeur)
        case .ended, .cancelled, .failed:
            guard let vers = rang else { return }
            let vitesse = g.velocity(in: hote).x
            let part = g.state == .ended && (x + vitesse * 0.2 > largeur / 2)
            let reste = part ? largeur - x : x
            let duree = UIAccessibility.isReduceMotionEnabled ? 0 : min(0.35, max(0.15, Double(reste / max(600, abs(vitesse)))))
            UIView.animate(withDuration: duree, delay: 0, options: [.curveEaseOut]) { self.placer(part ? largeur : 0, largeur) } completion: { _ in
                if part { self.ouvrir?(vers) }
                // La page de l'onglet d'avant se montre, puis son image s'en va : aucun éclair entre les deux.
                DispatchQueue.main.async {
                    vue.transform = .identity
                    vue.layer.shadowOpacity = 0
                    self.dessous?.removeFromSuperview()
                    self.rang = nil
                }
            }
        default: break
        }
    }
    private func placer(_ x: CGFloat, _ largeur: CGFloat) {
        pile?.view.transform = CGAffineTransform(translationX: x, y: 0)
        dessous?.subviews.first?.transform = CGAffineTransform(translationX: (x - largeur) * 0.3, y: 0)
        ombre?.alpha = 1 - x / largeur
    }
}

/** Posé derrière la page dessinée : rend le balayage à la pile de navigation qui la montre. */
private struct BalayageRetourHumalis: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> UIViewController { Controleur() }
    func updateUIViewController(_ controleur: UIViewController, context: Context) {}
    final class Controleur: UIViewController {
        override func viewDidAppear(_ animated: Bool) {
            super.viewDidAppear(animated)
            guard let pile = navigationController else { return }
            RetourParBalayageHumalis.commun.pile = pile
            pile.interactivePopGestureRecognizer?.delegate = RetourParBalayageHumalis.commun
            RetourEntreOngletsHumalis.commun.poser(pile)
        }
    }
}
#endif

/**
 * Les colonnes « auto » d'une grille trop étroite, comme en CSS : chacune part de son contenu minimal, puis la place
 * restante se partage à parts égales, sans dépasser son contenu écrit sur une seule ligne.
 */
func pistesAutoHumalis(minis: [CGFloat], maxis: [CGFloat], place: CGFloat) -> [CGFloat] {
    var tailles = zip(minis, maxis).map { min($0, $1) }
    var reste = place - tailles.reduce(0, +)
    var ouvertes = tailles.indices.filter { tailles[$0] < max(minis[$0], maxis[$0]) }
    while reste > 0.5, !ouvertes.isEmpty {
        let part = reste / CGFloat(ouvertes.count)
        for k in ouvertes {
            let ajout = min(part, max(minis[k], maxis[k]) - tailles[k])
            tailles[k] += ajout
            reste -= ajout
        }
        ouvertes = ouvertes.filter { tailles[$0] < max(minis[$0], maxis[$0]) - 0.5 }
    }
    return tailles
}

/**
 * Les colonnes « minmax(320px, 600px) » et « minmax(360px, 1fr) », comme en CSS : une piste bornée part de son minimum et grandit
 * jusqu'à son maximum, puis les parts (« fr ») se partagent le reste, chacune au moins à son plancher.
 */
func pistesBorneesHumalis(bases: [CGFloat], maxis: [CGFloat?], parts: [CGFloat], planchers: [CGFloat], place: CGFloat) -> [CGFloat] {
    var tailles = bases
    var reste = place - bases.reduce(0, +) - planchers.reduce(0, +)
    var ouvertes = bases.indices.filter { k in maxis[k].map { tailles[k] < $0 } ?? false }
    while reste > 0.01, !ouvertes.isEmpty {
        let part = reste / CGFloat(ouvertes.count)
        for k in ouvertes {
            let ajout = min(part, (maxis[k] ?? 0) - tailles[k])
            tailles[k] += ajout
            reste -= ajout
        }
        ouvertes = ouvertes.filter { tailles[$0] < (maxis[$0] ?? 0) - 0.001 }
    }
    var libre = place - tailles.reduce(0, +)
    var souples = bases.indices.filter { parts[$0] > 0 }
    while !souples.isEmpty {
        let unite = max(0, libre) / max(1, souples.reduce(0) { $0 + parts[$1] })
        let arretees = souples.filter { unite * parts[$0] < planchers[$0] }
        if arretees.isEmpty { for k in souples { tailles[k] = unite * parts[k] }; break }
        for k in arretees { tailles[k] = planchers[k]; libre -= planchers[k] }
        souples.removeAll { arretees.contains($0) }
    }
    return tailles
}

/** Confirme la variante au lancement, et quand la largeur ou le mode sombre change. */
private struct SuiviVarianteHumalis: ViewModifier {
    let index: Int
    func body(content: Content) -> some View {
        content.onChange(of: index, initial: true) { VarianteDessinHumalis.commune.confirmer() }
    }
}

/**
 * Ce qui répond au toucher d'un bouton : sa boîte (44 points au moins sur iPhone : la zone grandit, pas le dessin), et ses « ::before »
 * et « ::after » posés en absolu, qui peuvent en dépasser.
 */
struct CibleTactileHumalis: ViewModifier {
    #if os(iOS)
    @State private var ornements: [CGRect] = []
    @State private var taille = CGSize(width: 44, height: 44)
    func body(content: Content) -> some View {
        content
            .onGeometryChange(for: CGSize.self) { $0.size } action: { taille = $0 }
            .modifier(LectureOrnementsHumalis(zones: $ornements))
            .contentShape(ZoneTactileHumalis(dx: min(0, (taille.width - 44) / 2), dy: min(0, (taille.height - 44) / 2), ornements: ornements))
    }
    #else
    func body(content: Content) -> some View { content.contentShape(Rectangle()) }
    #endif
}

private struct ZoneTactileHumalis: Shape {
    let dx: CGFloat
    let dy: CGFloat
    let ornements: [CGRect]
    func path(in r: CGRect) -> Path {
        var p = Path(r.insetBy(dx: dx, dy: dy))
        for o in ornements { p.addRect(o.offsetBy(dx: r.minX, dy: r.minY)) }
        return p
    }
}

private struct CleOrnementsTouches: PreferenceKey {
    static let defaultValue: [Anchor<CGRect>] = []
    static func reduce(value: inout [Anchor<CGRect>], nextValue: () -> [Anchor<CGRect>]) { value += nextValue() }
}
/** Un « ::before » ou un « ::after » d'un bouton : posé en absolu, il dit sa place au bouton. */
struct OrnementToucheHumalis: ViewModifier {
    let s: StyleHumalis
    @Environment(\.boitePositionneeHumalis) private var carte
    @Environment(\.echelleHumalis) private var z
    @Environment(\.vueHumalis) private var vue
    @State private var autour: CGRect?
    /** « .carte button::after { position:absolute; inset:0 } » : rien à voir, mais toute la carte se touche, pas seulement le mot. */
    private var zone: CGRect? {
        guard s.fx != true, (s.fo ?? []).isEmpty, !s.bordsEp.contains(where: { $0 > 0 }), let r = autour else { return nil }
        let x = ContexteDessin(z: z, vue: vue, zoneHaut: 0, zoneBas: 0)
        guard let haut = s.to?.en(r.height, x), let bas = s.bo?.en(r.height, x), let gauche = s.le?.en(r.width, x), let droite = s.ri?.en(r.width, x) else { return nil }
        return CGRect(x: r.minX + gauche, y: r.minY + haut, width: max(0, r.width - gauche - droite), height: max(0, r.height - haut - bas))
    }
    func body(content: Content) -> some View {
        content
            .onGeometryChange(for: CGRect?.self) { [carte] g in carte.flatMap { g.bounds(of: .named($0)) } } action: { autour = $0 }
            .anchorPreference(key: CleOrnementsTouches.self, value: zone.map { .rect($0) } ?? .bounds) { [touche = s.ab == true && s.d != "none" && s.cach != true && s.pe != true] in touche ? [$0] : [] }
    }
}
/** La boîte positionnée la plus proche : ce qu'elle contient en « absolute », même loin, se mesure sur elle. */
private struct CleCarte: EnvironmentKey { static let defaultValue: Namespace.ID? = nil }
extension EnvironmentValues {
    var boitePositionneeHumalis: Namespace.ID? { get { self[CleCarte.self] } set { self[CleCarte.self] = newValue } }
}
private struct BoitePositionneeHumalis: ViewModifier {
    let positionnee: Bool
    @Namespace private var nom
    func body(content: Content) -> some View {
        content.transformEnvironment(\.boitePositionneeHumalis) { [nom, positionnee] in if positionnee { $0 = nom } }.coordinateSpace(.named(nom))
    }
}
private struct LectureOrnementsHumalis: ViewModifier {
    @Binding var zones: [CGRect]
    func body(content: Content) -> some View {
        content.backgroundPreferenceValue(CleOrnementsTouches.self) { ornements in
            if !ornements.isEmpty || !zones.isEmpty {
                GeometryReader { g in
                    let lues = ornements.map { g[$0] }
                    Color.clear.onChange(of: lues, initial: true) { zones = lues }
                }
                .accessibilityHidden(true)
            }
        }
        .transformPreference(CleOrnementsTouches.self) { $0 = [] }
    }
}

@MainActor func estOuverteHumalis(_ route: Route) -> Bool { (Routeur.commun.chemin.last ?? .accueilHumalis) == route }

private struct CleEchelle: EnvironmentKey { static let defaultValue: CGFloat = 1 }
private struct CleVue: EnvironmentKey { static let defaultValue = CGSize(width: 1440, height: 900) }
private struct CleZoneHaut: EnvironmentKey { static let defaultValue: CGFloat = 0 }
private struct CleZoneBas: EnvironmentKey { static let defaultValue: CGFloat = 0 }
private struct CleJusquEnBas: EnvironmentKey { static let defaultValue = false }
private struct CleEchelleFenetre: EnvironmentKey { static let defaultValue: CGFloat? = nil }
private struct CleHauteurDeZone: EnvironmentKey { static let defaultValue: CGFloat? = nil }
private struct CleFondEtendu: EnvironmentKey { static let defaultValue = false }
private struct CleRangeeAccrochee: EnvironmentKey { static let defaultValue: RangeeAccrocheeHumalis? = nil }
private struct CleLargeurBarre: EnvironmentKey { static let defaultValue: CGFloat = 0 }
extension EnvironmentValues {
    /** La hauteur visible de la zone qui défile autour : la base d'un « min-height: 100% » de son contenu. */
    var hauteurDeZoneHumalis: CGFloat? { get { self[CleHauteurDeZone.self] } set { self[CleHauteurDeZone.self] = newValue } }
    var echelleHumalis: CGFloat { get { self[CleEchelle.self] } set { self[CleEchelle.self] = newValue } }
    var vueHumalis: CGSize { get { self[CleVue.self] } set { self[CleVue.self] = newValue } }
    var zoneHautHumalis: CGFloat { get { self[CleZoneHaut.self] } set { self[CleZoneHaut.self] = newValue } }
    /** « env(safe-area-inset-bottom) » : la barre d'accueil, quand la page descend dessous ; 0 quand le clavier la couvre. */
    var zoneBasHumalis: CGFloat { get { self[CleZoneBas.self] } set { self[CleZoneBas.self] = newValue } }
    /** La page lit cette marge : elle descend jusqu'au bord de l'écran, et ses fenêtres aussi. */
    var jusquEnBasHumalis: Bool { get { self[CleJusquEnBas.self] } set { self[CleJusquEnBas.self] = newValue } }
    /** Posée par la coquille : toutes les pages suivent la taille de la fenêtre entière. */
    var echelleFenetreHumalis: CGFloat? { get { self[CleEchelleFenetre.self] } set { self[CleEchelleFenetre.self] = newValue } }
    /** La boîte qui le reçoit dessine son fond jusque sous la zone sûre ; ses enfants, non. */
    var fondEtenduHumalis: Bool { get { self[CleFondEtendu.self] } set { self[CleFondEtendu.self] = newValue } }
    /** La rangée qui défile autour, si elle s'ouvre sur un élément accroché. */
    fileprivate var rangeeAccrocheeHumalis: RangeeAccrocheeHumalis? { get { self[CleRangeeAccrochee.self] } set { self[CleRangeeAccrochee.self] = newValue } }
    /** La largeur de la barre dessinée à côté de la page, en points. */
    var largeurBarreHumalis: CGFloat { get { self[CleLargeurBarre.self] } set { self[CleLargeurBarre.self] = newValue } }
}

${SENS_DU_DEFILEMENT_SWIFT}
/** Le sens du défilement de la page affichée. Il ne change qu'avec le sens : les vues qui le lisent ne se refont pas à chaque image. */
@MainActor @Observable final class DefilementHumalis {
    static let commun = DefilementHumalis()
    private(set) var sens = 0
    static var descend: Bool { commun.sens == 1 }
    static var remonte: Bool { commun.sens == 2 }
    func poser(_ n: Int, anime: Bool) {
        guard n != sens else { return }
        #if os(macOS)
        let sansMouvement = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        #else
        let sansMouvement = UIAccessibility.isReduceMotionEnabled
        #endif
        var t = Transaction()
        t[CleAuDefilement.self] = anime && !sansMouvement
        withTransaction(t) { sens = n }
    }
}
private struct CleAuDefilement: TransactionKey { static let defaultValue = false }
/** Le trajet que l'élément avait déjà, rendu à son contenu : seule la place du bloc fixe en prend un autre. */
private struct CleTrajetDuContenu: TransactionKey { static let defaultValue: Animation? = nil }
/** Dans un bloc « position: fixed », la plus longue « transition » : le bloc change de place en même temps que ce qu'il contient change de taille. */
@MainActor final class TrajetDuBlocFixe { var tn: TransitionHumalis? }
private struct CleTrajetDuBlocFixe: EnvironmentKey { static let defaultValue: TrajetDuBlocFixe? = nil }
extension EnvironmentValues {
    var trajetDuBlocFixe: TrajetDuBlocFixe? { get { self[CleTrajetDuBlocFixe.self] } set { self[CleTrajetDuBlocFixe.self] = newValue } }
}

/** Un changement dû au sens du défilement suit la « transition » de l'élément ; sans elle, il est immédiat, comme dans un navigateur. */
struct TransitionAuDefilementHumalis: ViewModifier {
    let tn: TransitionHumalis?
    @Environment(\.trajetDuBlocFixe) private var bloc
    init(_ s: StyleHumalis) { tn = s.tn }
    func body(content: Content) -> some View {
        let _ = { if let tn, let bloc, tn.d >= bloc.tn?.d ?? 0 { bloc.tn = tn } }()
        content.transaction { t in if t[CleAuDefilement.self] { t.animation = tn?.animation } }
    }
}

/** Suit le défilement d'une page : elle seule sait où elle en est, et le dit quand elle est affichée. */
private struct SuiviDuDefilementHumalis: ViewModifier {
    @State private var suivi = Suivi()
    @MainActor private final class Suivi { var sens = SensDuDefilementHumalis() }
    private struct Place: Equatable { let y: CGFloat, fin: CGFloat }
    func body(content: Content) -> some View {
        if PlagesDessinees.defilement {
            content
                .onGeometryChange(for: Place.self) { g in
                    let f = g.frame(in: .scrollView)
                    return Place(y: -f.minY, fin: f.height - (g.bounds(of: .scrollView)?.height ?? f.height))
                } action: { p in
                    suivi.sens.lire(p.y, fin: p.fin)
                    DefilementHumalis.commun.poser(suivi.sens.sens, anime: true)
                }
                .onAppear { DefilementHumalis.commun.poser(suivi.sens.sens, anime: false) }
        } else { content }
    }
}

struct CleItemHumalis: LayoutValueKey { static let defaultValue: StyleHumalis? = nil }

extension View {
    /** Ce que la boîte parente doit savoir de cet élément. */
    func itemHumalis(_ s: StyleHumalis) -> some View {
        // « display: none » : l'élément ne reçoit ni le toucher ni VoiceOver (sa zone tactile de 44 points resterait sinon).
        ${css?.focusDistinct ? 'modifier(SuiviDuFocus()).' : ''}layoutValue(key: CleItemHumalis.self, value: s).zIndex(s.z ?? (s.fx == true || s.sk != nil ? 0.5 : 0))
            .allowsHitTesting(s.d != "none").accessibilityHidden(s.d == "none")
    }
}

/**
 * La largeur proposée à une vue pour lui demander la plus petite qu'elle accepte, son plus long mot. SwiftUI n'a pas d'autre moyen de poser
 * la question, et zéro est une vraie largeur (« width: 0 »).
 */
private let auPlusEtroitHumalis: CGFloat = 1 / 1024
/** De même, pour une zone qui défile de côté : sa largeur naturelle, ou la plus petite si elle contient un tableau, qui se resserre avant de défiler. */
private let quiDefileHumalis: CGFloat = 1 / 2048

private func fini(_ v: CGFloat?) -> CGFloat? { if let v, v.isFinite { return v }; return nil }

/** Les colonnes d'un tableau, communes à ses rangées ; « ecart » : la place entre deux colonnes, négative si leurs traits se joignent. */
struct ColonnesHumalis {
    let largeurs: [CGFloat], ecart: CGFloat
    /** Ce que le tableau propose à ses rangées. SwiftUI garde les mesures d'une vue par largeur proposée : un cent-millionième de point distingue deux jeux de colonnes de même total. */
    let proposee: CGFloat
    init(_ largeurs: [CGFloat], _ ecart: CGFloat) {
        self.largeurs = largeurs
        self.ecart = ecart
        var h = Hasher()
        largeurs.forEach { h.combine($0) }
        proposee = largeurs.reduce(0, +) + CGFloat(max(0, largeurs.count - 1)) * ecart + CGFloat(UInt32(truncatingIfNeeded: h.finalize()) % 1_000_003) * 1e-8
    }
}
/** Ce qu'une rangée de tableau dit à son tableau (ses cellules), et ce qu'il lui répond (ses colonnes). Seule la mise en page le lit. */
final class RangeeTableauHumalis: @unchecked Sendable {
    struct Cellule { let style: StyleHumalis?; let mini: CGFloat; let maxi: CGFloat }
    var cellules: [Cellule] = []
    private var connues: [ColonnesHumalis] = []
    func poser(_ c: ColonnesHumalis) {
        if connues.last?.proposee == c.proposee { return }
        connues.removeAll { $0.proposee == c.proposee }
        connues.append(c)
        if connues.count > 8 { connues.removeFirst() }
    }
    func colonnes(_ proposee: CGFloat?) -> ColonnesHumalis? { proposee.flatMap { p in connues.last { $0.proposee == p } ?? connues.last } }
}
struct CleRangeeTableau: LayoutValueKey { static let defaultValue: RangeeTableauHumalis? = nil }
/** La boîte d'une rangée de tableau. */
private struct RangeeDessineeHumalis<Contenu: View>: View {
    let s: StyleHumalis, x: ContexteDessin
    @ViewBuilder let contenu: () -> Contenu
    @State private var rangee = RangeeTableauHumalis()
    var body: some View { LayoutBoiteHumalis(s: s, x: x, rangee: rangee) { contenu() }.layoutValue(key: CleRangeeTableau.self, value: rangee) }
}

struct LayoutBoiteHumalis: Layout {
    let s: StyleHumalis
    let x: ContexteDessin
    /** Une rangée de tableau seulement. */
    var rangee: RangeeTableauHumalis?
    /** Le temps de placer un contenu écrit de droite à gauche : ses marges de gauche et de droite s'échangent, puis tout se retourne. */
    private var miroir = false
    init(s: StyleHumalis, x: ContexteDessin, rangee: RangeeTableauHumalis? = nil) { self.s = s; self.x = x; self.rangee = rangee }

    struct Resultat { var taille: CGSize; var places: [(Int, CGRect)]; var colonnes: ColonnesHumalis? }
    final class Memoire { var r: [String: Resultat] = [:] }
    func makeCache(subviews: Subviews) -> Memoire { Memoire() }
    func updateCache(_ cache: inout Memoire, subviews: Subviews) { cache = Memoire() }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout Memoire) -> CGSize {
        resultat(proposal, subviews, cache).taille
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout Memoire) {
        // Agrandie ou rétrécie, une boîte de 83,3 points arrive arrondie à 83 : il manquait 0,3 point au texte, qui coupait son dernier mot.
        // La taille calculée vaut mieux que l'arrondi. À l'échelle 1, rien ne change.
        var taille = bounds.size
        if x.z != 1 {
            let calculee = resultat(proposal, subviews, cache).taille
            if abs(calculee.width - taille.width) < 0.6 { taille.width = calculee.width }
            if abs(calculee.height - taille.height) < 0.6 { taille.height = calculee.height }
        }
        // Une rangée de tableau reconnaît ses colonnes à la largeur exacte que son tableau lui propose.
        let r = resultat(rangee != nil ? proposal : ProposedViewSize(taille), subviews, cache)
        var places = Set<Int>()
        for (i, rect) in r.places {
            places.insert(i)
            if let c = r.colonnes { subviews[i][CleRangeeTableau.self]?.poser(c) }
            subviews[i].place(at: CGPoint(x: bounds.minX + rect.minX, y: bounds.minY + rect.minY), anchor: .topLeading, proposal: ProposedViewSize(rect.size))
        }
        // Un élément sans place (« display: none ») : sans taille, dans le coin. SwiftUI le poserait sinon au milieu de la boîte,
        // par-dessus ses voisins.
        for i in subviews.indices where !places.contains(i) { subviews[i].place(at: bounds.origin, anchor: .topLeading, proposal: .zero) }
    }
    func explicitAlignment(of guide: VerticalAlignment, in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout Memoire) -> CGFloat? {
        guard guide == .firstTextBaseline else { return nil }
        let r = resultat(ProposedViewSize(bounds.size), subviews, cache)
        guard let (i, rect) = r.places.first else { return nil }
        return bounds.minY + rect.minY + subviews[i].dimensions(in: ProposedViewSize(rect.size))[.firstTextBaseline]
    }

    /** La place que le contenu demande au moins, espace intérieur et bords compris (« min-width: auto »). */
    private func minimum(_ sub: Subviews) -> CGFloat {
        let pa = s.pa ?? [0, 0, 0, 0], bd = s.bordsEp
        let horiz = (0..<4).filter { $0 % 2 == 1 }.reduce(CGFloat(0)) { $0 + (s.pm?[$1].map { max(0, $0.en(nil, x) ?? 0) } ?? pa[$1] * x.z) + bd[$1] * x.z }
        if s.d == "table" { return horiz + tableau(nil, nil, sub, enFlot(sub), etroit: true).contenu.width }
        let lus = sub.indices.compactMap { i -> CGFloat? in
            let t = sub[i][CleItemHumalis.self]
            if t?.estAbsolu == true || t?.d == "none" { return nil }
            let m = marges(t, nil)
            return borne(t?.la?.en(nil, x) ?? auMoins(sub[i], t), t?.lm, t?.lM, nil) + m[1] + m[3]
        }
        // Une rangée d'un seul tenant : tous côte à côte ; sinon, le plus large.
        let cote = s.d == "flex" && s.col != true && s.wr != true || s.d == "rangee"
        return horiz + (cote ? lus.reduce(0, +) + CGFloat(max(0, lus.count - 1)) * s.ecart(rangees: false, nil, x) : lus.max() ?? 0)
    }
    /** L'espace intérieur et les bords d'un élément, en hauteur ou en largeur : sa taille ne descend jamais dessous. */
    private func autour(_ t: StyleHumalis?, _ vertical: Bool, _ largeur: CGFloat?) -> CGFloat {
        guard let t else { return 0 }
        return (vertical ? [0, 2] : [1, 3]).reduce(CGFloat(0)) { somme, c in
            somme + max(0, t.pm.flatMap { $0[c]?.en(largeur, x) } ?? (t.pa?[c] ?? 0) * x.z) + t.bordsEp[c] * x.z
        }
    }

    /** Le plus long mot d'un élément ; rien s'il défile ou se coupe ; toute sa ligne s'il ne passe pas à la ligne. */
    private func auMoins(_ v: LayoutSubview, _ t: StyleHumalis?) -> CGFloat {
        if t?.oh == true || t?.sc == true || t?.sx == true { return 0 }
        return v.sizeThatFits(t == nil && s.nw == true ? .unspecified : ProposedViewSize(width: auPlusEtroitHumalis, height: nil)).width
    }

    /** « min-width: auto », « min-height: auto » : un élément flexible ne rétrécit pas sous son contenu, sauf s'il défile ou se coupe. */
    private func plancher(_ v: LayoutSubview, _ t: StyleHumalis?, _ colonne: Bool, _ fixe: CGFloat?, _ travers: CGFloat?) -> CGFloat {
        if t?.oh == true || t?.sc == true || t?.sx == true || (colonne ? t?.hm : t?.lm) != nil { return 0 }
        let contenu = colonne ? v.sizeThatFits(ProposedViewSize(width: travers, height: t?.ha == nil ? nil : auPlusEtroitHumalis)).height
            : t?.la == nil ? auMoins(v, t) : v.sizeThatFits(ProposedViewSize(width: auPlusEtroitHumalis, height: auPlusEtroitHumalis)).width
        return fixe.map { min($0, contenu) } ?? contenu
    }

    private func resultat(_ p: ProposedViewSize, _ sub: Subviews, _ cache: Memoire) -> Resultat {
        // Son contenu le plus étroit, sans la largeur que son style lui donne.
        if p.width == auPlusEtroitHumalis, p.height == auPlusEtroitHumalis { return Resultat(taille: CGSize(width: minimum(sub), height: 0), places: []) }
        if p.width == quiDefileHumalis {
            let tableau = sub.contains { $0[CleItemHumalis.self]?.d == "table" }
            return resultat(ProposedViewSize(width: tableau ? minimum(sub) : nil, height: p.height), sub, cache)
        }
        if p.width == auPlusEtroitHumalis {
            if let r = cache.r["mot"] { return r }
            let r = Resultat(taille: CGSize(width: borne(s.la?.en(nil, x) ?? minimum(sub), s.lm, s.lM, nil), height: 0), places: [])
            cache.r["mot"] = r
            return r
        }
        // La hauteur que son contenu demande dans cette largeur, sans celle que son style lui donne (« min-height: auto »).
        if p.height == auPlusEtroitHumalis {
            var nue = s
            nue.ha = nil; nue.hm = nil; nue.rt = nil
            return LayoutBoiteHumalis(s: nue, x: x).resultat(ProposedViewSize(width: p.width, height: nil), sub, Memoire())
        }
        let cle = "\(p.width ?? -1)x\(p.height ?? -1)"
        if let r = cache.r[cle] { return r }
        let r = calculer(p, sub)
        cache.r[cle] = r
        return r
    }

    private func borne(_ v: CGFloat, _ mini: MesureHumalis?, _ maxi: MesureHumalis?, _ base: CGFloat?) -> CGFloat {
        var r = v
        if let m = maxi?.en(base, x) { r = min(r, m) }
        if let m = mini?.en(base, x) { r = max(r, m) }
        return r
    }

    private func calculer(_ p: ProposedViewSize, _ sub: Subviews) -> Resultat {
        var pa = (s.pa ?? [0, 0, 0, 0]).map { $0 * x.z }
        pa[0] += (s.pz ?? 0) * x.zoneHaut
        // Un côté qui suit l'écran ou la largeur de la boîte.
        if let pm = s.pm { for (i, m) in pm.enumerated() { if let v = m?.en(fini(p.width), x) { pa[i] = max(0, v) } } }
        let bd = s.bordsEp.map { $0 * x.z }
        let horiz = pa[1] + pa[3] + bd[1] + bd[3], vert = pa[0] + pa[2] + bd[0] + bd[2]
        // La boîte parente a déjà résolu largeur et hauteur : une taille proposée est la taille voulue.
        var w = fini(p.width) ?? s.la?.en(nil, x)
        var h = fini(p.height) ?? s.ha?.en(nil, x)
        if let v = w { w = borne(v, s.lm, s.lM, nil) }
        // « aspect-ratio » : sans hauteur donnée, elle suit la largeur.
        if h == nil, let r = s.rt, r > 0, let lw = w { h = lw / r }
        if let v = h { h = borne(v, s.hm, s.hM, nil) }
        // Une boîte posée à sa hauteur minimale : cette hauteur ne vient pas de son style (« height »), un pour cent n'y a pas de base.
        let sure = s.ha != nil || s.hm?.en(nil, x) != h
        if let rangee {
            let r = rangeeDeTableau(rangee, p.width, h.map { max(0, $0 - vert) }, sub)
            let places = r.places.map { ($0.0, (s.dr ? CGRect(x: r.contenu.width - $0.1.maxX, y: $0.1.minY, width: $0.1.width, height: $0.1.height) : $0.1).offsetBy(dx: pa[3] + bd[3], dy: pa[0] + bd[0])) }
            return Resultat(taille: CGSize(width: fini(p.width) ?? r.contenu.width + horiz, height: h ?? borne(r.contenu.height + vert, s.hm, s.hM, nil)), places: places)
        }
        var interieur = disposer(w.map { max(0, $0 - horiz) }, h.map { max(0, $0 - vert) }, sub, sure: sure)
        // Une hauteur minimale compte comme une hauteur : on dispose à nouveau, ses enfants s'en servent.
        if h == nil {
            let voulue = borne(interieur.contenu.height + vert, s.hm, s.hM, nil)
            if voulue != interieur.contenu.height + vert {
                h = voulue
                interieur = disposer(w.map { max(0, $0 - horiz) }, max(0, voulue - vert), sub, sure: false)
            }
        }
        if w == nil {
            let voulue = borne(interieur.contenu.width + horiz, s.lm, s.lM, nil)
            if voulue != interieur.contenu.width + horiz {
                w = voulue
                interieur = disposer(max(0, voulue - horiz), h.map { max(0, $0 - vert) }, sub, sure: sure)
            }
        }
        // Jamais sous son espace intérieur et ses bords, même « width: 0 ».
        var tw = max(horiz, w ?? (interieur.contenu.width + horiz)), th = max(vert, h ?? (interieur.contenu.height + vert))
        // Un tableau ne descend jamais sous ses colonnes ni sous ses rangées, même dans une place plus petite.
        if s.d == "table" { tw = max(tw, interieur.contenu.width + horiz); th = max(th, interieur.contenu.height + vert) }
        // Le contenu d'un bouton : centré en hauteur dans la place libre, comme dans Chrome et Safari.
        let libre = s.cv == true ? max(0, th - vert - interieur.contenu.height) / 2 : s.cb ? max(0, th - vert - interieur.contenu.height) : 0
        let ox = pa[3] + bd[3], oy = pa[0] + bd[0] + libre
        var places = interieur.places.map { ($0.0, $0.1.offsetBy(dx: ox, dy: oy)) }
        placerAbsolus(sub, &places, CGSize(width: tw, height: th), bd, CGRect(x: ox, y: oy - libre, width: max(0, tw - horiz), height: max(0, th - vert)))
        // « transform: translate(…) » : un pourcentage vise la taille de l'élément lui-même.
        places = places.map { (i, r) in
            guard let t = sub[i][CleItemHumalis.self], t.tx != nil || t.ty != nil else { return (i, r) }
            return (i, r.offsetBy(dx: t.tx?.en(r.width, x) ?? 0, dy: t.ty?.en(r.height, x) ?? 0))
        }
        return Resultat(taille: CGSize(width: tw, height: th), places: places, colonnes: interieur.colonnes)
    }

    private struct Disposition { var contenu: CGSize; var places: [(Int, CGRect)]; var colonnes: ColonnesHumalis? }
    private func enFlot(_ sub: Subviews) -> [Int] { sub.indices.filter { sub[$0][CleItemHumalis.self]?.estAbsolu != true && sub[$0][CleItemHumalis.self]?.d != "none" } }

    /** « sure » : la hauteur est donnée ; faux, elle vient de « min-height », et une hauteur en pour cent n'y a pas de base, comme en CSS. */
    private func disposer(_ w: CGFloat?, _ h: CGFloat?, _ sub: Subviews, sure: Bool = true) -> Disposition {
        var flot = enFlot(sub)
        // « order » : l'ordre de la rangée ou de la grille ; à égalité, celui de la page.
        if s.d == "flex" || s.d == "grid", flot.contains(where: { (sub[$0][CleItemHumalis.self]?.or ?? 0) != 0 }) {
            flot.sort { (sub[$0][CleItemHumalis.self]?.or ?? 0, $0) < (sub[$1][CleItemHumalis.self]?.or ?? 0, $1) }
        }
        if s.dr, !miroir {
            var m = self
            m.miroir = true
            var d = m.disposer(w, h, sub, sure: sure)
            let large = s.d == "table" ? d.contenu.width : w ?? d.contenu.width
            d.places = d.places.map { ($0.0, CGRect(x: large - $0.1.maxX, y: $0.1.minY, width: $0.1.width, height: $0.1.height)) }
            return d
        }
        switch s.d {
        case "flex": return flex(w, h, sub, flot, sure ? h : nil)
        case "grid": return grille(w, h, sub, flot)
        case "table": return tableau(w, h, sub, flot, etroit: false)
        default:
            if let w, s.cn != nil || s.cw != nil { return journal(w, sub, flot) }
            return bloc(w, sure ? h : nil, sub, flot)
        }
    }

    /** « column-count: 3 » : le contenu coule d'une colonne à l'autre, toutes à peu près de la même hauteur ; un élément n'est jamais coupé en deux. */
    private func journal(_ w: CGFloat, _ sub: Subviews, _ flot: [Int]) -> Disposition {
        let ecart = s.ecart(rangees: false, w, x)
        let parLargeur = s.cw.map { max(1, Int((w + ecart) / ($0 * x.z + ecart))) }
        let n = max(1, min(s.cn ?? .max, parLargeur ?? .max))
        let large = (w - CGFloat(n - 1) * ecart) / CGFloat(n)
        let d = bloc(large, nil, sub, flot)
        if n == 1 || d.places.isEmpty { return d }
        // Ce qui se touche en hauteur (une ligne) reste ensemble.
        var bandes: [[(Int, CGRect)]] = [], bas = -CGFloat.infinity
        for p in d.places.sorted(by: { $0.1.minY < $1.1.minY }) {
            if p.1.minY < bas - 0.01 { bandes[bandes.count - 1].append(p) } else { bandes.append([p]) }
            bas = max(bas, p.1.maxY)
        }
        let hauts = bandes.enumerated().map { $0.offset == 0 ? 0 : $0.element.map(\.1.minY).min()! }, fins = bandes.map { $0.map(\.1.maxY).max()! }
        /** Le premier de chaque colonne, si aucune ne dépasse cette hauteur. */
        func remplir(_ limite: CGFloat) -> [Int] {
            var debuts = [0]
            for k in bandes.indices.dropFirst() where fins[k] - hauts[debuts[debuts.count - 1]] > limite + 0.01 { debuts.append(k) }
            return debuts
        }
        var petite = bandes.indices.map { fins[$0] - hauts[$0] }.max()!, grande = max(petite, d.contenu.height)
        if remplir(petite).count <= n { grande = petite } else { for _ in 0..<40 { let m = (petite + grande) / 2; if remplir(m).count > n { petite = m } else { grande = m } } }
        let debuts = remplir(grande)
        var places: [(Int, CGRect)] = []
        for (k, b) in bandes.enumerated() {
            let colonne = debuts.lastIndex { $0 <= k }!
            for (i, r) in b { places.append((i, r.offsetBy(dx: CGFloat(colonne) * (large + ecart), dy: -hauts[debuts[colonne]]))) }
        }
        let haute = debuts.indices.map { fins[($0 + 1 < debuts.count ? debuts[$0 + 1] : bandes.count) - 1] - hauts[debuts[$0]] }.max()!
        return Disposition(contenu: CGSize(width: w, height: max(haute, d.contenu.height - hauts[debuts[debuts.count - 1]])), places: places)
    }

    private func marges(_ t: StyleHumalis?, _ base: CGFloat?) -> [CGFloat] {
        guard let m = quatre(t) else { return [0, 0, 0, 0] }
        return m.map { $0.m?.en(base, x) ?? 0 }
    }
    private func quatre(_ t: StyleHumalis?) -> [MargeHumalis]? { t?.ma.map { miroir ? [$0[0], $0[3], $0[2], $0[1]] : $0 } }
    /** L'alignement écrit vaut pour l'écran ; retourné, un texte aligné à gauche se place à la fin. */
    private var aligne: String? { !miroir ? s.ta : s.ta == "e" ? "s" : s.ta == "c" ? "c" : "e" }
    private func alignerTexte(_ place: CGFloat, _ taille: CGFloat) -> CGFloat {
        switch aligne { case "c": return (place - taille) / 2; case "e": return place - taille; default: return 0 }
    }

    // ─── Le flot normal ───
    private func bloc(_ w: CGFloat?, _ h: CGFloat?, _ sub: Subviews, _ flot: [Int]) -> Disposition {
        var places: [(Int, CGRect)] = []
        var y: CGFloat = 0, largeur: CGFloat = 0, margeBas: CGFloat = 0
        // Un élément en ligne et ses marges de gauche et de droite (l'icône d'un bouton et son écart).
        var ligne: [(Int, CGSize, CGFloat, CGFloat)] = []
        func viderLigne() {
            guard !ligne.isEmpty else { return }
            var lignes: [[(Int, CGSize, CGFloat, CGFloat)]] = [[]]
            var cumul: CGFloat = 0
            for it in ligne {
                let large = it.1.width + it.2 + it.3
                if let w, cumul + large > w + 0.5, !lignes[lignes.count - 1].isEmpty { lignes.append([]); cumul = 0 }
                lignes[lignes.count - 1].append(it)
                cumul += large
            }
            for l in lignes {
                let total = l.reduce(0) { $0 + $1.1.width + $1.2 + $1.3 }, haut = l.map { $0.1.height }.max() ?? 0
                var cx = w.map { alignerTexte($0, total) } ?? 0
                // Centrés sur la hauteur de la ligne : l’icône d’un bouton suit son texte, comme sur le site.
                for (i, t, margeG, margeD) in l {
                    cx += margeG
                    // Le texte d'un ornement (« 1. ») suit la première ligne d'un mot qui en prend plusieurs.
                    let auDebut = sub[i][CleItemHumalis.self]?.ct != nil && haut > t.height * 1.6
                    places.append((i, CGRect(x: cx, y: y + (auDebut ? 0 : (haut - t.height) / 2), width: t.width, height: t.height)))
                    cx += t.width + margeD
                }
                y += haut
                largeur = max(largeur, total)
            }
            ligne = []
            margeBas = 0
        }
        for i in flot {
            let t = sub[i][CleItemHumalis.self]
            if t == nil || t?.enLigne == true {
                let voulue = t?.la?.en(w, x)
                var taille = sub[i].sizeThatFits(ProposedViewSize(width: voulue, height: t?.ha?.en(h, x)))
                if voulue == nil, let w, taille.width > w { taille = sub[i].sizeThatFits(ProposedViewSize(width: w, height: t?.ha?.en(h, x))) }
                let m = marges(t, w)
                ligne.append((i, taille, m[3], m[1]))
                continue
            }
            viderLigne()
            let m = marges(t, w)
            let dispo = w.map { max(0, $0 - m[1] - m[3]) }
            let cw = t?.la?.en(w, x) ?? (t?.lk == nil ? dispo : nil)
            var taille = sub[i].sizeThatFits(ProposedViewSize(width: cw, height: t?.ha?.en(h, x)))
            if t?.lk == "f", let dispo, taille.width > dispo { taille = sub[i].sizeThatFits(ProposedViewSize(width: dispo, height: t?.ha?.en(h, x))) }
            var ox = m[3]
            if let w, let ma = quatre(t), ma[3].auto {
                let reste = w - taille.width - m[1]
                ox = ma[1].auto ? reste / 2 : reste
            }
            // La fusion des marges, comme le CSS : la plus grande de deux positives, la plus négative de deux
            // négatives, sinon leur somme. La marge du bas d'avant est déjà comptée.
            let fusion = margeBas >= 0 && m[0] >= 0 ? max(margeBas, m[0]) : (margeBas < 0 && m[0] < 0 ? min(margeBas, m[0]) : margeBas + m[0])
            y += fusion - margeBas
            places.append((i, CGRect(x: ox, y: y, width: taille.width, height: taille.height)))
            y += taille.height + m[2]
            margeBas = m[2]
            largeur = max(largeur, taille.width + m[1] + m[3])
        }
        viderLigne()
        return Disposition(contenu: CGSize(width: largeur, height: y), places: places)
    }

    // ─── Flex ───
    /** Ce que « flex » sait de sa boîte : le sens, la place dans les deux axes. */
    private struct AxesFlex { let colonne: Bool; let principal: CGFloat?; let croise: CGFloat?; let w: CGFloat?; let hSure: CGFloat?; let ecartP: CGFloat; let defaut: String }
    private struct ItemFlex { var i: Int; var t: StyleHumalis?; var m: [CGFloat]; var mp: CGFloat; var mc: CGFloat; var depart: CGFloat; var base: CGFloat; var taille: CGFloat; var plancher: CGFloat?; var ct: CGFloat = 0; var fixeP: CGFloat?; var fixeC: CGFloat?; var etire: Bool }
    private func borneC(_ v: CGFloat, _ t: StyleHumalis?, _ a: AxesFlex) -> CGFloat { borne(v, a.colonne ? t?.lm : t?.hm, a.colonne ? t?.lM : t?.hM, a.croise) }
    /** Les marges « auto » en travers (« margin: 0 auto » dans une colonne) : au début, à la fin. */
    private func autoC(_ t: StyleHumalis?, _ colonne: Bool) -> (Bool, Bool) { (quatre(t)?[colonne ? 3 : 0].auto == true, quatre(t)?[colonne ? 1 : 2].auto == true) }

    /**
     * Mesurer un enfant dessiné rappelle « flex » sur ses propres enfants, donc ce qui entoure cette mesure reste sur la pile à
     * chaque niveau de la page. En Debug, une fonction garde une place pour chacune de ses valeurs : le calcul est donc coupé en
     * avant, mesure, après, et seule la mesure, toute petite, est en cours pendant que les enfants se mesurent.
     */
    private func elementsFlex(_ sub: Subviews, _ flot: [Int], _ a: AxesFlex) -> [ItemFlex] {
        var items: [ItemFlex] = []
        for i in flot {
            var it = itemAvantMesure(sub, i, a)
            if it.base.isNaN { it.base = baseMesuree(sub[i], it, a) }
            itemApresMesure(&it, a)
            if it.t?.fb != nil, a.principal != nil, it.t?.lr != true { it.plancher = plancher(sub[i], it.t, a.colonne, it.fixeP, it.fixeC ?? a.croise.map { max(0, $0 - it.mc) }) }
            itemBorne(&it, sub, flot, a)
            items.append(it)
        }
        return items
    }
    private func baseMesuree(_ v: LayoutSubview, _ it: ItemFlex, _ a: AxesFlex) -> CGFloat {
        let cx: CGFloat? = it.fixeC ?? (a.colonne && it.etire ? a.croise.map { max(0, $0 - it.mc) } : nil)
        let mesure = v.sizeThatFits(a.colonne ? ProposedViewSize(width: cx, height: nil) : ProposedViewSize(width: nil, height: cx))
        // Un cheveu de plus que la largeur mesurée : proposée au centième près, iOS passe parfois le dernier mot à la ligne.
        guard a.colonne else { return mesure.width + 0.05 }
        guard cx == nil, let croise = a.croise, mesure.width > croise - it.mc else { return mesure.height }
        return v.sizeThatFits(ProposedViewSize(width: max(0, croise - it.mc, auMoins(v, it.t)), height: nil)).height
    }
    /** « base » n'est pas un nombre tant que le contenu doit la dire. */
    private func itemAvantMesure(_ sub: Subviews, _ i: Int, _ a: AxesFlex) -> ItemFlex {
        let colonne = a.colonne, principal = a.principal, w = a.w, hSure = a.hSure
        let t = sub[i][CleItemHumalis.self]
        let m = marges(t, w)
        let mp = colonne ? m[0] + m[2] : m[1] + m[3], mc = colonne ? m[1] + m[3] : m[0] + m[2]
        let fixeP = colonne ? t?.ha?.en(hSure, x) : t?.la?.en(w, x)
        // « width: 100%; max-width: 646px » : la taille en travers reste dans ses bornes, l'alignement la place ensuite.
        let fixeC = (colonne ? t?.la?.en(w, x) : t?.ha?.en(hSure, x)).map { borneC($0, t, a) }
        let etire = (t?.as_ ?? a.defaut) == "x" && fixeC == nil && (colonne || t?.ha == nil) && !(colonne && t?.lk != nil) && !autoC(t, colonne).0 && !autoC(t, colonne).1
        var base = CGFloat.nan
        if let b = t?.fb?.en(principal, x), !(t?.fb?.c == 0 && principal == nil) { base = b }
        else if let fixeP { base = fixeP }
        return ItemFlex(i: i, t: t, m: m, mp: mp, mc: mc, depart: 0, base: base, taille: 0, plancher: nil, fixeP: fixeP, fixeC: fixeC, etire: etire)
    }
    private func itemApresMesure(_ it: inout ItemFlex, _ a: AxesFlex) {
        // Partie de zéro ou d'une taille trop petite, une boîte a toujours son espace intérieur et ses bords.
        it.base = max(it.base, autour(it.t, a.colonne, a.colonne ? a.croise : a.principal))
        it.depart = it.base
    }
    private func itemBorne(_ it: inout ItemFlex, _ sub: Subviews, _ flot: [Int], _ a: AxesFlex) {
        let t = it.t, colonne = a.colonne, principal = a.principal, w = a.w, ecartP = a.ecartP, i = it.i, mp = it.mp
        var base = it.base
        // « flex: 1 » part de zéro, mais jamais sous ce que son contenu demande.
        if let bas = it.plancher { base = max(base, bas) }
        let mini = (colonne ? t?.hm : t?.lm)?.en(principal, x)
        var maxi = (colonne ? t?.hM : t?.lM)?.en(principal, x)
        // « largeur reglable » : elle laisse aux voisins leur largeur minimale.
        if t?.lr == true, !colonne, let principal {
            let voisins = flot.filter { $0 != i }.reduce(CGFloat(0)) { somme, j in
                let v = sub[j][CleItemHumalis.self], mv = marges(v, w)
                return somme + ecartP + mv[1] + mv[3] + (v?.lm?.en(principal, x).flatMap { $0 > 0 ? $0 : nil } ?? 120 * x.z)
            }
            maxi = min(maxi ?? .infinity, max(0, principal - voisins - mp))
        }
        if let maxi { base = min(base, maxi) }
        if let mini { base = max(base, mini) }
        it.depart = min(it.depart, maxi ?? .infinity)
        it.base = base
        it.taille = base
    }

    private func flex(_ w: CGFloat?, _ h: CGFloat?, _ sub: Subviews, _ flot: [Int], _ hSure: CGFloat?) -> Disposition {
        let colonne = s.col == true
        let principal = colonne ? h : w, croise = colonne ? w : h
        let axes = AxesFlex(colonne: colonne, principal: principal, croise: croise, w: w, hSure: hSure, ecartP: s.ecart(rangees: colonne, principal, x), defaut: s.ai ?? "x")
        return rangerFlex(elementsFlex(sub, flot, axes), sub, axes)
    }
    private func rangerFlex(_ mesures: [ItemFlex], _ sub: Subviews, _ axes: AxesFlex) -> Disposition {
        let colonne = axes.colonne, principal = axes.principal, croise = axes.croise, ecartP = axes.ecartP, aligneDefaut = axes.defaut
        let ecartC = s.ecart(rangees: !colonne, croise, x)
        func prop(_ p: CGFloat?, _ c: CGFloat?) -> ProposedViewSize { colonne ? ProposedViewSize(width: c, height: p) : ProposedViewSize(width: p, height: c) }
        func axeC(_ t: CGSize) -> CGFloat { colonne ? t.width : t.height }
        var items = mesures
        // Les lignes : une seule, sauf « flex-wrap: wrap ».
        var lignes: [[Int]] = [[]]
        if s.wr == true, let principal {
            var cumul: CGFloat = 0
            for k in items.indices {
                let t = items[k].base + items[k].mp
                if !lignes[lignes.count - 1].isEmpty, cumul + ecartP + t > principal + 0.5 { lignes.append([]); cumul = 0 }
                cumul += (lignes[lignes.count - 1].isEmpty ? 0 : ecartP) + t
                lignes[lignes.count - 1].append(k)
            }
        } else { lignes[0] = Array(items.indices) }

        var places: [(Int, CGRect)] = []
        var cy: CGFloat = 0, largeurP: CGFloat = 0
        var hauteursLignes: [CGFloat] = []
        for (nl, l) in lignes.enumerated() {
            if l.isEmpty { continue }
            let ecarts = CGFloat(l.count - 1) * ecartP
            if let principal {
                let place = principal - ecarts
                let libre = place - l.reduce(0) { $0 + items[$1].base + items[$1].mp }
                // « largeur reglable » : sans élément qui s'étire, le voisin prend la place qui reste.
                if libre > 0, !colonne, l.count > 1, !l.contains(where: { (items[$0].t?.fg ?? 0) > 0 }), let reglee = l.firstIndex(where: { items[$0].t?.lr == true }) {
                    items[l[reglee + 1 < l.count ? reglee + 1 : reglee - 1]].taille += libre
                // Un manque d'un point au plus vient de l'arrondi au pixel (et du cheveu ajouté à chacun) : personne ne rétrécit, un texte passerait à la ligne.
                } else if libre > 0 || libre < -1.1 {
                    // Comme en CSS : la place qui reste (ou qui manque) se partage selon flex-grow (ou flex-shrink et la base) ; un élément qui atteint
                    // sa taille la plus grande ou la plus petite s'y arrête, et le reste va aux autres.
                    let grandit = libre > 0
                    func autourDe(_ k: Int) -> CGFloat { autour(items[k].t, colonne, colonne ? croise : principal) }
                    // Ce qui rétrécit est le contenu : l'espace intérieur et les bords n'y comptent pas.
                    func part(_ k: Int) -> CGFloat { grandit ? items[k].t?.fg ?? 0 : (items[k].t?.fs ?? 1) * max(0, items[k].depart - autourDe(k)) }
                    func bas(_ k: Int) -> CGFloat {
                        let t = items[k].t
                        if let v = (colonne ? t?.hm : t?.lm)?.en(principal, x) { return max(autourDe(k), v) }
                        // Un bouton garde sa largeur naturelle : son mot reste entier.
                        if !colonne, t?.ins == true { return max(autourDe(k), items[k].base) }
                        let v = items[k].plancher ?? plancher(sub[items[k].i], t, colonne, items[k].fixeP, items[k].fixeC ?? croise.map { max(0, $0 - items[k].mc) })
                        items[k].plancher = v
                        return max(autourDe(k), v)
                    }
                    func haut(_ k: Int) -> CGFloat { (colonne ? items[k].t?.hM : items[k].t?.lM)?.en(principal, x) ?? .infinity }
                    var libres = l.filter { part($0) > 0 }
                    while !libres.isEmpty {
                        var reste = place - l.reduce(0) { $0 + items[$1].mp + (libres.contains($1) ? items[$1].depart : items[$1].taille) }
                        let parts = libres.reduce(0) { $0 + part($1) }
                        // Des parts dont la somme est sous 1 (« flex-grow: .5 ») ne prennent que cette fraction de la place.
                        if grandit, parts < 1 { reste *= parts }
                        if grandit ? reste <= 0 : reste >= 0 { reste = 0 }
                        var depasse: CGFloat = 0
                        let bornes = Dictionary(uniqueKeysWithValues: libres.map { ($0, (bas($0), haut($0))) })
                        for k in libres {
                            let voulue = items[k].depart + reste * part(k) / parts
                            items[k].taille = max(bornes[k]!.0, min(bornes[k]!.1, max(0, voulue)))
                            depasse += items[k].taille - voulue
                        }
                        // Trop donné : ceux qui sont à leur minimum s'arrêtent là ; trop peu : ceux qui sont à leur maximum.
                        if abs(depasse) < 0.001 { break }
                        libres = libres.filter { depasse > 0 ? items[$0].taille > bornes[$0]!.0 : items[$0].taille < bornes[$0]!.1 }
                    }
                }
            }
            for k in l {
                let cx: CGFloat? = items[k].fixeC ?? (colonne && items[k].etire ? croise.map { max(0, $0 - items[k].mc) } : nil)
                var mesure = sub[items[k].i].sizeThatFits(prop(items[k].taille, cx))
                if colonne, cx == nil, let croise, axeC(mesure) > croise - items[k].mc { mesure = sub[items[k].i].sizeThatFits(prop(items[k].taille, max(0, croise - items[k].mc, auMoins(sub[items[k].i], items[k].t)))) }
                items[k].ct = items[k].fixeC ?? axeC(mesure)
            }
            var hl = l.map { items[$0].ct + items[$0].mc }.max() ?? 0
            if lignes.count == 1, let croise { hl = croise }
            for k in l where items[k].etire { items[k].ct = borneC(max(0, hl - items[k].mc), items[k].t, axes) }
            let utilise = ecarts + l.reduce(0) { $0 + items[$1].taille + items[$1].mp }
            var reste = (principal ?? utilise) - utilise
            // Les marges « auto » prennent la place libre.
            let autos = l.flatMap { k -> [Int] in
                guard let ma = quatre(items[k].t) else { return [] }
                return (colonne ? [0, 2] : [3, 1]).filter { ma[$0].auto }.map { _ in k }
            }
            let parAuto = autos.isEmpty ? 0 : max(0, reste) / CGFloat(autos.count)
            if !autos.isEmpty { reste = 0 }
            var debut: CGFloat = 0, entre = ecartP
            switch s.jc ?? "s" {
            case "e": debut = reste
            case "c": debut = reste / 2
            case "b": if l.count > 1 { entre += max(0, reste) / CGFloat(l.count - 1) }
            case "a": let u = max(0, reste) / CGFloat(l.count); debut = u / 2; entre += u
            case "v": let u = max(0, reste) / CGFloat(l.count + 1); debut = u; entre += u
            default: break
            }
            // Les lignes de base, si des éléments s'alignent sur elles.
            var baseMax: CGFloat = 0
            var lignesDeBase: [Int: CGFloat] = [:]
            if !colonne {
                for k in l where (items[k].t?.as_ ?? aligneDefaut) == "l" {
                    let d = sub[items[k].i].dimensions(in: prop(items[k].taille, nil))
                    let b = d[.firstTextBaseline]
                    lignesDeBase[k] = b
                    baseMax = max(baseMax, b + items[k].m[0])
                }
            }
            var pos = debut
            for k in l {
                let it = items[k], ma = quatre(it.t)
                let av = colonne ? it.m[0] : it.m[3], ap = colonne ? it.m[2] : it.m[1]
                if let ma, ma[(colonne ? 0 : 3) ^ (s.rv ? 2 : 0)].auto { pos += parAuto }
                pos += av
                let debutC = colonne ? it.m[3] : it.m[0]
                var cpos = debutC
                switch it.t?.as_ ?? aligneDefaut {
                case "e": cpos = hl - it.ct - (colonne ? it.m[1] : it.m[2])
                case "c": cpos = (hl - it.ct - it.mc) / 2 + debutC
                case "l": cpos = baseMax - (lignesDeBase[k] ?? 0)
                default: break
                }
                switch autoC(it.t, colonne) {
                case (true, true): cpos = max(0, hl - it.ct - it.mc) / 2 + debutC
                case (true, false): cpos = hl - it.ct - (colonne ? it.m[1] : it.m[2])
                case (false, true): cpos = debutC
                default: break
                }
                let rect = colonne ? CGRect(x: cpos, y: pos, width: it.ct, height: it.taille) : CGRect(x: pos, y: cy + cpos, width: it.taille, height: it.ct)
                places.append((it.i, rect))
                pos += it.taille + ap + (k == l.last ? 0 : entre)
                if let ma, ma[(colonne ? 2 : 1) ^ (s.rv ? 2 : 0)].auto { pos += parAuto }
            }
            largeurP = max(largeurP, utilise)
            hauteursLignes.append(hl)
            cy += hl + (nl < lignes.count - 1 ? ecartC : 0)
        }
        let croiseTotal = hauteursLignes.reduce(0, +) + CGFloat(max(0, hauteursLignes.count - 1)) * ecartC
        let contenu = colonne ? CGSize(width: croise ?? croiseTotal, height: principal ?? largeurP) : CGSize(width: principal ?? largeurP, height: croise ?? croiseTotal)
        // « row-reverse », « wrap-reverse » : la même rangée, vue dans un miroir ; chaque marge reste de son côté.
        if s.rv || s.wv {
            let deCote = colonne ? s.wv : s.rv, deHaut = colonne ? s.rv : s.wv
            for n in places.indices {
                let m = marges(sub[places[n].0][CleItemHumalis.self], axes.w)
                if deCote { places[n].1.origin.x = contenu.width - places[n].1.maxX + m[3] - m[1] }
                if deHaut { places[n].1.origin.y = contenu.height - places[n].1.maxY + m[0] - m[2] }
            }
        }
        return Disposition(contenu: contenu, places: places)
    }

    // ─── Tableau ───

    /**
     * La largeur des colonnes d'un tableau, comme un navigateur la calcule : une colonne ne descend pas sous son plus long mot, garde la
     * largeur ou la part donnée à l'une de ses cellules, et la place en plus suit la largeur de son contenu. « place » absente : le contenu.
     */
    private func largeursDesColonnes(_ rangees: [[RangeeTableauHumalis.Cellule]], _ place: CGFloat?) -> [CGFloat] {
        let n = rangees.map(\.count).max() ?? 0
        var mini = [CGFloat](repeating: 0, count: n), maxi = mini
        var fixe = [Bool](repeating: false, count: n)
        var part = [CGFloat?](repeating: nil, count: n)
        let figees = s.tf && place != nil
        for r in figees ? Array(rangees.prefix(1)) : rangees {
            for (k, c) in r.enumerated() {
                let donnee = c.style?.la?.en(nil, x)
                if let pc = c.style?.la?.c { part[k] = max(part[k] ?? 0, pc) }
                if figees { if let donnee { fixe[k] = true; maxi[k] = max(maxi[k], donnee) }; continue }
                let etroite = max(c.mini, c.style?.lm?.en(nil, x) ?? 0)
                mini[k] = max(mini[k], etroite)
                if donnee != nil { fixe[k] = true }
                maxi[k] = max(maxi[k], etroite, donnee ?? c.maxi)
            }
        }
        guard let place else { return maxi }
        var l = maxi, reste = place
        for k in 0..<n { if let p = part[k] { l[k] = max(mini[k], place * p / 100); reste -= l[k] } }
        let libres = (0..<n).filter { part[$0] == nil }
        let donnees = libres.filter { fixe[$0] }, autos = libres.filter { !fixe[$0] }
        func somme(_ t: [CGFloat], _ lesquelles: [Int]) -> CGFloat { lesquelles.reduce(0) { $0 + t[$1] } }
        /** De leur contenu le plus étroit à leur contenu entier, au prorata de ce qui les sépare. */
        func entre(_ lesquelles: [Int], _ dans: CGFloat) {
            let ecart = somme(maxi, lesquelles) - somme(mini, lesquelles)
            let k0 = ecart > 0 ? min(1, max(0, (dans - somme(mini, lesquelles)) / ecart)) : 0
            for k in lesquelles { l[k] = mini[k] + (maxi[k] - mini[k]) * k0 }
        }
        func grandir(_ lesquelles: [Int], _ plus: CGFloat) {
            let total = somme(l, lesquelles)
            for k in lesquelles { l[k] += total > 0 ? plus * l[k] / total : plus / CGFloat(lesquelles.count) }
        }
        if n == 0 { return l }
        if figees {
            let plus = max(0, reste - somme(maxi, donnees))
            if !autos.isEmpty { for k in autos { l[k] = plus / CGFloat(autos.count) } } else if !libres.isEmpty { grandir(donnees, plus) } else { grandir(Array(0..<n), reste) }
        } else {
            let plus = reste - somme(maxi, libres)
            if plus >= 0 { grandir(!autos.isEmpty ? autos : !donnees.isEmpty ? donnees : Array(0..<n), plus) }
            else if reste >= somme(maxi, donnees) + somme(mini, autos) { entre(autos, reste - somme(maxi, donnees)) }
            else { for k in autos { l[k] = mini[k] }; entre(donnees, reste - somme(mini, autos)) }
        }
        return l
    }

    /** « etroit » : la plus petite largeur que le tableau accepte. */
    private func tableau(_ w: CGFloat?, _ h: CGFloat?, _ sub: Subviews, _ flot: [Int], etroit: Bool) -> Disposition {
        var rangees: [Int: RangeeTableauHumalis] = [:]
        for i in flot { if let r = sub[i][CleRangeeTableau.self] { _ = sub[i].sizeThatFits(.unspecified); rangees[i] = r } }
        let rangs = flot.filter { rangees[$0] != nil }, listes = rangs.map { rangees[$0]!.cellules }
        // « border-collapse: collapse » : deux traits voisins n'en font qu'un, et celui du bord se pose sur celui du tableau.
        let une = listes.first?.first?.style?.bordsEp ?? [0, 0, 0, 0], miens = s.bordsEp
        func rentre(_ cote: Int) -> CGFloat { s.cl ? min(une[cote], miens[cote]) * x.z : 0 }
        let ecartC = s.cl ? -min(une[1], une[3]) * x.z : (s.es?[0] ?? 0) * x.z, ecartL = s.cl ? -min(une[0], une[2]) * x.z : (s.es?[1] ?? 0) * x.z
        let bordC = s.cl ? -rentre(3) : ecartC, bordL = s.cl ? -rentre(0) : ecartL, finL = s.cl ? -rentre(2) : ecartL
        let autour = bordC + (s.cl ? -rentre(1) : ecartC)
        let n = listes.map(\.count).max() ?? 0
        let entreElles = CGFloat(max(0, n - 1)) * ecartC
        if etroit {
            let seules = flot.filter { rangees[$0] == nil }.map { auMoins(sub[$0], sub[$0][CleItemHumalis.self]) }.max() ?? 0
            let total = largeursDesColonnes(listes, s.tf ? nil : 0).reduce(0, +) + entreElles + (n > 0 ? autour : 0)
            return Disposition(contenu: CGSize(width: max(seules, total), height: 0), places: [])
        }
        let colonnes = ColonnesHumalis(largeursDesColonnes(listes, w.map { max(0, $0 - autour - entreElles) }), ecartC)
        let large = max(w ?? 0, colonnes.largeurs.reduce(0, +) + entreElles + (n > 0 ? autour : 0))
        var hautes: [Int: CGFloat] = [:]
        for i in flot {
            let fixe = sub[i][CleItemHumalis.self]?.ha?.en(nil, x)
            if let r = rangees[i] {
                r.poser(colonnes)
                hautes[i] = max(sub[i].sizeThatFits(ProposedViewSize(width: colonnes.proposee, height: nil)).height, fixe ?? 0)
            } else { hautes[i] = sub[i].sizeThatFits(ProposedViewSize(width: large, height: fixe)).height }
        }
        // Une hauteur donnée au tableau : ses rangées la partagent au prorata de la leur.
        let ecartsL = rangs.isEmpty ? 0 : bordL + CGFloat(rangs.count - 1) * ecartL + finL
        let leurs = rangs.reduce(0) { $0 + hautes[$1]! }
        let plus = h.map { $0 - hautes.values.reduce(0, +) - ecartsL } ?? 0
        if plus > 0, leurs > 0 { for i in rangs { hautes[i]! *= 1 + plus / leurs } }
        var places: [(Int, CGRect)] = []
        var y: CGFloat = 0, commence = false
        for i in flot {
            let haute = hautes[i]!
            if rangees[i] != nil {
                y += commence ? ecartL : bordL
                commence = true
                places.append((i, CGRect(x: bordC, y: y, width: colonnes.proposee, height: haute)))
            } else { places.append((i, CGRect(x: 0, y: y, width: large, height: haute))) }
            y += haute
        }
        if commence { y += finL }
        return Disposition(contenu: CGSize(width: large, height: max(h ?? 0, y)), places: places, colonnes: colonnes)
    }

    /** Une rangée de tableau : ses cellules ont la largeur de leur colonne, et toutes la même hauteur. Sans largeur proposée, elle dit au tableau ce que ses cellules demandent. */
    private func rangeeDeTableau(_ rangee: RangeeTableauHumalis, _ proposee: CGFloat?, _ h: CGFloat?, _ sub: Subviews) -> Disposition {
        let flot = enFlot(sub)
        guard let siennes = rangee.colonnes(fini(proposee)) else {
            rangee.cellules = flot.map { i in
                let t = sub[i][CleItemHumalis.self]
                return RangeeTableauHumalis.Cellule(style: t, mini: auMoins(sub[i], t), maxi: sub[i].sizeThatFits(.unspecified).width)
            }
            let haute = h ?? flot.map { sub[$0].sizeThatFits(.unspecified).height }.max() ?? 0
            return Disposition(contenu: CGSize(width: rangee.cellules.reduce(0) { $0 + $1.maxi }, height: haute), places: [])
        }
        func large(_ k: Int) -> CGFloat { k < siennes.largeurs.count ? siennes.largeurs[k] : 0 }
        let haute = h ?? flot.enumerated().map { (k, i) in
            max(sub[i].sizeThatFits(ProposedViewSize(width: large(k), height: nil)).height, sub[i][CleItemHumalis.self]?.ha?.en(nil, x) ?? 0)
        }.max() ?? 0
        var places: [(Int, CGRect)] = []
        var debut: CGFloat = 0
        for (k, i) in flot.enumerated() {
            places.append((i, CGRect(x: debut, y: 0, width: large(k), height: haute)))
            debut += large(k) + siennes.ecart
        }
        return Disposition(contenu: CGSize(width: places.last?.1.maxX ?? 0, height: haute), places: places)
    }

    // ─── Grille ───
    private func grille(_ w: CGFloat?, _ h: CGFloat?, _ sub: Subviews, _ flot: [Int]) -> Disposition {
        let ecartC = s.ecart(rangees: false, w, x), ecartL = s.ecart(rangees: true, h, x)
        var pistes = s.co ?? [PisteHumalis()]
        if let premiere = pistes.first, let af = premiere.af {
            let mini = af * x.z
            var n = max(1, Int(((w ?? mini) + ecartC) / (mini + ecartC)))
            // « auto-fit » : les colonnes sans élément disparaissent, les autres prennent leur place.
            // Toutes restent si un élément va jusqu'à la dernière (« 1 / -1 »).
            let styles = flot.map { sub[$0][CleItemHumalis.self] }
            func large(_ t: StyleHumalis?) -> Int { guard let e = t?.gce else { return 1 }; return e >= 1000 ? e / 1000 : e > 0 ? max(1, e - (t?.gcs ?? e - 1)) : 1 }
            if premiere.ft == true, !styles.contains(where: { ($0?.gce ?? 0) < 0 }) { n = min(n, max(1, styles.reduce(0) { $0 + large($1) }, styles.map { t in t?.gcs.map { $0 - 1 + large(t) } ?? 0 }.max() ?? 0)) }
            pistes = Array(repeating: PisteHumalis(fr: 1), count: n)
        }
        if pistes.isEmpty { pistes = [PisteHumalis()] }
        let nc = pistes.count
        struct Case { var i: Int; var t: StyleHumalis?; var c: Int; var nc: Int; var l: Int; var nl: Int }
        var cases: [Case] = []
        var occupe = Set<[Int]>()
        var cl = 0, cc = 0
        // Comme un navigateur : d'abord les places entières, puis les rangées choisies, puis les autres, dans l'ordre.
        func tour(_ i: Int) -> Int { let t = sub[i][CleItemHumalis.self]; return t?.grs == nil ? 2 : t?.gcs == nil ? 1 : 0 }
        for i in (0...2).flatMap({ n in flot.filter { tour($0) == n } }) {
            let t = sub[i][CleItemHumalis.self]
            var debutC = t?.gcs.map { $0 - 1 }
            var nC = 1
            if let e = t?.gce {
                if e >= 1000 { nC = e / 1000 }
                else if e < 0 { nC = max(1, nc + e + 1 - (debutC ?? 0) + 0) + 0; if e == -1 { nC = nc - (debutC ?? 0) } }
                else { nC = max(1, e - 1 - (debutC ?? 0)) }
            }
            nC = min(nC, nc)
            let debutL = t?.grs.map { $0 - 1 }
            var nL = 1
            if let e = t?.gre { nL = e >= 1000 ? e / 1000 : max(1, e - 1 - (debutL ?? 0)) }
            // « dense » : chaque case cherche la première place libre depuis le début.
            var l = debutL ?? (s.dn == true ? 0 : cl), c = debutC ?? (s.dn == true || debutL != nil ? 0 : cc)
            // Une colonne déjà passée : la rangée suivante.
            if debutL == nil, let d = debutC, d < cc, s.dn != true { l += 1 }
            if debutC == nil {
                while true {
                    if c + nC > nc { c = 0; l += 1; continue }
                    if (0..<nC).allSatisfy({ !occupe.contains([l, c + $0]) }) { break }
                    c += 1
                }
            } else if debutL == nil {
                while occupe.contains([l, c]) { l += 1 }
            }
            debutC = c
            for a in 0..<nL { for b in 0..<nC { occupe.insert([l + a, c + b]) } }
            cases.append(Case(i: i, t: t, c: c, nc: nC, l: l, nl: nL))
            if debutL == nil { cl = l; cc = c + nC }
        }
        // Les colonnes.
        var largeurs = [CGFloat](repeating: 0, count: nc)
        var totalFr: CGFloat = 0
        for (k, p) in pistes.enumerated() {
            // « minmax(320px, 600px) » part de son minimum.
            if let m = p.m?.en(w, x) { largeurs[k] = w == nil ? m : p.mi?.en(w, x) ?? m }
            else if let fr = p.fr { totalFr += fr }
        }
        func auto(_ k: Int) -> CGFloat { cases.filter { $0.c == k && $0.nc == 1 }.map { c in let m = marges(c.t, w); return (c.t?.la?.en(nil, x) ?? sub[c.i].sizeThatFits(.unspecified).width) + m[1] + m[3] }.max() ?? 0 }
        /** Le contenu le plus étroit d'une colonne (le mot le plus long) : une piste « auto » ne descend pas en dessous. */
        func minAuto(_ k: Int) -> CGFloat {
            cases.filter { $0.c == k && $0.nc == 1 }.map { c in
                let m = marges(c.t, w)
                return (c.t?.lm?.en(nil, x) ?? (c.t?.la?.en(nil, x)) ?? auMoins(sub[c.i], c.t)) + m[1] + m[3]
            }.max() ?? 0
        }
        for (k, p) in pistes.enumerated() where p.m == nil && p.fr == nil { largeurs[k] = max(auto(k), p.mi?.en(w, x) ?? 0) }
        // Un élément sur plusieurs colonnes « auto » leur demande sa largeur, dans la place qui reste : à celles qui n'ont rien à elles, sinon à parts égales.
        for c in cases.filter({ $0.nc > 1 }).sorted(by: { $0.nc < $1.nc }) {
            let siennes = Array(c.c..<(c.c + c.nc)), autos = siennes.filter { pistes[$0].m == nil }
            guard !autos.isEmpty, siennes.allSatisfy({ pistes[$0].fr == nil }) else { continue }
            let m = marges(c.t, w)
            var voulue = (c.t?.la?.en(nil, x) ?? sub[c.i].sizeThatFits(.unspecified).width) + m[1] + m[3] - siennes.reduce(0) { $0 + largeurs[$1] } - CGFloat(c.nc - 1) * ecartC
            if let w { voulue = min(voulue, w - CGFloat(nc - 1) * ecartC - largeurs.reduce(0, +)) }
            let vides = autos.filter { k in !cases.contains { $0.c == k && $0.nc == 1 } }, pour = vides.isEmpty ? autos : vides
            if voulue > 0 { for k in pour { largeurs[k] += voulue / CGFloat(pour.count) } }
        }
        // La colonne d'un bloc réglable a sa largeur : elle ne grandit plus.
        var reglees = Set<Int>()
        // « largeur reglable » : sa colonne suit la largeur choisie, dans les limites de son style et de ses voisines.
        for c in cases where c.t?.lr == true && c.nc == 1 {
            guard let l = c.t?.la?.en(nil, x) else { continue }
            reglees.insert(c.c)
            largeurs[c.c] = borne(min(l, w.map { max(0, $0 - CGFloat(nc - 1) * (ecartC + 120 * x.z)) } ?? l), c.t?.lm, c.t?.lM, w)
        }
        let ecartsC = CGFloat(nc - 1) * ecartC
        if let w {
            largeurs = pistesBorneesHumalis(bases: largeurs, maxis: pistes.indices.map { reglees.contains($0) || pistes[$0].mi == nil ? nil : pistes[$0].m?.en(w, x) }, parts: pistes.indices.map { reglees.contains($0) ? 0 : pistes[$0].fr ?? 0 },
                planchers: pistes.indices.map { reglees.contains($0) || pistes[$0].fr == nil ? 0 : pistes[$0].mi.map { max(0, $0.en(w, x) ?? 0) } ?? minAuto($0) }, place: w - ecartsC)
            let libre = w - ecartsC - largeurs.reduce(0, +)
            if totalFr > 0 {
                // Les parts ont déjà pris ce qui restait.
            } else if libre > 0 {
                // « justify-content » donné : les colonnes gardent leur contenu, et la grille se place dans ce qui reste.
                let autos = s.jc == nil || s.jc == "x" ? pistes.indices.filter { pistes[$0].m == nil } : []
                for k in autos { largeurs[k] += libre / CGFloat(autos.count) }
            } else if libre < 0 {
                // Trop large : comme en CSS, une piste « auto » se resserre vers son contenu minimal pour tenir dans la place.
                let autos = pistes.indices.filter { pistes[$0].m == nil }
                let place = max(0, w - ecartsC - pistes.indices.filter { pistes[$0].m != nil }.reduce(0) { $0 + largeurs[$1] })
                for (k, t) in zip(autos, pistesAutoHumalis(minis: autos.map(minAuto), maxis: autos.map { largeurs[$0] }, place: place)) { largeurs[k] = t }
            }
        } else if totalFr > 0 {
            for (k, p) in pistes.enumerated() where p.fr != nil { largeurs[k] = auto(k) }
        }
        // Les rangées.
        let nl = (cases.map { $0.l + $0.nl }.max() ?? 0)
        let definies = s.ro ?? []
        // Une rangée au-delà de grid-template-rows : grid-auto-rows, en boucle.
        func piste(_ k: Int) -> PisteHumalis? { k < definies.count ? definies[k] : s.ra.flatMap { $0.isEmpty ? nil : $0[(k - definies.count) % $0.count] } }
        var hauteurs = [CGFloat](repeating: 0, count: max(nl, definies.count))
        func largeurCase(_ c: Case) -> CGFloat { largeurs[c.c..<(c.c + c.nc)].reduce(0, +) + CGFloat(c.nc - 1) * ecartC }
        let ai = s.ai ?? "x"
        // La largeur bornée compte dans la hauteur : un texte arrêté à la moitié de sa case prend plus de lignes. « place » : ce que visent les pourcentages.
        func tailleItem(_ c: Case, _ lc: CGFloat, _ place: CGFloat) -> CGSize {
            let fh = c.t?.ha?.en(nil, x)
            func large(_ v: CGFloat) -> CGFloat { borne(v, c.t?.lm, c.t?.lM, place) }
            if let fw = c.t?.la?.en(place, x) { return sub[c.i].sizeThatFits(ProposedViewSize(width: fw, height: fh)) }
            if (c.t?.js ?? s.ji ?? "x") == "x" && c.t?.lk == nil { return sub[c.i].sizeThatFits(ProposedViewSize(width: large(max(0, lc)), height: fh)) }
            let t = sub[c.i].sizeThatFits(ProposedViewSize(width: nil, height: fh))
            let voulue = large(min(t.width, lc))
            return voulue != t.width ? sub[c.i].sizeThatFits(ProposedViewSize(width: voulue, height: fh)) : t
        }
        for k in hauteurs.indices {
            let p = piste(k) ?? PisteHumalis()
            if let m = p.m?.en(h, x) { hauteurs[k] = m; continue }
            // Une part ne descend pas sous son contenu, sauf « minmax(0, 1fr) » ou un contenu qui défile ou se coupe.
            let part = p.fr != nil && h != nil
            if part, let mi = p.mi { hauteurs[k] = max(0, mi.en(h, x) ?? 0); continue }
            hauteurs[k] = max(p.mi?.en(h, x) ?? 0, cases.filter { $0.l == k && $0.nl == 1 }.map { c in
                let m = marges(c.t, w)
                if part, c.t?.oh == true || c.t?.sc == true || c.t?.sx == true || c.t?.hm != nil { return max(0, c.t?.hm?.en(h, x) ?? 0) + m[0] + m[2] }
                return tailleItem(c, max(0, largeurCase(c) - m[1] - m[3]), largeurCase(c)).height + m[0] + m[2]
            }.max() ?? 0)
        }
        let ecartsL = CGFloat(max(0, hauteurs.count - 1)) * ecartL
        if let h {
            let frs = hauteurs.indices.filter { $0 < definies.count && definies[$0].fr != nil }
            let totalFrL = frs.reduce(0) { $0 + (definies[$1].fr ?? 0) }
            let libre = h - ecartsL - hauteurs.reduce(0, +)
            if totalFrL > 0 {
                let parts = hauteurs.indices.map { frs.contains($0) ? definies[$0].fr ?? 0 : 0 }
                hauteurs = pistesBorneesHumalis(bases: hauteurs.indices.map { parts[$0] == 0 ? hauteurs[$0] : 0 }, maxis: hauteurs.map { _ in nil }, parts: parts, planchers: hauteurs.indices.map { parts[$0] == 0 ? 0 : hauteurs[$0] }, place: h - ecartsL)
            } else if libre > 0, (s.ac ?? "x") == "x" {
                let autos = hauteurs.indices.filter { piste($0)?.m == nil }
                if !autos.isEmpty { for k in autos { hauteurs[k] += libre / CGFloat(autos.count) } }
            }
        }
        func position(_ tab: [CGFloat], _ e: CGFloat, _ k: Int) -> CGFloat { tab[0..<k].reduce(0, +) + CGFloat(k) * e }
        // « justify-content », « align-content » : la grille entière dans la place qui reste.
        func decalage(_ sens: String?, _ reste: CGFloat) -> CGFloat { sens == "c" ? reste / 2 : sens == "e" ? reste : 0 }
        let dx = w.map { decalage(s.jc, $0 - ecartsC - largeurs.reduce(0, +)) } ?? 0
        let dy = h.map { decalage(s.ac, $0 - ecartsL - hauteurs.reduce(0, +)) } ?? 0
        var places: [(Int, CGRect)] = []
        for c in cases {
            let lc = largeurCase(c)
            let hc = hauteurs[c.l..<(c.l + c.nl)].reduce(0, +) + CGFloat(c.nl - 1) * ecartL
            let m = marges(c.t, lc)
            let px = dx + position(largeurs, ecartC, c.c), py = dy + position(hauteurs, ecartL, c.l)
            let jS = (c.t?.js ?? s.ji ?? "x") == "x" && c.t?.lk != nil ? "s" : c.t?.js ?? s.ji ?? "x", aS = c.t?.as_ ?? ai
            let dispoL = max(0, lc - m[1] - m[3]), dispoH = max(0, hc - m[0] - m[2])
            let fw = c.t?.la?.en(lc, x), fh = c.t?.ha?.en(hc, x)
            var tw = fw ?? dispoL, th = fh ?? dispoH
            var sansStyle = c.t == nil
            if c.t?.d == "block", c.t?.fo == nil, c.t?.bd == nil, false { sansStyle = true }
            if (jS != "x" && fw == nil) || sansStyle {
                var t = sub[c.i].sizeThatFits(ProposedViewSize(width: nil, height: fh))
                if t.width > dispoL { t = sub[c.i].sizeThatFits(ProposedViewSize(width: dispoL, height: fh)) }
                tw = t.width
                if sansStyle && aS == "x" { th = t.height }
            }
            // Une largeur bornée s'applique aussi à un élément étiré : il reste alors au début de sa case.
            if fw == nil { tw = borne(tw, c.t?.lm, c.t?.lM, lc) }
            if aS != "x" && fh == nil { th = sub[c.i].sizeThatFits(ProposedViewSize(width: tw, height: nil)).height }
            var ox = px + m[3], oy = py + m[0]
            let jx = sansStyle && jS == "x" ? (aligne ?? "s") : jS
            switch jx { case "c": ox += (dispoL - tw) / 2; case "e": ox += dispoL - tw; default: break }
            switch aS { case "c": oy += (dispoH - th) / 2; case "e": oy += dispoH - th; default: break }
            // Des marges « auto » prennent la place libre de la case, avant l'alignement.
            if let ma = quatre(c.t) {
                if ma[3].auto || ma[1].auto { ox = px + m[3] + (ma[3].auto ? max(0, dispoL - tw) / (ma[1].auto ? 2 : 1) : 0) }
                if ma[0].auto || ma[2].auto { oy = py + m[0] + (ma[0].auto ? max(0, dispoH - th) / (ma[2].auto ? 2 : 1) : 0) }
            }
            places.append((c.i, CGRect(x: ox, y: oy, width: tw, height: th)))
        }
        let contenu = CGSize(width: w ?? (largeurs.reduce(0, +) + ecartsC), height: h ?? (hauteurs.reduce(0, +) + ecartsL))
        return Disposition(contenu: contenu, places: places)
    }

    /**
     * Sans « left » ni « right » (ou sans « top » ni « bottom »), un élément absolu garde la place qu'il aurait seul dans sa boîte :
     * alignée par une rangée, une colonne ou une grille ; sous le bloc d'avant dans le flot.
     */
    private func placeSeule(_ t: StyleHumalis, _ sub: Subviews, _ flot: [(Int, CGRect)], _ i: Int, _ r: CGRect, _ m: [CGFloat], _ taille: CGSize, _ cadre: CGRect) -> CGPoint {
        func poser(_ mot: String?, _ debut: CGFloat, _ place: CGFloat, _ long: CGFloat, _ avant: CGFloat, _ apres: CGFloat) -> CGFloat {
            switch mot {
            case "e": return debut + place - long - apres
            case "c", "a", "v": return debut + avant + (place - long - avant - apres) / 2
            default: return debut + avant
            }
        }
        // Dans une grille, sa case est tout le cadre, marges intérieures comprises.
        let r = s.d == "grid" ? cadre : r
        let x = { (mot: String?) in poser(mot, r.minX, r.width, taille.width, m[3], m[1]) }
        let y = { (mot: String?) in poser(mot, r.minY, r.height, taille.height, m[0], m[2]) }
        let enTravers = t.as_ ?? s.ai
        if s.d == "grid" { return CGPoint(x: x(t.js ?? s.ji), y: y(enTravers)) }
        if s.d == "flex" { return s.col == true ? CGPoint(x: x(enTravers), y: y(s.jc)) : CGPoint(x: x(s.jc), y: y(enTravers)) }
        let avant = flot.filter { $0.0 < i }.max { $0.0 < $1.0 }
        let sous = avant.flatMap { a in sub[a.0][CleItemHumalis.self].flatMap { $0.ix == true ? nil : a.1.maxY + marges($0, r.width)[2] } } ?? r.minY
        return CGPoint(x: r.minX + m[3], y: sous + m[0])
    }

    // ─── Placement absolu : par rapport à la boîte, marges intérieures comprises ───
    private func placerAbsolus(_ sub: Subviews, _ places: inout [(Int, CGRect)], _ taille: CGSize, _ bd: [CGFloat], _ dedans: CGRect) {
        let flot = places
        for i in sub.indices {
            guard let t = sub[i][CleItemHumalis.self], t.estAbsolu, t.d != "none" else { continue }
            // « position: fixed » : mesuré dans l'écran ; ColleHumalis l'y pose.
            let bw = t.fx == true ? x.vue.width : taille.width - bd[1] - bd[3], bh = t.fx == true ? x.vue.height : taille.height - bd[0] - bd[2]
            var g = t.le?.en(bw, x), d = t.ri?.en(bw, x), hh = t.to?.en(bh, x), b = t.bo?.en(bh, x)
            // « top: anchor(bottom) » : l'élément nommé, déjà placé dans cette boîte ; ses bords se mesurent depuis le même coin que les siens.
            let contre = t.fx == true ? nil : t.xa.flatMap { nom in flot.last { sub[$0.0][CleItemHumalis.self]?.nx == nom }?.1.offsetBy(dx: -bd[3], dy: -bd[0]) }
            if let contre, let parts = t.xc {
                if let p = parts[0] { hh = contre.minY + p * contre.height + (hh ?? 0) }
                if let p = parts[1] { d = bw - contre.minX - p * contre.width + (d ?? 0) }
                if let p = parts[2] { b = bh - contre.minY - p * contre.height + (b ?? 0) }
                if let p = parts[3] { g = contre.minX + p * contre.width + (g ?? 0) }
            }
            let m = marges(t, bw), miniL = t.selonLAncre("lm", t.lm, bw, x, contre?.size), miniH = t.selonLAncre("hm", t.hm, bh, x, contre?.size)
            var tw = t.selonLAncre("la", t.la, bw, x, contre?.size), th = t.selonLAncre("ha", t.ha, bh, x, contre?.size)
            // Les marges « auto » d'un élément tenu des deux côtés se partagent la place : il est centré.
            let auto = { (c: Int) in t.ma?[c].auto == true }
            let centreL = (tw != nil || t.lk != nil) && g != nil && d != nil && auto(3) && auto(1)
            let centreH = th != nil && hh != nil && b != nil && auto(0) && auto(2)
            if tw == nil, t.lk == nil, let g, let d { tw = max(0, bw - g - d - m[1] - m[3]) }
            if th == nil, let hh, let b { th = max(0, bh - hh - b - m[0] - m[2]) }
            if let v = tw { tw = max(borne(v, nil, t.lM, bw), miniL ?? 0) }
            if let v = th { th = max(borne(v, nil, t.hM, bh), miniH ?? 0) }
            var mesure = sub[i].sizeThatFits(ProposedViewSize(width: tw, height: th))
            // Rétrécie à son contenu, comme un navigateur, dans la place qui reste : arrondie au point supérieur, le texte ne se coupe pas.
            if tw == nil {
                let reste = max(0, bw - (g ?? 0) - (d ?? 0) - m[1] - m[3])
                // Un texte qui ne va pas à la ligne ne descend pas sous sa largeur : il dépasse, il ne disparaît pas.
                if mesure.width > reste, t.nw != true { mesure = sub[i].sizeThatFits(ProposedViewSize(width: reste, height: th)) }
                let bornee = max(borne(mesure.width, nil, t.lM, bw), miniL ?? 0)
                if bornee != mesure.width { mesure = sub[i].sizeThatFits(ProposedViewSize(width: bornee, height: th)) }
            }
            let w = tw ?? ceil(mesure.width - 0.001), h = th ?? max(mesure.height, miniH ?? 0)
            let seule = placeSeule(t, sub, flot, i, dedans, m, CGSize(width: w, height: h), CGRect(x: bd[3], y: bd[0], width: taille.width - bd[1] - bd[3], height: taille.height - bd[0] - bd[2]))
            let ox = centreL ? g! + (bw - g! - d! - w) / 2 + bd[3] : g.map { $0 + m[3] + bd[3] } ?? d.map { bw - $0 - w - m[1] + bd[3] } ?? seule.x
            let oy = centreH ? hh! + (bh - hh! - b! - h) / 2 + bd[0] : hh.map { $0 + m[0] + bd[0] } ?? b.map { bh - $0 - h - m[2] + bd[0] } ?? seule.y
            places.append((i, CGRect(x: ox, y: oy, width: w, height: h)))
        }
    }
}

struct PolygoneHumalis: Shape {
    let points: [[MesureHumalis]]
    let x: ContexteDessin
    func path(in r: CGRect) -> Path {
        var p = Path()
        for (i, pt) in points.enumerated() {
            let c = CGPoint(x: pt[0].en(r.width, x) ?? 0, y: pt[1].en(r.height, x) ?? 0)
            if i == 0 { p.move(to: c) } else { p.addLine(to: c) }
        }
        p.closeSubpath()
        return p
    }
}

struct DegradeJSON: Codable {
    struct Arret: Codable { var p: Double; var c: [Double] }
    var de: [Double]; var a: [Double]; var arrets: [Arret]
}
/** Un dégradé radial, en proportions de la forme. */
struct RadialJSON: Codable { var cx: Double; var cy: Double; var r: Double; var fx: Double?; var fy: Double?; var arrets: [DegradeJSON.Arret] }
/** Les @keyframes d'un tracé : durée et délai en secondes, boucles (0 : sans fin), images de 0 à 1. */
struct AnimJSON: Codable {
    struct Image: Codable { var p: Double; var decalage: Double?; var opacite: Double?; var echelle: [Double]?; var rotation: Double?; var translation: [Double]?; var courbe: [Double]? }
    var duree: Double; var delai: Double?; var boucles: Double; var sens: String?; var courbe: [Double]?; var origine: [Double]?; var images: [Image]
}
struct TraceJSON: Codable {
    struct R: Codable { var opacite: Double; var couleur: [Double]?; var degrade: DegradeJSON?; var radial: RadialJSON? }
    struct E: Codable { var epaisseur: Double; var opacite: Double; var couleur: [Double]?; var fixe: Bool?; var tirets: [Double]?; var decalage: Double?; var bout: String?; var jointure: String? }
    var commandes: String
    var valeurs: [Double]
    var remplissage: R?
    var trait: E?
    var op: Double?
    var flou: Double?
    struct Coupe: Codable { var commandes: String; var valeurs: [Double] }
    var coupes: [Coupe]?
    var echelle: [Double]?
    var rotation: Double?
    var translation: [Double]?
    var anim: AnimJSON?
}
struct IconeJSON: Codable { var largeur: Double; var hauteur: Double; var traces: [TraceJSON]; var cadrage: String?; var alignement: [Double]?; var reduit: [TraceJSON]? }

/** Une courbe de temps CSS (cubic-bezier) : la part du chemin parcourue à la part u du temps. */
nonisolated func courbeHumalis(_ c: [Double]?, _ u: Double) -> Double {
    guard let c, c.count == 4 else { return u }
    let (x1, y1, x2, y2) = (c[0], c[1], c[2], c[3])
    func bx(_ t: Double) -> Double { 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t }
    func by(_ t: Double) -> Double { 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t }
    var a = 0.0, b = 1.0, t = u
    for _ in 0..<30 { t = (a + b) / 2; if bx(t) < u { a = t } else { b = t } }
    return by(t)
}

/** Ce qui change dans un tracé animé, à un instant : le décalage des tirets, l'opacité, la transformation. */
struct EtatTraceHumalis { var decalage: Double?; var op: Double; var forme: CGAffineTransform? }

extension TraceJSON {
    private func matrice(_ s: [Double], _ r: Double, _ d: [Double], _ o: [Double]) -> CGAffineTransform {
        CGAffineTransform(translationX: o[0], y: o[1]).translatedBy(x: d[0], y: d[1]).rotated(by: r * .pi / 180).scaledBy(x: s[0], y: s[1]).translatedBy(x: -o[0], y: -o[1])
    }

    /** Ses valeurs à l'instant t (secondes depuis l'apparition), comme un navigateur joue ses @keyframes ; sans t : au repos. */
    func etat(_ t: Double?) -> EtatTraceHumalis {
        let o = anim?.origine ?? [0, 0]
        let base = (echelle ?? [1, 1], rotation ?? 0, translation ?? [0, 0])
        let fixe = echelle != nil || rotation != nil || translation != nil ? matrice(base.0, base.1, base.2, o) : nil
        var e = EtatTraceHumalis(decalage: trait?.decalage, op: op ?? 1, forme: fixe)
        guard let a = anim, let t, a.duree > 0 else { return e }
        let x = (t - (a.delai ?? 0)) / a.duree
        // Avant son délai, ou ses boucles finies : la valeur de repos (« animation-fill-mode: none »).
        if x < 0 || (a.boucles > 0 && x >= a.boucles) { return e }
        let tour = floor(x)
        var p = x - tour
        let impair = Int(tour) % 2 == 1
        if a.sens == "reverse" || (a.sens == "alternate" && impair) || (a.sens == "alternate-reverse" && !impair) { p = 1 - p }
        func valeur<T>(_ lire: (AnimJSON.Image) -> T?, _ repos: T, _ melange: (T, T, Double) -> T) -> T {
            var images = a.images.compactMap { im in lire(im).map { (im.p, $0, im.courbe ?? a.courbe) } }
            if images.isEmpty { return repos }
            if images[0].0 > 0 { images.insert((0, repos, a.courbe), at: 0) }
            if images[images.count - 1].0 < 1 { images.append((1, repos, a.courbe)) }
            var i = 0
            while i + 2 < images.count && p >= images[i + 1].0 { i += 1 }
            let (p0, v0, c) = images[i], (p1, v1, _) = images[i + 1]
            let u = p1 > p0 ? min(1, max(0, (p - p0) / (p1 - p0))) : 1
            return melange(v0, v1, courbeHumalis(c, u))
        }
        let ligne = { (a: Double, b: Double, u: Double) in a + (b - a) * u }
        if trait?.decalage != nil || a.images.contains(where: { $0.decalage != nil }) { e.decalage = valeur({ $0.decalage }, trait?.decalage ?? 0, ligne) }
        e.op = valeur({ $0.opacite }, op ?? 1, ligne)
        if a.images.contains(where: { $0.echelle != nil }) {
            let v = valeur({ im in im.echelle.map { ($0, im.rotation ?? 0, im.translation ?? [0, 0]) } }, base) { a, b, u in
                ([ligne(a.0[0], b.0[0], u), ligne(a.0[1], b.0[1], u)], ligne(a.1, b.1, u), [ligne(a.2[0], b.2[0], u), ligne(a.2[1], b.2[1], u)])
            }
            e.forme = matrice(v.0, v.1, v.2, o)
        }
        return e
    }
}

private func chemin(_ t: TraceJSON, _ e: CGFloat, _ ey: CGFloat? = nil) -> Path { cheminDeHumalis(t.commandes, t.valeurs, e, ey) }
private func cheminDeHumalis(_ commandes: String, _ valeurs: [Double], _ e: CGFloat, _ ey: CGFloat? = nil) -> Path {
    var p = Path(), i = 0
    func pt() -> CGPoint { defer { i += 2 }; return CGPoint(x: valeurs[i] * e, y: valeurs[i + 1] * (ey ?? e)) }
    for c in commandes {
        switch c {
        case "M": p.move(to: pt())
        case "L": p.addLine(to: pt())
        case "C": let a = pt(), b = pt(), f = pt(); p.addCurve(to: f, control1: a, control2: b)
        default: p.closeSubpath()
        }
    }
    return p
}

/** Où un dessin se pose dans sa boîte, comme « preserveAspectRatio » : tout voir (meet), couvrir (slice) ou étirer (none), rangé selon « xMidYMax ». */
struct PlaceIconeHumalis {
    let ex: CGFloat, ey: CGFloat, dx: CGFloat, dy: CGFloat
    let etire: Bool

    init(_ icone: IconeJSON, _ taille: CGSize) {
        let x = taille.width / icone.largeur, y = taille.height / icone.hauteur
        etire = icone.cadrage == "etire"
        let e = icone.cadrage == "couvre" ? max(x, y) : min(x, y)
        ex = etire ? x : e
        ey = etire ? y : e
        let al = icone.alignement ?? [0.5, 0.5]
        dx = etire ? 0 : (taille.width - icone.largeur * e) * al[0]
        dy = etire ? 0 : (taille.height - icone.hauteur * e) * al[1]
    }
    /** L'échelle d'une épaisseur ou d'un flou. */
    var trait: CGFloat { min(ex, ey) }
    /** Des unités du dessin aux points de la boîte. */
    var transformation: CGAffineTransform { CGAffineTransform(a: ex, b: 0, c: 0, d: ey, tx: dx, ty: dy) }
}

extension TraceJSON {
    /** Son trait, avec ses tirets : les bouts et les angles du SVG ; sans eux, arrondis (le dessin des icônes de Humalis). */
    func style(_ s: E, _ place: PlaceIconeHumalis, _ decalage: Double?) -> StrokeStyle {
        let k = s.fixe == true ? 1 : place.trait
        let bout: CGLineCap = s.bout == "butt" ? .butt : s.bout == "square" ? .square : .round
        let angle: CGLineJoin = s.jointure == "miter" ? .miter : s.jointure == "bevel" ? .bevel : .round
        return StrokeStyle(lineWidth: s.epaisseur * k, lineCap: bout, lineJoin: angle, dash: (s.tirets ?? []).map { $0 * k }, dashPhase: (decalage ?? 0) * k)
    }

    /** Le dessine, déjà placé dans sa boîte. */
    func peindre(_ ctx: GraphicsContext, _ place: PlaceIconeHumalis, _ encre: GraphicsContext.Shading, _ etat: EtatTraceHumalis, sansTrait: Bool = false) {
        if etat.op <= 0 { return }
        var p = chemin(self, 1)
        if let forme = etat.forme { p = p.applying(forme) }
        p = p.applying(place.transformation)
        var g = ctx
        for c in coupes ?? [] { g.clip(to: cheminDeHumalis(c.commandes, c.valeurs, 1).applying(place.transformation)) }
        g.opacity = etat.op
        if let flou { g.addFilter(.blur(radius: flou * place.trait)) }
        if let r = remplissage {
            var c = g; c.opacity = etat.op * r.opacite
            // Les proportions d'un dégradé se lisent dans la boîte de la forme.
            let b = p.boundingRect
            if let d = r.radial {
                let arrets = d.arrets.map { Gradient.Stop(color: $0.c.couleurHumalis, location: $0.p) }
                c.fill(p, with: .radialGradient(Gradient(stops: arrets), center: CGPoint(x: b.minX + d.cx * b.width, y: b.minY + d.cy * b.height), startRadius: 0, endRadius: d.r * (b.width + b.height) / 2))
            } else if let g = r.degrade {
                let arrets = g.arrets.map { Gradient.Stop(color: $0.c.couleurHumalis, location: $0.p) }
                c.fill(p, with: .linearGradient(Gradient(stops: arrets), startPoint: CGPoint(x: b.minX + g.de[0] * b.width, y: b.minY + g.de[1] * b.height), endPoint: CGPoint(x: b.minX + g.a[0] * b.width, y: b.minY + g.a[1] * b.height)))
            } else {
                c.fill(p, with: r.couleur.map { .color($0.couleurHumalis) } ?? encre)
            }
        }
        if let s = trait, !sansTrait {
            var c = g; c.opacity = etat.op * s.opacite
            c.stroke(p, with: s.couleur.map { .color($0.couleurHumalis) } ?? encre, style: style(s, place, etat.decalage))
        }
    }

    private var bougeSesTirets: Bool { anim?.images.contains { $0.decalage != nil } ?? false }
    private var bougeSaForme: Bool { anim?.images.contains { $0.echelle != nil } ?? false }

    /**
     * Le système peut-il l'animer seul (Core Animation) ? Pas quand sa couleur est celle du texte autour, inconnue d'un
     * calque, ni dans deux cas rares : un trait d'épaisseur fixe qui grossit, des tirets floutés qui se déplacent aussi.
     */
    func animableParLeSysteme(_ couleur: Color?) -> Bool {
        let sansCouleur = (remplissage.map { $0.couleur == nil && $0.degrade == nil && $0.radial == nil } ?? false) || (trait.map { $0.couleur == nil } ?? false)
        if sansCouleur && couleur == nil { return false }
        if bougeSaForme && trait?.fixe == true { return false }
        return coupes == nil && !(bougeSesTirets && flou != nil && etat(nil).forme != nil || bougeSesTirets && flou != nil && bougeSaForme)
    }

    /** Son calque, au repos, puis son animation : le système la joue seul, l'app ne redessine rien. */
    @MainActor func calque(_ place: PlaceIconeHumalis, _ taille: CGSize, _ pixels: CGFloat, _ couleur: Color?, _ debut: CFTimeInterval) -> CALayer {
        let boite = CALayer()
        boite.anchorPoint = .zero
        boite.frame = CGRect(origin: .zero, size: taille)
        let repos = etat(nil)
        let encre: GraphicsContext.Shading = couleur.map { .color($0) } ?? .foreground
        let tirets = bougeSesTirets && trait != nil
        // Ce qui ne change pas de forme (remplissage, flou, trait immobile) : une image, dessinée une seule fois.
        if remplissage != nil || !tirets {
            let marge = 3 * (flou ?? 0) * place.trait + (trait?.epaisseur ?? 0) * max(place.trait, 1) + 2
            let cadre = chemin(self, 1).applying(place.transformation).boundingRect.insetBy(dx: -marge, dy: -marge).integral
            let grossi = max(1, (anim?.images ?? []).compactMap { $0.echelle?.map(abs).max() }.max() ?? 1)
            // Assez de points pour sa plus grande taille, sans dépasser 2 048 de côté.
            let finesse = min(pixels * min(grossi, 3), 2048 / max(cadre.width, cadre.height, 1))
            var plein = repos
            plein.op = 1
            plein.forme = nil
            let rendu = ImageRenderer(content: Canvas { ctx, _ in
                var c = ctx
                c.translateBy(x: -cadre.minX, y: -cadre.minY)
                self.peindre(c, place, encre, plein, sansTrait: tirets)
            }.frame(width: cadre.width, height: cadre.height))
            rendu.scale = finesse
            let image = CALayer()
            image.frame = cadre
            image.contentsScale = finesse
            image.contents = rendu.cgImage
            boite.addSublayer(image)
        }
        if tirets, let s = trait {
            let forme = CAShapeLayer()
            let st = style(s, place, repos.decalage)
            forme.frame = boite.bounds
            forme.fillColor = nil
            forme.lineWidth = st.lineWidth
            forme.lineCap = s.bout == "butt" ? .butt : s.bout == "square" ? .square : .round
            forme.lineJoin = s.jointure == "miter" ? .miter : s.jointure == "bevel" ? .bevel : .round
            forme.lineDashPattern = st.dash.map { NSNumber(value: Double($0)) }
            forme.lineDashPhase = st.dashPhase
            let encreTrait = CouleurSystemeHumalis(s.couleur?.couleurHumalis ?? couleur ?? .black).cgColor
            var p = chemin(self, 1).applying(place.transformation)
            if let flou {
                // Un trait flouté : seule l'ombre du trait se voit, le trait lui-même est posé à côté de la boîte.
                let ecart = taille.width * 2 + 200
                p = p.applying(CGAffineTransform(translationX: -ecart, y: 0))
                forme.strokeColor = encreTrait.copy(alpha: 1)
                forme.shadowColor = encreTrait.copy(alpha: 1)
                forme.shadowOpacity = Float(s.opacite * encreTrait.alpha)
                forme.shadowRadius = flou * place.trait
                forme.shadowOffset = CGSize(width: ecart, height: 0)
            } else {
                forme.strokeColor = encreTrait.copy(alpha: encreTrait.alpha * s.opacite)
            }
            forme.path = p.cgPath
            boite.addSublayer(forme)
            animer(forme, "lineDashPhase", debut) { ($0.decalage ?? 0) * (s.fixe == true ? 1 : place.trait) }
        }
        let v = place.transformation
        func deplacement(_ e: EtatTraceHumalis) -> CATransform3D { CATransform3DMakeAffineTransform(e.forme.map { v.inverted().concatenating($0).concatenating(v) } ?? .identity) }
        boite.opacity = Float(repos.op)
        boite.transform = deplacement(repos)
        if anim?.images.contains(where: { $0.opacite != nil }) ?? false { animer(boite, "opacity", debut) { $0.op } }
        if bougeSaForme { animer(boite, "transform", debut) { NSValue(caTransform3D: deplacement($0)) } }
        return boite
    }

    /** Joue une propriété comme ses @keyframes : les valeurs d'un tour, relevées soixante fois par seconde (600 au plus). */
    private func animer(_ calque: CALayer, _ cle: String, _ debut: CFTimeInterval, _ lire: (EtatTraceHumalis) -> Any) {
        guard let a = anim, a.duree > 0 else { return }
        let tour = a.duree * (a.sens?.hasPrefix("alternate") == true ? 2 : 1), delai = a.delai ?? 0
        let n = max(2, min(600, Int((tour * 60).rounded(.up))))
        let k = CAKeyframeAnimation(keyPath: cle)
        // La dernière valeur se lit juste avant la fin du tour : à la fin exacte, le tour suivant a déjà commencé.
        k.values = (0...n).map { lire(etat(delai + tour * (Double($0) / Double(n)) - ($0 == n ? 1e-7 : 0))) }
        k.duration = tour
        k.repeatCount = a.boucles > 0 ? Float(a.boucles * a.duree / tour) : .infinity
        k.beginTime = debut + delai
        // Gardée quand l'app passe à l'arrière-plan ; ses boucles finies, le calque montre ses valeurs de repos.
        k.isRemovedOnCompletion = false
        calque.add(k, forKey: cle)
    }
}

#if os(macOS)
private typealias CouleurSystemeHumalis = NSColor
private typealias VueSystemeHumalis = NSView
#else
private typealias CouleurSystemeHumalis = UIColor
private typealias VueSystemeHumalis = UIView
#endif

/** Des tracés animés, un calque chacun. Rien n'est redessiné tant que la taille et le dessin ne changent pas. */
private final class VueTracesAnimes: VueSystemeHumalis {
    var icone: IconeJSON?
    var traces: [TraceJSON] = []
    var couleur: Color?
    var debut = Date()
    var pixels: CGFloat = 2
    private var posee = CGSize.zero
    private var calques: [CALayer] = []

    func reposer() { posee = .zero; poser() }

    private func poser() {
        guard let icone, window != nil, bounds.width > 0, bounds.height > 0 else { return }
        if bounds.size == posee && !calques.isEmpty { return }
        posee = bounds.size
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        calques.forEach { $0.removeFromSuperlayer() }
        let place = PlaceIconeHumalis(icone, bounds.size)
        // Tous les tracés d'un dessin partent du même instant, celui de son apparition.
        let origine = CACurrentMediaTime() - Date().timeIntervalSince(debut)
        calques = traces.map { $0.calque(place, bounds.size, pixels, couleur, origine) }
#if os(macOS)
        calques.forEach { layer?.addSublayer($0) }
        layer?.masksToBounds = true
#else
        calques.forEach { layer.addSublayer($0) }
        layer.masksToBounds = true
#endif
        CATransaction.commit()
    }

#if os(macOS)
    override var isFlipped: Bool { true }
    override func layout() { super.layout(); poser() }
    override func viewDidMoveToWindow() { super.viewDidMoveToWindow(); reposer() }
    override func hitTest(_ point: NSPoint) -> NSView? { nil }
#else
    override func layoutSubviews() { super.layoutSubviews(); poser() }
    override func didMoveToWindow() { super.didMoveToWindow(); reposer() }
#endif
}

private struct TracesAnimesHumalis {
    let icone: IconeJSON
    let traces: [TraceJSON]
    let couleur: Color?
    let debut: Date

    @MainActor func creer(_ pixels: CGFloat) -> VueTracesAnimes {
        let v = VueTracesAnimes(frame: .zero)
        v.icone = icone; v.traces = traces; v.couleur = couleur; v.debut = debut; v.pixels = pixels
#if os(macOS)
        v.wantsLayer = true
#else
        v.isUserInteractionEnabled = false
#endif
        return v
    }
    @MainActor func suivre(_ v: VueTracesAnimes, _ pixels: CGFloat) {
        if v.couleur == couleur && v.pixels == pixels { return }
        v.couleur = couleur; v.pixels = pixels
        v.reposer()
    }
}
#if os(macOS)
extension TracesAnimesHumalis: NSViewRepresentable {
    func makeNSView(context: Context) -> VueTracesAnimes { creer(context.environment.displayScale) }
    func updateNSView(_ v: VueTracesAnimes, context: Context) { suivre(v, context.environment.displayScale) }
}
#else
extension TracesAnimesHumalis: UIViewRepresentable {
    func makeUIView(context: Context) -> VueTracesAnimes { creer(context.environment.displayScale) }
    func updateUIView(_ v: VueTracesAnimes, context: Context) { suivre(v, context.environment.displayScale) }
}
#endif

/**
 * Une icône tracée : elle suit la couleur du texte, ou celle qu'on lui donne. Ses @keyframes se jouent à l'écran ; quand
 * la personne demande moins d'animations, ce sont les tracés de « prefers-reduced-motion: reduce » qui sont dessinés.
 * Les tracés immobiles sont dessinés une fois ; les autres sont confiés au système, qui les anime sans réveiller l'app.
 */
struct IconeTraceeHumalis: View {
    let icone: IconeJSON
    var couleur: Color?
    @Environment(\.accessibilityReduceMotion) private var moinsDAnimations
    @Environment(\.scenePhase) private var phase
    @State private var debut = Date()

    var body: some View {
        let traces = moinsDAnimations ? (icone.reduit ?? icone.traces) : icone.traces
        if moinsDAnimations || !traces.contains(where: { $0.anim != nil }) {
            dessin(traces, nil)
        } else if traces.allSatisfy({ $0.anim == nil || $0.animableParLeSysteme(couleur) }) {
            ZStack {
                Color.clear
                ForEach(Array(couches(traces).enumerated()), id: \.offset) { _, couche in
                    if couche[0].anim == nil { dessin(couche, nil) }
                    else { TracesAnimesHumalis(icone: icone, traces: couche, couleur: couleur, debut: debut) }
                }
            }
        } else {
            // Ce que le système ne sait pas animer seul : trente images par seconde, et rien quand l'app n'est pas active.
            TimelineView(.animation(minimumInterval: 1 / 30, paused: phase == .background)) { temps in dessin(traces, temps.date.timeIntervalSince(debut)) }
        }
    }

    /** Les tracés, dans leur ordre, groupés en couches immobiles et couches animées. */
    private func couches(_ traces: [TraceJSON]) -> [[TraceJSON]] {
        var r: [[TraceJSON]] = []
        for t in traces {
            if let d = r.last, (d[0].anim == nil) == (t.anim == nil) { r[r.count - 1].append(t) } else { r.append([t]) }
        }
        return r
    }

    private func dessin(_ traces: [TraceJSON], _ instant: Double?) -> some View {
        Canvas { ctx, taille in
            let place = PlaceIconeHumalis(icone, taille)
            let encre: GraphicsContext.Shading = couleur.map { .color($0) } ?? .foreground
            for t in traces { t.peindre(ctx, place, encre, t.etat(instant)) }
        }
    }
}

struct IconeDessineeHumalis: View {
    let nom: String
    var body: some View {
        if let i = IconesDessinees.table[nom] { IconeTraceeHumalis(icone: i) }
    }
}

/** Entre le bord d'une boîte et son contenu : dehors, ses coins ; dedans, ces coins moins l'épaisseur de chaque côté. */
private struct AnneauHumalis: Shape {
    let coins: [CGFloat], bords: [CGFloat]
    /** Le dedans seul, sans l'anneau : là où « overflow: hidden » coupe. */
    var dedansSeul = false
    func path(in r: CGRect) -> Path {
        var p = Path()
        // Des coins trop grands se réduisent ensemble, comme dans un navigateur.
        let part = { (a: CGFloat, b: CGFloat, cote: CGFloat) in a + b > cote && a + b > 0 ? cote / (a + b) : 1 }
        let k = min(part(coins[0], coins[1], r.width), part(coins[3], coins[2], r.width), part(coins[0], coins[3], r.height), part(coins[1], coins[2], r.height))
        let cotes = [(3, 0), (1, 0), (1, 2), (3, 2)]
        // Entre deux côtés sans bord, le dehors et le dedans se confondent : un coin droit n'y laisse pas de filet.
        let c = coins.enumerated().map { i, v in dedansSeul || bords[cotes[i].0] > 0 || bords[cotes[i].1] > 0 ? max(0, v * k) : 0 }
        if !dedansSeul { tour(&p, r, c.map { CGSize(width: $0, height: $0) }) }
        let dedans = CGRect(x: r.minX + bords[3], y: r.minY + bords[0], width: max(0, r.width - bords[1] - bords[3]), height: max(0, r.height - bords[0] - bords[2]))
        tour(&p, dedans, cotes.enumerated().map { i, b in CGSize(width: max(0, c[i] - bords[b.0]), height: max(0, c[i] - bords[b.1])) })
        return p
    }
    private func tour(_ p: inout Path, _ r: CGRect, _ c: [CGSize]) {
        let q: CGFloat = 0.44771525
        p.move(to: CGPoint(x: r.minX + c[0].width, y: r.minY))
        p.addLine(to: CGPoint(x: r.maxX - c[1].width, y: r.minY))
        p.addCurve(to: CGPoint(x: r.maxX, y: r.minY + c[1].height), control1: CGPoint(x: r.maxX - c[1].width * q, y: r.minY), control2: CGPoint(x: r.maxX, y: r.minY + c[1].height * q))
        p.addLine(to: CGPoint(x: r.maxX, y: r.maxY - c[2].height))
        p.addCurve(to: CGPoint(x: r.maxX - c[2].width, y: r.maxY), control1: CGPoint(x: r.maxX, y: r.maxY - c[2].height * q), control2: CGPoint(x: r.maxX - c[2].width * q, y: r.maxY))
        p.addLine(to: CGPoint(x: r.minX + c[3].width, y: r.maxY))
        p.addCurve(to: CGPoint(x: r.minX, y: r.maxY - c[3].height), control1: CGPoint(x: r.minX + c[3].width * q, y: r.maxY), control2: CGPoint(x: r.minX, y: r.maxY - c[3].height * q))
        p.addLine(to: CGPoint(x: r.minX, y: r.minY + c[0].height))
        p.addCurve(to: CGPoint(x: r.minX + c[0].width, y: r.minY), control1: CGPoint(x: r.minX, y: r.minY + c[0].height * q), control2: CGPoint(x: r.minX + c[0].width * q, y: r.minY))
        p.closeSubpath()
    }
}

/** La part d'un côté : du bord de la boîte jusqu'à son milieu, coupée dans chaque coin selon l'épaisseur des deux côtés. */
private func coteHumalis(_ i: Int, _ r: CGRect, _ e: [CGFloat]) -> Path {
    let coins = [CGPoint(x: r.minX, y: r.minY), CGPoint(x: r.maxX, y: r.minY), CGPoint(x: r.maxX, y: r.maxY), CGPoint(x: r.minX, y: r.maxY)]
    func dedans(_ n: Int) -> CGPoint {
        let l = n == 0 || n == 3 ? e[3] : -e[1], h = n < 2 ? e[0] : -e[2]
        let k = min(l == 0 ? .infinity : r.width / 2 / abs(l), h == 0 ? .infinity : r.height / 2 / abs(h))
        return k.isFinite ? CGPoint(x: coins[n].x + l * k, y: coins[n].y + h * k) : coins[n]
    }
    let j = (i + 1) % 4
    return Path { $0.addLines([coins[i], coins[j], dedans(j), dedans(i)]); $0.closeSubpath() }
}

/** Le fond, les bordures et les ombres d'une boîte, dessinés comme un navigateur. */
/** « -apple-visual-effect: -apple-system-glass-material » : le Liquid Glass du système, dans les coins du CSS. Avant la version 26, rien. */
private struct VerreHumalis: ViewModifier {
    let sorte: Int?
    /** Le verre n'est là que dans un « @media » : sans lui, un verre qui ne montre rien garde la même forme de vue. */
    let stable: Bool
    let forme: UnevenRoundedRectangle
    func body(content: Content) -> some View {
        if stable, #available(iOS 26.0, macOS 26.0, *) {
            content.glassEffect(sorte == nil ? .identity : sorte == 1 ? .regular.interactive() : .regular, in: forme)
        } else if let sorte, #available(iOS 26.0, macOS 26.0, *) {
            content.glassEffect(sorte == 1 ? .regular.interactive() : .regular, in: forme)
        } else {
            content
        }
    }
}

struct DecorHumalis: View {
    let s: StyleHumalis
    let x: ContexteDessin
    var masqueCapture: MasqueCaptureFlouHumalis? = nil
    @Environment(\.displayScale) private var pixels

    private func forme(_ r: CGFloat = 0) -> UnevenRoundedRectangle {
        let a = (s.ar ?? [0, 0, 0, 0]).map { max(0, $0 * x.z - r) }
        return UnevenRoundedRectangle(topLeadingRadius: a[0], bottomLeadingRadius: a[3], bottomTrailingRadius: a[2], topTrailingRadius: a[1], style: .circular)
    }
    /** Comme un navigateur : une épaisseur tombe sur un pixel entier, jamais à zéro. */
    private func ep(_ v: CGFloat) -> CGFloat { max(1 / pixels, floor(v * x.z * pixels) / pixels) }

    var body: some View {
        ZStack {
            // « backdrop-filter » : ce qui est derrière la boîte, flouté au vrai rayon et filtré sous la couleur du fond.
            if s.bl != nil || s.bf != nil {
                let verre = FlouArriereHumalis(rayon: (s.bl ?? 0) * x.z, filtres: s.bf ?? [], z: x.z, masque: masqueCapture).clipShape(forme())
                // Avec « mask-image », le flou s'efface comme la couleur : sans cela, il s'arrêterait sur une ligne.
                if let mk = s.mk { verre.mask { Canvas { ctx, t in peindre(&ctx, t, mk) } } }
                else { verre }
            }
            ZStack {
                // Comme en CSS, la première ombre est au-dessus des autres : elle se peint en dernier.
                ForEach(Array((s.om ?? []).enumerated()).filter { $0.element.i != true }.reversed(), id: \.offset) { _, o in
                    forme().fill(o.c.couleurHumalis).padding(-o.e * x.z).shadow(color: o.c.couleurHumalis, radius: o.f * x.z / 2, x: o.x * x.z, y: o.y * x.z)
                        .mask(alignment: .center) { Rectangle().padding(-400).overlay { forme().blendMode(.destinationOut) }.compositingGroup() }
                }
            if s.bct == true {
                // « background-clip: text » : le fond ne remplit que les lettres, pas la boîte.
            } else if let ic = s.ic, ic < IconesDessinees.masques.count {
                let icone = IconesDessinees.masques[ic], teinte = (s.fo?.first?.c ?? s.c ?? [0, 0, 0, 1]).couleurHumalis
                if s.fi == nil, let place = s.fip {
                    // « mask-size: 16px 16px » : l'icône à sa taille, à sa place dans la boîte.
                    GeometryReader { g in
                        let r = place.cadre(CGSize(width: icone.largeur, height: icone.hauteur), dans: g.size, x)
                        IconeTraceeHumalis(icone: icone, couleur: teinte).frame(width: r.width, height: r.height).position(x: r.midX, y: r.midY)
                    }
                    .clipped()
                } else { IconeTraceeHumalis(icone: icone, couleur: teinte) }
            } else if let fo = s.fo, !fo.isEmpty {
                if fo.count == 1, s.mk == nil, let c = fo[0].c { forme().fill(c.couleurHumalis) }
                else if let i = fo.firstIndex(where: { $0.t != nil }), let tu = fo[i].t, tu.x.mx == nil, tu.x.mn == nil, tu.y.mx == nil, tu.y.mn == nil {
                    FondTuileAnimeHumalis(fo: fo, rang: i, pxX: tu.x.p ?? 0, partX: tu.x.c ?? 0, pxY: tu.y.p ?? 0, partY: tu.y.c ?? 0) { ctx, t, couches in dessiner(&ctx, t, couches) }.clipShape(forme())
                }
                else { Canvas { ctx, t in dessiner(&ctx, t, fo) }.clipShape(forme()) }
            }
            // Une image de fond SVG : par-dessus la couleur, sous le contenu, avec ses propres couleurs.
            if s.bct != true, let fi = s.fi, fi < IconesDessinees.masques.count {
                let icone = IconesDessinees.masques[fi]
                if let place = s.fip {
                    if let rp = place.rp {
                        MotifSvgAnimeHumalis(icone: icone, place: place, rp: rp, pxX: place.x.p ?? 0, partX: place.x.c ?? 0, pxY: place.y.p ?? 0, partY: place.y.c ?? 0, x: x, encre: (s.c ?? [0, 0, 0, 1]).couleurHumalis).clipShape(forme())
                    } else {
                        // « background-size » et « background-position » donnés : l'icône à sa taille, à sa place (« 0 50% / 22px 22px »).
                        GeometryReader { g in
                            let r = place.cadre(CGSize(width: icone.largeur, height: icone.hauteur), dans: g.size, x)
                            // L'élément change de place dans une boîte qui coupe (un menu qui se replie) : le système gardait le morceau visible d'avant.
                            IconeTraceeHumalis(icone: icone).frame(width: r.width, height: r.height).position(x: r.midX, y: r.midY).id([s.to, s.ri, s.bo, s.le])
                        }
                        .clipShape(forme())
                    }
                } else {
                    IconeTraceeHumalis(icone: icone).clipShape(forme())
                }
            }
            ForEach(Array((s.om ?? []).enumerated()).filter { $0.element.i == true }.reversed(), id: \.offset) { _, o in
                if o.f == 0, o.x == 0, o.y == 0 { forme().strokeBorder(o.c.couleurHumalis, lineWidth: o.e * x.z) }
                else { ombreDedans(o) }
            }
            bordures
            }
            .opacity(masqueCapture?.enCapture == true ? 0 : 1)
        }
    }

    /** « box-shadow: inset 0 4px 12px » : ce qui entoure la boîte, décalé et flou, vu seulement à l'intérieur. */
    private func ombreDedans(_ o: OmbreHumalis) -> some View {
        Canvas { ctx, t in
            let cadre = CGRect(origin: .zero, size: t), loin = (abs(o.x) + abs(o.y) + o.f * 2 + abs(o.e)) * x.z + 4
            ctx.clip(to: forme().path(in: cadre))
            var autour = Path(cadre.insetBy(dx: -loin, dy: -loin))
            autour.addPath(forme().inset(by: o.e * x.z).path(in: cadre).offsetBy(dx: o.x * x.z, dy: o.y * x.z))
            if o.f > 0 { ctx.addFilter(.blur(radius: o.f * x.z / 2)) }
            ctx.fill(autour, with: .color(o.c.couleurHumalis), style: FillStyle(eoFill: true))
        }
        .allowsHitTesting(false)
    }

    @ViewBuilder private var bordures: some View {
        if let bd = s.bd {
            if bd.allSatisfy({ $0 != nil && $0?.e == bd[0]?.e && $0?.c == bd[0]?.c }), let b = bd[0] {
                forme().strokeBorder(b.c.couleurHumalis, style: s.traitDeBord(ep(b.e)))
            } else if (s.ar ?? []).contains(where: { $0 > 0 }) {
                bordsArrondis(bd)
            } else {
                ZStack {
                    if let b = bd[0] { Rectangle().fill(b.c.couleurHumalis).frame(height: ep(b.e)).frame(maxHeight: .infinity, alignment: .top) }
                    if let b = bd[1] { Rectangle().fill(b.c.couleurHumalis).frame(width: ep(b.e)).frame(maxWidth: .infinity, alignment: .trailing) }
                    if let b = bd[2] { Rectangle().fill(b.c.couleurHumalis).frame(height: ep(b.e)).frame(maxHeight: .infinity, alignment: .bottom) }
                    if let b = bd[3] { Rectangle().fill(b.c.couleurHumalis).frame(width: ep(b.e)).frame(maxWidth: .infinity, alignment: .leading) }
                }
            }
        }
    }

    /** Des côtés différents autour de coins arrondis : l'anneau entre le bord et le contenu, chaque côté jusqu'au milieu de ses coins. */
    private func bordsArrondis(_ bd: [BordHumalis?]) -> some View {
        let e = bd.map { $0.map { ep($0.e) } ?? 0 }
        let couleurs = bd.compactMap { $0?.c }
        return GeometryReader { g in
            let r = CGRect(origin: .zero, size: g.size)
            let anneau = AnneauHumalis(coins: (s.ar ?? [0, 0, 0, 0]).map { $0 * x.z }, bords: e)
            if couleurs.allSatisfy({ $0 == couleurs.first }), let c = couleurs.first {
                anneau.fill(c.couleurHumalis, style: FillStyle(eoFill: true))
            } else {
                ForEach(0..<4, id: \.self) { i in
                    if let b = bd[i], e[i] > 0 { anneau.fill(b.c.couleurHumalis, style: FillStyle(eoFill: true)).clipShape(coteHumalis(i, r, e)) }
                }
            }
        }
    }

    /** Les arrêts sur cette longueur : une part, et des pixels. Un arrêt au-delà du bout allonge le dégradé : on le peint jusqu'à lui. */
    private func degrade(_ a: [ArretHumalis], _ longueur: CGFloat) -> (Gradient, CGFloat) {
        let places = a.map { max(0, $0.p * longueur + ($0.q ?? 0) * x.z) }
        let bout = max(0.1, longueur, places.max() ?? 0)
        return (Gradient(stops: zip(a, places).map { .init(color: $0.c.couleurHumalis, location: min(1, $1 / bout)) }), bout)
    }

    private func dessiner(_ ctx: inout GraphicsContext, _ t: CGSize, _ fo: [FondHumalis]) {
        let toute = Path(CGRect(origin: .zero, size: t))
        for f in fo {
            if let c = f.c { ctx.fill(toute, with: .color(c.couleurHumalis)) }
            else if let im = f.im, let photo = ImagesDuCss.lire(im.n) {
                let img = Image(photo, scale: 1, label: Text(verbatim: ""))
                let r = im.cadre(CGSize(width: photo.width, height: photo.height), dans: t, x)
                if im.rp != nil { peindreTuileDegradeHumalis(&ctx, t, r, im.rp) { c, ts in c.draw(img, in: CGRect(origin: .zero, size: ts)) } }
                else { ctx.draw(img, in: r) }
            }
            else if let tuile = f.t {
                peindreTuileDegradeHumalis(&ctx, t, tuile.cadre(t, x), tuile.rp) { c, ts in peindre(&c, ts, f) }
            } else { peindre(&ctx, t, f) }
        }
        // « mask-image » : ce qui est peint s'efface avec la transparence du dégradé.
        if let mk = s.mk {
            var c = ctx
            c.blendMode = .destinationIn
            peindre(&c, t, mk)
        }
    }

    private func peindre(_ ctx: inout GraphicsContext, _ t: CGSize, _ f: FondHumalis) {
        if peindreDegradeEtenduHumalis(&ctx, t, f, x.z) { return }
        if let l = f.l {
            let a = l.a * .pi / 180
            let long = abs(t.width * sin(a)) + abs(t.height * cos(a))
            let (couleurs, bout) = degrade(l.s, long)
            let c = CGPoint(x: t.width / 2 - sin(a) * long / 2, y: t.height / 2 + cos(a) * long / 2)
            ctx.fill(Path(CGRect(origin: .zero, size: t)), with: .linearGradient(couleurs, startPoint: c, endPoint: CGPoint(x: c.x + sin(a) * bout, y: c.y - cos(a) * bout)))
        } else if let r = f.r {
            var c = ctx
            let cx = t.width * r.x / 100 + (r.px ?? 0) * x.z, cy = t.height * r.y / 100 + (r.py ?? 0) * x.z
            var rx = max(0.1, t.width * r.rx / 100), ry = max(0.1, t.height * r.ry / 100)
            // Un cercle : le même rayon partout, jusqu'au coin le plus éloigné.
            if r.ci == true { rx = hypot(max(cx, t.width - cx), max(cy, t.height - cy)); ry = rx }
            c.translateBy(x: cx, y: cy)
            c.scaleBy(x: 1, y: ry / rx)
            let grand = CGRect(x: -cx - 10, y: (-cy - 10) * rx / ry, width: t.width + 20, height: (t.height + 20) * rx / ry)
            let (couleurs, bout) = degrade(r.s, rx)
            c.fill(Path(grand), with: .radialGradient(couleurs, center: .zero, startRadius: 0, endRadius: bout))
        }
    }
}

/** Le contenu d'une rangée qui défile : sa largeur naturelle, et au moins celle qui se voit (le fond d'une ligne va jusqu'au bord). */
private struct AuMoinsLaVueHumalis: Layout {
    var largeur: CGFloat?
    private func taille(_ p: ProposedViewSize, _ sub: Subviews) -> ProposedViewSize {
        ProposedViewSize(width: max(largeur ?? 0, sub.first?.sizeThatFits(ProposedViewSize(width: quiDefileHumalis, height: nil)).width ?? 0), height: p.height)
    }
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { subviews.first?.sizeThatFits(taille(proposal, subviews)) ?? .zero }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        subviews.first?.place(at: bounds.origin, anchor: .topLeading, proposal: ProposedViewSize(bounds.size))
    }
}

// ─── « scroll-snap-align » : une rangée qui défile s'ouvre sur l'élément accroché ───

/** Où la rangée se met pour montrer l'élément accroché, par son début, son milieu ou sa fin ; de plusieurs, le plus proche de la place actuelle. */
func placeAccrocheeHumalis(_ elements: [(x: CGFloat, l: CGFloat, par: String)], vue: CGFloat, tout: CGFloat, ici: CGFloat) -> CGFloat? {
    let places = elements.map { e -> CGFloat in
        let voulue = e.par == "c" ? e.x + e.l / 2 - vue / 2 : e.par == "e" ? e.x + e.l - vue : e.x
        return min(max(0, voulue), max(0, tout - vue))
    }
    return places.min { abs($0 - ici) < abs($1 - ici) }
}

/** Les éléments accrochés d'une rangée : leur place dans son contenu. */
@MainActor private final class RangeeAccrocheeHumalis: ObservableObject {
    struct Place: Equatable { var x: CGFloat, l: CGFloat, par: String }
    @Published var places: [UUID: Place] = [:]
}
/** Un élément qui s'accroche à sa rangée : il lui dit où il est. */
struct ParOuAccrocherHumalis: ViewModifier {
    let s: StyleHumalis
    @Environment(\.rangeeAccrocheeHumalis) private var rangee
    @State private var cle = UUID()
    @State private var cadre: CGRect?
    init(_ s: StyleHumalis) { self.s = s }
    private var place: RangeeAccrocheeHumalis.Place? { s.sa.flatMap { p in cadre.map { .init(x: $0.minX, l: $0.width, par: p) } } }
    func body(content: Content) -> some View {
        content
            .onGeometryChange(for: CGRect.self) { $0.frame(in: .named("rangeeAccrocheeHumalis")) } action: { cadre = $0 }
            .onChange(of: place, initial: true) { rangee?.places[cle] = place }
            .onDisappear { rangee?.places[cle] = nil }
            // Suivre sa place l'emballe, et sa rangée ne lirait plus son style : sa largeur, ses marges, « flex: none ».
            .layoutValue(key: CleItemHumalis.self, value: s)
    }
}
/** « anchor-name » : où se trouvent, dans l'écran, les éléments contre lesquels une fenêtre se pose. */
@MainActor @Observable final class AncresDuCssHumalis {
    static let commun = AncresDuCssHumalis()
    private var places: [String: [(cle: UUID, cadre: CGRect)]] = [:]
    /** De plusieurs éléments du même nom, le dernier arrivé. */
    func cadre(_ nom: String) -> CGRect? { places[nom]?.last?.cadre }
    func poser(_ nom: String, _ cle: UUID, _ cadre: CGRect) {
        if let i = places[nom]?.firstIndex(where: { $0.cle == cle }) { places[nom]![i].cadre = cadre } else { places[nom, default: []].append((cle, cadre)) }
    }
    func oter(_ nom: String, _ cle: UUID) { places[nom]?.removeAll { $0.cle == cle } }
}
/** Un élément nommé : il dit où il est, et une fenêtre ouverte le suit. */
struct AncreDuCssHumalis: ViewModifier {
    let s: StyleHumalis
    @State private var cle = UUID()
    @State private var cadre: CGRect?
    init(_ s: StyleHumalis) { self.s = s }
    func body(content: Content) -> some View {
        content
            .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { cadre = $0; if let nom = s.nx { AncresDuCssHumalis.commun.poser(nom, cle, $0) } }
            .onChange(of: s.nx) { avant, nom in
                if let avant { AncresDuCssHumalis.commun.oter(avant, cle) }
                if let nom, let cadre { AncresDuCssHumalis.commun.poser(nom, cle, cadre) }
            }
            .onDisappear { if let nom = s.nx { AncresDuCssHumalis.commun.oter(nom, cle) } }
            // Suivre sa place l'emballe : la boîte qui le contient doit encore lire son style.
            .layoutValue(key: CleItemHumalis.self, value: s)
    }
}
/** À l'ouverture, puis quand un autre élément est accroché ; entre les deux, la personne défile librement. */
private struct DefilementAccrocheHumalis<Contenu: View>: View {
    let vue: CGFloat?
    @ViewBuilder let contenu: () -> Contenu
    @StateObject private var rangee = RangeeAccrocheeHumalis()
    @State private var tout: CGFloat = 0
    @State private var ici: CGFloat = 0
    /** Où la rangée a été mise, et pour quels éléments ; ailleurs, c'est la personne qui l'a déplacée. */
    @State private var posee: CGFloat?
    @State private var choisis: Set<UUID>?
    /** Où est le repère, et si la rangée doit encore le rejoindre (« anime » : en glissant). */
    @State private var repere: CGFloat = 0
    @State private var aRejoindre: (anime: Bool, vers: CGFloat)?
    /** La rangée se montre une fois en place : jamais au début, pour sauter ensuite. */
    @State private var prete = false

    var body: some View {
        ScrollViewReader { lecteur in
            ScrollView(.horizontal) {
                contenu()
                    .environment(\.rangeeAccrocheeHumalis, rangee)
                    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { tout = $0 }
                    .onGeometryChange(for: CGFloat.self) { -$0.frame(in: .named("vueAccrocheeHumalis")).minX } action: { ici = $0 }
                    // Le repère que le système sait atteindre : il est posé à la place voulue, sans rien prendre.
                    .overlay(alignment: .topLeading) {
                        HStack(spacing: 0) { Color.clear.frame(width: posee ?? 0, height: 1); Color.clear.frame(width: 1, height: 1).id("accroche").onGeometryChange(for: CGFloat.self) { $0.frame(in: .named("rangeeAccrocheeHumalis")).minX } action: { repere = $0; rejoindre(lecteur) } }
                            .allowsHitTesting(false).accessibilityHidden(true)
                    }
                    .coordinateSpace(.named("rangeeAccrocheeHumalis"))
            }
            .coordinateSpace(.named("vueAccrocheeHumalis"))
            .opacity(prete ? 1 : 0)
            // Quoi qu'il arrive, elle se montre.
            .task { try? await Task.sleep(for: .milliseconds(400)); prete = true }
            .onChange(of: ici) { if let posee, abs(ici - posee) < 1 { prete = true } }
            .onChange(of: rangee.places, initial: true) { placer(lecteur) }
            .onChange(of: tout) { placer(lecteur) }
            .onChange(of: vue) { placer(lecteur) }
        }
    }
    private func placer(_ lecteur: ScrollViewProxy) {
        guard let vue, vue > 0, tout > 0 else { return }
        // Aucun élément accroché : rien à attendre.
        if rangee.places.isEmpty { if !prete { Task { @MainActor in if rangee.places.isEmpty { prete = true } } }; return }
        let cles = Set(rangee.places.keys), autre = choisis != nil && choisis != cles
        if !autre, let posee, abs(ici - posee) > 2 { return }
        guard let ou = placeAccrocheeHumalis(rangee.places.values.map { ($0.x, $0.l, $0.par) }, vue: vue, tout: tout, ici: ici) else { return }
        (posee, choisis) = (ou, cles)
        aRejoindre = (autre, ou)
        if abs(ici - ou) < 1 { prete = true }
        rejoindre(lecteur)
    }
    /** La rangée rejoint le repère une fois qu'il est à sa place. */
    private func rejoindre(_ lecteur: ScrollViewProxy) {
        guard let (anime, vers) = aRejoindre, abs(repere - vers) < 1 else { return }
        aRejoindre = nil
        if anime { withAnimation { lecteur.scrollTo("accroche", anchor: .leading) } } else { lecteur.scrollTo("accroche", anchor: .leading) }
    }
}

/** Une boîte CSS : sa mise en page, puis ce qui la décore. */
/** Où en est chaque menu qui défile : le même composant, sur une autre page ou au retour, s'y replace. */
@MainActor private enum PlacesDesMenusHumalis { static var places: [String: CGFloat] = [:] }
private struct MenuGardeHumalis: ViewModifier {
    let menu: String
    init(_ menu: String) { self.menu = menu }
    func body(content: Content) -> some View {
        // Avant iOS 18 et macOS 15, le système ne dit pas où en est un défilement : le menu s'ouvre en haut.
        if #available(iOS 18.0, macOS 15.0, *) { content.modifier(PlaceDuMenuHumalis(menu)) } else { content }
    }
}
@available(iOS 18.0, macOS 15.0, *)
private struct PlaceDuMenuHumalis: ViewModifier {
    let menu: String
    @State private var place: ScrollPosition
    init(_ menu: String) {
        self.menu = menu
        _place = State(initialValue: ScrollPosition(y: PlacesDesMenusHumalis.places[menu] ?? 0))
    }
    func body(content: Content) -> some View {
        content
            .scrollPosition($place)
            // Seul un geste déplace la place gardée : un menu encore vide, plus court que sa place, ne l'efface pas.
            .onScrollPhaseChange { _, phase, contexte in if phase == .idle { PlacesDesMenusHumalis.places[menu] = contexte.geometry.contentOffset.y + contexte.geometry.contentInsets.top } }
            .onAppear { if let y = PlacesDesMenusHumalis.places[menu] { place.scrollTo(y: y) } }
    }
}

struct BoiteHumalis<Contenu: View>: View {
    let s: StyleHumalis
    /** « defilement interne depuis le bas » : la zone s'ouvre sur sa fin et la suit ; nommée, le fil dit si la personne est remontée. */
    let depuisLeBas: Bool
    let suiviPar: FilHumalis?
    /** Le menu d'un composant : s'il défile, il garde sa place d'une page à l'autre. */
    let menu: String?
    @ViewBuilder let contenu: () -> Contenu
    @Environment(\.echelleHumalis) private var z
    @Environment(\.vueHumalis) private var vue
    @Environment(\.fondEtenduHumalis) private var fondEtendu

    init(_ s: StyleHumalis, depuisLeBas: Bool = false, suiviPar: FilHumalis? = nil, menu: String? = nil, @ViewBuilder contenu: @escaping () -> Contenu) {
        self.s = s
        self.depuisLeBas = depuisLeBas
        self.suiviPar = suiviPar
        self.menu = menu
        self.contenu = contenu
    }

    @Environment(\.zoneHautHumalis) private var zoneHaut
    @Environment(\.zoneBasHumalis) private var zoneBas
    private var x: ContexteDessin { ContexteDessin(z: z, vue: vue, zoneHaut: zoneHaut, zoneBas: zoneBas) }

    @Environment(\.hauteurDeZoneHumalis) private var hauteurDeZone
    /** Ce qui se voit de la zone qui défile. */
    @State private var visible: CGSize?

    /** Le contenu d'une zone qui défile : toute sa hauteur. */
    ${css?.ornementsControles ? `@ViewBuilder private var orne: some View {
        if let o = s.ornementsDuControle {
            ornement(o[0])
            contenu()
            ornement(o[1])
        } else { contenu() }
    }
    private func ornement(_ p: StyleHumalis) -> AnyView {
        AnyView(BoiteHumalis<OrnementEcritHumalis?>(p) { if p.ct != nil { OrnementEcritHumalis(s: p) } }.itemHumalis(p))
    }
    ` : ''}private var deroule: some View {
        LayoutBoiteHumalis(s: { var t = s; t.ha = nil; t.hm = nil; t.hM = nil; return t }(), x: x) {
            ${css?.ornementsControles ? 'orne' : 'contenu()'}.environment(\.fondEtenduHumalis, false).environment(\.hauteurDeZoneHumalis, visible.map { max(0, $0.height - ((s.pa?[0] ?? 0) + (s.pa?[2] ?? 0)) * z) })
        }
            .frame(maxWidth: .infinity, alignment: .topLeading)
            .coordinateSpace(.named("contenuHumalis"))${css?.barres ? '\n            .barreHumalis(s)' : ''}
    }

    @ViewBuilder private var corps: some View {
        if s.sc == true {
            Group {
                if depuisLeBas { DefilementDuFilHumalis(suiviPar: suiviPar) { deroule } } else if let menu { ScrollView(.vertical) { deroule }.modifier(MenuGardeHumalis(menu)) } else { ScrollView(.vertical) { deroule } }
            }
            .scrollIndicators(s.sn == true ? .never : .automatic)
            #if os(iOS)
            // Glisser une zone qui défile jusque sur le clavier le ferme, comme la page elle-même.
            .scrollDismissesKeyboard(.interactively)
            #endif
            .onGeometryChange(for: CGSize.self) { $0.size } action: { visible = $0 }
        } else if s.sx == true {
            // Une rangée qui défile de gauche à droite : son contenu garde sa largeur, elle garde celle de sa place.
            Group {
                if s.sp == true { DefilementAccrocheHumalis(vue: visible?.width) { rangee } } else { ScrollView(.horizontal) { rangee } }
            }
            .scrollIndicators(s.sn == true ? .never : .automatic)
            .onGeometryChange(for: CGSize.self) { $0.size } action: { visible = $0 }
        } else if s.d == "rangee" {
            RangeeDessineeHumalis(s: s, x: x) { contenu().environment(\.fondEtenduHumalis, false).environment(\.hauteurDeZoneHumalis, nil) }
        } else {
            LayoutBoiteHumalis(s: mesure, x: x) { ${css?.ornementsControles ? 'orne' : 'contenu()'}.environment(\.fondEtenduHumalis, false).environment(\.hauteurDeZoneHumalis, nil) }
        }
    }

    /** Le contenu d'une rangée qui défile : toute sa largeur. */
    private var rangee: some View {
        AuMoinsLaVueHumalis(largeur: visible?.width) {
            LayoutBoiteHumalis(s: { var t = s; t.la = nil; t.lm = nil; t.lM = nil; return t }(), x: x) { ${css?.ornementsControles ? 'orne' : 'contenu()'}.environment(\.fondEtenduHumalis, false) }
        }${css?.barres ? '.barreHumalis(s)' : ''}
    }

    /** « min-height: 100% » dans une zone qui défile : la hauteur visible de cette zone. */
    private var mesure: StyleHumalis {
        guard let hauteurDeZone, let part = s.hm?.c, part > 0 else { return s }
        var t = s
        t.hm = MesureHumalis(p: hauteurDeZone * part / 100 / z)
        return t
    }

    private var forme: UnevenRoundedRectangle {
        let a = (s.ar ?? [0, 0, 0, 0]).map { $0 * z }
        return UnevenRoundedRectangle(topLeadingRadius: a[0], bottomLeadingRadius: a[3], bottomTrailingRadius: a[2], topTrailingRadius: a[1], style: .circular)
    }

${css?.floute !== false ? '    @State private var masqueFlou = MasqueCaptureFlouHumalis()\n' : ''}
    var body: some View {
        if s.d != "none" { boite }
    }

    private var boite: some View {
${css?.floute !== false ? '        let aFlouArriere = s.bl != nil || s.bf != nil\n' : ''}        return corps
${css?.aDuTexteDecoupe !== false ? '            .modifier(BoiteDecoupeeHumalis(s: s))\n' : ''}${css?.floute !== false ? '            .opacity(aFlouArriere && masqueFlou.enCapture ? 0 : 1)\n' : ''}            // Une zone qui défile coupe ce qui en sort, coins arrondis compris, comme sur le site.
            .modifier(CoupeHumalis(actif: s.oh == true || s.sc == true || s.sx == true, stable: s.cs, forme: forme, coins: (s.ar ?? [0, 0, 0, 0]).map { $0 * z }, bords: s.bordsEp.map { $0 * z }))
            .background { if !s.enVerre { DecorHumalis(s: s, x: x, masqueCapture: ${css?.floute !== false ? 'aFlouArriere ? masqueFlou : nil' : 'nil'}).ignoresSafeArea(.container, edges: fondEtendu ? .vertical : []) } }
            .background { if PlagesDessinees.imprimable { RepereDuPapierHumalis(s: s) } }
            .modifier(VerreHumalis(sorte: s.lg, stable: s.vs, forme: forme))${css?.contours ? ANNEAU_SWIFT : ''}
            .modifier(PolygoneCoupe(points: s.po, x: x))
            .modifier(BoitePositionneeHumalis(positionnee: s.positionnee))
            .opacity(s.cach == true ? 0 : (s.op ?? 1))
${css?.deforme ? '            .modifier(InclinaisonHumalis(m: s.mt, fixe: s.pointFixe))\n' : ''}            .scaleEffect(x: s.ec?[0] ?? 1, y: s.ec?[1] ?? 1, anchor: s.pointFixe)
            .rotationEffect(.degrees(s.ro2 ?? 0), anchor: s.pointFixe)
            .modifier(FiltresEtFusionHumalis(filtres: s.ft, fusion: s.mb, z: z))
            .allowsHitTesting(s.cach != true && s.pe != true)
            .modifier(SourisHumalis(curseur: s.cu, copiable: s.se))
    }
}

${css?.barres ? `extension View {
    /** « scrollbar-color », « scrollbar-width: thin » : la barre de la zone autour. Un iPhone garde celle du système, comme Safari. */
    @ViewBuilder func barreHumalis(_ s: StyleHumalis) -> some View {
        #if os(macOS)
        if s.bac != nil || s.baf == true { background(PoseLaBarreHumalis(couleurs: s.bac, fine: s.baf == true).accessibilityHidden(true)) } else { self }
        #else
        self
        #endif
    }
}
#if os(macOS)
/** La barre du système, peinte aux couleurs du site : on la glisse et on y clique comme avant. */
final class BarreHumalis: NSScroller {
    var curseur: NSColor? { didSet { needsDisplay = true } }
    var piste: NSColor? { didSet { needsDisplay = true } }
    override class var isCompatibleWithOverlayScrollers: Bool { true }
    override func drawKnob() {
        guard let curseur else { super.drawKnob(); return }
        let large = bounds.width < bounds.height
        let r = rect(for: .knob).insetBy(dx: large ? 2.5 : 1, dy: large ? 1 : 2.5)
        curseur.setFill()
        NSBezierPath(roundedRect: r, xRadius: min(r.width, r.height) / 2, yRadius: min(r.width, r.height) / 2).fill()
    }
    override func drawKnobSlot(in r: NSRect, highlight: Bool) {
        guard let piste else { super.drawKnobSlot(in: r, highlight: highlight); return }
        piste.setFill()
        r.fill()
    }
}
private struct PoseLaBarreHumalis: NSViewRepresentable {
    let couleurs: [[Double]]?
    let fine: Bool
    func makeNSView(context: Context) -> Vue { Vue() }
    func updateNSView(_ v: Vue, context: Context) { v.regler(couleurs, fine) }
    final class Vue: NSView {
        private var couleurs: [[Double]]?, fine = false
        override func hitTest(_ point: NSPoint) -> NSView? { nil }
        override func viewDidMoveToWindow() { super.viewDidMoveToWindow(); poser() }
        func regler(_ c: [[Double]]?, _ f: Bool) { (couleurs, fine) = (c, f); poser() }
        private func couleur(_ i: Int) -> NSColor? { couleurs.flatMap { $0.count > i && $0[i].count == 4 ? NSColor(srgbRed: $0[i][0], green: $0[i][1], blue: $0[i][2], alpha: $0[i][3]) : nil } }
        private func poser() {
            guard let zone = enclosingScrollView else { return }
            for (debout, ancienne) in [(true, zone.verticalScroller), (false, zone.horizontalScroller)] {
                guard let ancienne else { continue }
                let b = ancienne as? BarreHumalis ?? BarreHumalis(frame: ancienne.frame)
                (b.curseur, b.piste) = (couleur(0), couleur(1))
                b.controlSize = fine ? .small : .regular
                if b !== ancienne { b.scrollerStyle = zone.scrollerStyle; if debout { zone.verticalScroller = b } else { zone.horizontalScroller = b } }
            }
            zone.tile()
        }
    }
}
#endif

` : ''}${css?.deforme ? `/** « skew(…) », « matrix(…) » : la matrice du CSS (a, b, c, d) autour du point fixe ; le doigt suit la forme inclinée. */
struct InclinaisonHumalis: GeometryEffect {
    let m: [CGFloat]?
    let fixe: UnitPoint
    func effectValue(size: CGSize) -> ProjectionTransform {
        guard let m, m.count == 4 else { return ProjectionTransform() }
        let x = size.width * fixe.x, y = size.height * fixe.y
        return ProjectionTransform(CGAffineTransform(translationX: -x, y: -y).concatenating(CGAffineTransform(a: m[0], b: m[1], c: m[2], d: m[3], tx: x, ty: y)))
    }
}

` : ''}/** « cursor » et « user-select: text » : le curseur de la souris sur Mac, et un texte qui se sélectionne et se copie. */
struct SourisHumalis: ViewModifier {
    let curseur: String?
    let copiable: Bool
    #if os(macOS)
    private static func curseur(_ nom: String) -> NSCursor {
        switch nom {
        case "pointer": return .pointingHand
        case "text": return .iBeam
        case "not-allowed", "no-drop": return .operationNotAllowed
        case "grab", "move", "all-scroll": return .openHand
        case "grabbing": return .closedHand
        case "ew-resize", "col-resize", "e-resize", "w-resize": return .resizeLeftRight
        case "ns-resize", "row-resize", "n-resize", "s-resize": return .resizeUpDown
        case "crosshair": return .crosshair
        case "zoom-in": if #available(macOS 15.0, *) { return .zoomIn } else { return .arrow }
        case "zoom-out": if #available(macOS 15.0, *) { return .zoomOut } else { return .arrow }
        default: return .arrow
        }
    }
    #endif
    @ViewBuilder func body(content: Content) -> some View {
        #if os(macOS)
        if let curseur {
            choisi(content).onContinuousHover { phase in
                if case .active = phase { Self.curseur(curseur).set() } else { NSCursor.arrow.set() }
            }
        } else { choisi(content) }
        #else
        choisi(content)
        #endif
    }
    @ViewBuilder private func choisi(_ content: Content) -> some View { if copiable { content.textSelection(.enabled) } else { content } }
}
extension View {
    /** Le nom d'un bouton qui ne montre qu'une icône : la bulle d'aide au survol, sur Mac. VoiceOver le lit déjà. */
    @ViewBuilder func bulleHumalis(_ nom: Text) -> some View {
        #if os(macOS)
        help(nom)
        #else
        self
        #endif
    }
}

/**
 * Un bloc que le CSS peut effacer (« display: contents ») : sa boîte s'en va, et ses enfants se rangent dans celle d'au-dessus. « autour » :
 * ce qui se pose sur la boîte (sa place, son identifiant, ses gestes), seulement quand elle est là.
 */
struct BoiteEffaceeHumalis<Contenu: View, Autour: View>: View {
    let s: StyleHumalis
    let depuisLeBas: Bool
    let suiviPar: FilHumalis?
    let menu: String?
    let contenu: () -> Contenu
    let autour: (BoiteHumalis<Contenu>) -> Autour

    init(_ s: StyleHumalis, depuisLeBas: Bool = false, suiviPar: FilHumalis? = nil, menu: String? = nil, @ViewBuilder contenu: @escaping () -> Contenu, @ViewBuilder autour: @escaping (BoiteHumalis<Contenu>) -> Autour) {
        self.s = s
        self.depuisLeBas = depuisLeBas
        self.suiviPar = suiviPar
        self.menu = menu
        self.contenu = contenu
        self.autour = autour
    }

    var body: some View {
        if s.d == "contents" { contenu() } else { autour(BoiteHumalis(s, depuisLeBas: depuisLeBas, suiviPar: suiviPar, menu: menu, contenu: contenu)) }
    }
}

struct ActionGlisseeHumalis { let titre: String; let icone: String?; let faire: () -> Void }

/** Les actions d'un « si » : l'autre côté n'est pas lu. */
func actionsSelonHumalis(_ test: Bool, _ alors: @autoclosure () -> [ActionGlisseeHumalis], sinon: @autoclosure () -> [ActionGlisseeHumalis]) -> [ActionGlisseeHumalis] { test ? alors() : sinon() }

/**
 * « action en glissant » dans une page dessinée : la ligne suit le doigt, son action apparaît dessous (vers la gauche, et « vers la
 * droite »). Passé le tiers de la largeur, l'appareil vibre et relâcher la joue ; relâcher avant remet la ligne en place. Plusieurs
 * actions du même côté restent ouvertes, au choix. VoiceOver les propose. La page défile toujours : seul un trajet plus long en travers
 * qu'en hauteur déplace la ligne. À gauche, le rouge du thème ; à droite, l'« accent-color » de la ligne, sinon la couleur « marque ».
 */
struct ActionsEnGlissantHumalis: ViewModifier {
    let ligne: StyleHumalis
    let gauche: [ActionGlisseeHumalis], droite: [ActionGlisseeHumalis]
    let rouge: (Color, Color), marque: (Color, Color)
    @Environment(\.echelleHumalis) private var z
    @State private var decalage: CGFloat = 0
    @State private var depart: CGFloat?
    @State private var enTravers: Bool?
    @State private var franchi = false
    /** La largeur des actions de chaque côté, quand il y en a plusieurs. */
    @State private var largeurs: [Bool: CGFloat] = [:]
    @State private var toute: CGFloat = 0
    /** Vrai tant que le doigt tient la ligne ; retombe aussi quand le système interrompt le geste. */
    @GestureState private var tenue = false
    init(_ ligne: StyleHumalis, _ gauche: [ActionGlisseeHumalis], droite: [ActionGlisseeHumalis] = [], rouge: (Color, Color) = (.red, .white), marque: (Color, Color) = (.blue, .white)) {
        self.ligne = ligne; self.gauche = gauche; self.droite = droite; self.rouge = rouge
        // Sur une couleur claire, l'icône est noire.
        self.marque = ligne.aa.map { ($0.couleurHumalis, 0.299 * $0[0] + 0.587 * $0[1] + 0.114 * $0[2] > 0.6 ? .black : .white) } ?? marque
    }

    private func actions(_ aDroite: Bool) -> [ActionGlisseeHumalis] { aDroite ? droite : gauche }
    /** Jusqu'où la ligne va de ce côté : au bout pour une action, à la largeur de plusieurs. */
    private func bout(_ aDroite: Bool) -> CGFloat { actions(aDroite).count == 1 ? toute : largeurs[aDroite] ?? 0 }
    private func fermer() { withAnimation(.snappy(duration: 0.25)) { decalage = 0 } }

    private func passer(_ n: Bool) {
        guard n != franchi else { return }
        withAnimation(.snappy(duration: 0.15)) { franchi = n }
        #if os(iOS)
        if n { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
        #endif
    }

    private func relacher() {
        let aDroite = decalage > 0, siennes = actions(aDroite)
        guard siennes.count == 1 else {
            let b = bout(aDroite)
            withAnimation(.snappy(duration: 0.25)) { decalage = abs(decalage) > b / 2 ? (aDroite ? b : -b) : 0 }
            return
        }
        guard franchi else { fermer(); return }
        // Vers la gauche, la ligne s'en va ; vers la droite, elle reste et se referme. Celle que l'action n'a pas retirée revient.
        if aDroite { fermer() } else { withAnimation(.snappy(duration: 0.2)) { decalage = -toute } }
        siennes[0].faire()
        Task { try? await Task.sleep(for: .milliseconds(450)); franchi = false; if !aDroite { fermer() } }
    }

    private func bouton(_ a: ActionGlisseeHumalis, seule: Bool, encre: Color) -> some View {
        HStack(spacing: 6) {
            if let icone = a.icone { Image(systemName: icone).scaleEffect(franchi ? 1.2 : 1) }
            if a.icone == nil || !seule { Text(verbatim: a.titre).lineLimit(1) }
        }
        .font(.body.weight(.semibold)).foregroundStyle(encre).padding(.horizontal, 22).frame(maxHeight: .infinity)
    }

    @ViewBuilder private func dessous(_ aDroite: Bool) -> some View {
        let siennes = actions(aDroite), bord: Alignment = aDroite ? .leading : .trailing, teinte = aDroite ? marque : rouge
        if siennes.count == 1 {
            teinte.0.overlay(alignment: bord) { bouton(siennes[0], seule: true, encre: teinte.1) }
        } else if !siennes.isEmpty {
            let bout = aDroite ? 0 : siennes.count - 1
            HStack(spacing: 0) {
                ForEach(siennes.indices, id: \.self) { i in
                    Button { fermer(); siennes[i].faire() } label: { bouton(siennes[i], seule: false, encre: i == bout ? teinte.1 : .white).background(i == bout ? teinte.0 : Color.gray).contentShape(Rectangle()) }.buttonStyle(.plain)
                }
            }
            .fixedSize(horizontal: true, vertical: false)
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { largeurs[aDroite] = $0 }
            .frame(maxWidth: .infinity, alignment: bord)
        }
    }

    func body(content: Content) -> some View {
        let a = (ligne.ar ?? [0, 0, 0, 0]).map { $0 * z }
        content
            // Ouverte, la ligne se referme au toucher, sans jouer ce qu'elle contient.
            .overlay { if decalage != 0, depart == nil { Color.clear.contentShape(Rectangle()).onTapGesture(perform: fermer) } }
            .offset(x: decalage)
            .background {
                // Au repos, rien ne se voit et rien ne se touche.
                ZStack { ForEach([false, true], id: \.self) { d in dessous(d).opacity((d ? decalage > 0 : decalage < 0) ? 1 : 0).allowsHitTesting(d ? decalage > 0 : decalage < 0) } }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .clipShape(UnevenRoundedRectangle(topLeadingRadius: a[0], bottomLeadingRadius: a[3], bottomTrailingRadius: a[2], topTrailingRadius: a[1], style: .circular))
                    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { toute = $0 }
                    .accessibilityHidden(true)
            }
            .simultaneousGesture(DragGesture(minimumDistance: 15).updating($tenue) { _, t, _ in t = true }.onChanged { v in
                if enTravers == nil { enTravers = abs(v.translation.width) > abs(v.translation.height); depart = decalage }
                guard enTravers == true, let depart else { return }
                GlissementHumalis.commencer()
                decalage = min(droite.isEmpty ? 0 : bout(true), max(gauche.isEmpty ? 0 : -bout(false), depart + v.translation.width))
                passer(actions(decalage > 0).count == 1 && abs(decalage) > toute / 3)
            }.onEnded { _ in
                if enTravers == true { relacher() }
                (enTravers, depart) = (nil, nil)
            })
            .onChange(of: tenue) { if !tenue { GlissementHumalis.finir() } }
            .onDisappear { GlissementHumalis.finir() }
            .accessibilityActions { ForEach((gauche + droite).indices, id: \.self) { i in Button((gauche + droite)[i].titre) { (gauche + droite)[i].faire() } } }
    }
}

/** Une largeur ou une hauteur qui suit le défilement : l'élément se remet en page, lui seul, à chaque cinquantième du trajet. */
struct TailleAuDefilementHumalis<Contenu: View>: View {
    let s: StyleHumalis
    let contenu: (StyleHumalis) -> Contenu
    @State private var etape = 0
    @Environment(\.echelleHumalis) private var z

    init(_ s: StyleHumalis, @ViewBuilder contenu: @escaping (StyleHumalis) -> Contenu) { self.s = s; self.contenu = contenu }

    private var ici: StyleHumalis {
        guard let t = s.dz, etape > 0 else { return s }
        let k = CGFloat(etape) / 50
        // Seule une taille en pixels a un milieu.
        let entre = { (de: MesureHumalis?, a: CGFloat?) -> MesureHumalis? in
            guard let a, let de, de.c == nil, let p = de.p else { return nil }
            return MesureHumalis(p: p + (a - p) * k)
        }
        var r = s
        if let la = entre(s.la, t.la) { r.la = la }
        if let ha = entre(s.ha, t.ha) { r.ha = ha }
        return r
    }

    var body: some View {
        contenu(ici).background {
            GeometryReader { g in
                Color.clear.onChange(of: s.dz.map { Int((AuDefilementHumalis.part($0, g, z) * 50).rounded()) } ?? 0, initial: true) { _, n in etape = n }
            }
        }
    }
}

/**
 * « animation: arriver .4s » : l'élément passe d'une étape à la suivante, et SwiftUI anime tout ce qui change entre leurs styles, sa
 * largeur comprise. Jouée une fois : revenir sur la page ne la rejoue pas. « Réduire les animations » montre l'élément arrivé.
 */
${css?.passages.size ? PASSAGE_SWIFT : ''}struct EtapesHumalis<Contenu: View>: View {
    let s: StyleHumalis
    let contenu: (StyleHumalis) -> Contenu
    @State private var etape: Int?
    @State private var suivie: AnimationDuCssHumalis?
    @State private var jouee: AnimationDuCssHumalis?

    init(_ s: StyleHumalis, @ViewBuilder contenu: @escaping (StyleHumalis) -> Contenu) { self.s = s; self.contenu = contenu }

    /** Avant la première image de l'animation, l'élément est déjà à son départ. */
    private var ici: StyleHumalis {
        guard let a = s.ka, !a.e.isEmpty else { return s }
        if suivie != a { return (a.r ?? 0) <= 0 || a.avant ? a.e[a.inverse(0) ? a.e.count - 1 : 0].s : s }
        return etape.map { a.e[$0].s } ?? s
    }

    var body: some View {
        // La tâche vit derrière : posée sur la vue elle-même, elle effacerait la place que la boîte d'au-dessus y lit.
        contenu(ici).background { Color.clear.task(id: s.ka) {
            guard let a = s.ka, !a.e.isEmpty else { return }
            let fois = a.n.map { $0 == 0 ? Int.max : max(1, Int($0.rounded(.up))) } ?? 1
            let ordre = { (tour: Int) in a.inverse(tour) ? Array(a.e.indices.reversed()) : Array(a.e.indices) }
            #if os(macOS)
            let sansMouvement = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
            #else
            let sansMouvement = UIAccessibility.isReduceMotionEnabled
            #endif
            if sansMouvement || (jouee == a && fois != Int.max) { etape = a.apres ? ordre(fois == Int.max ? 0 : fois - 1).last : nil; suivie = a; return }
            etape = (a.r ?? 0) <= 0 || a.avant ? ordre(0).first : nil
            suivie = a
            // L'image du départ se pose avant le premier mouvement.
            try? await Task.sleep(for: .seconds(max(0.02, a.r ?? 0)))
            var tour = 0
            while tour < fois, !Task.isCancelled {
                let suite = ordre(tour)
                if etape != suite[0] { etape = suite[0]; try? await Task.sleep(for: .milliseconds(17)) }
                for (de, vers) in zip(suite, suite.dropFirst()) where !Task.isCancelled {
                    let duree = abs(a.e[vers].p - a.e[de].p) * a.d
                    withAnimation(a.courbe(duree)) { etape = vers }
                    try? await Task.sleep(for: .seconds(duree))
                }
                tour += 1
            }
            if Task.isCancelled { return }
            jouee = a
            if !a.apres { etape = nil }
        } }
    }
}

/** Une image dans sa boîte : coupée par ses coins arrondis, moins l'épaisseur de sa bordure. */
struct CoinsImageHumalis: ViewModifier {
    let s: StyleHumalis
    @Environment(\.echelleHumalis) private var z
    func body(content: Content) -> some View {
        let a = (s.ar ?? [0, 0, 0, 0]).enumerated().map { max(0, $1 - (s.bd?[$0]?.e ?? 0) - (s.pa?[$0] ?? 0)) * z }
        content.clipShape(UnevenRoundedRectangle(topLeadingRadius: a[0], bottomLeadingRadius: a[3], bottomTrailingRadius: a[2], topTrailingRadius: a[1], style: .circular))
    }
}

extension ImageFondHumalis {
    /** La place d'une image de fond dans sa boîte, comme « background-size » et « background-position » la décrivent. */
    func cadre(_ image: CGSize, dans t: CGSize, _ c: ContexteDessin) -> CGRect {
        guard image.width > 0, image.height > 0 else { return .zero }
        var taille = CGSize(width: image.width * c.z, height: image.height * c.z)
        let rapport = image.width / image.height
        if s == "cover" || s == "contain" {
            let k = s == "cover" ? max(t.width / image.width, t.height / image.height) : min(t.width / image.width, t.height / image.height)
            taille = CGSize(width: image.width * k, height: image.height * k)
        } else if let lw = w?.en(t.width, c) { taille = CGSize(width: lw, height: h?.en(t.height, c) ?? lw / rapport) }
        else if let lh = h?.en(t.height, c) { taille = CGSize(width: lh * rapport, height: lh) }
        // Un pourcentage place le même point de l'image et de la boîte : 100 % colle les deux bords.
        return CGRect(x: x.en(t.width - taille.width, c) ?? 0, y: y.en(t.height - taille.height, c) ?? 0, width: taille.width, height: taille.height)
    }
}

/** Les photos que le CSS nomme, lues une fois. */
private enum ImagesDuCss {
    nonisolated(unsafe) private static let lues = NSCache<NSString, CGImage>()
    static func lire(_ nom: String) -> CGImage? {
        if let lue = lues.object(forKey: nom as NSString) { return lue }
        guard let adresse = Bundle.main.url(forResource: nom, withExtension: nil), let source = CGImageSourceCreateWithURL(adresse as CFURL, nil), let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { return nil }
        lues.setObject(image, forKey: nom as NSString)
        return image
    }
}

/**
 * « animation-timeline: scroll() » : l'échelle, la place, l'opacité et le fond suivent le doigt, sans refaire la mise en page. La page
 * entière sert de repère : un élément posé dans l'écran suit aussi son défilement.
 */
struct AuDefilementHumalis: ViewModifier {
    let s: StyleHumalis
    @Environment(\.echelleHumalis) private var z
    init(_ s: StyleHumalis) { self.s = s }

    /** Ce qui a défilé : la place de l'élément dans le contenu, moins celle qu'on lui voit. */
    nonisolated fileprivate static func part(_ t: TrajetHumalis, _ place: GeometryProxy, _ z: CGFloat) -> CGFloat {
        t.part(place.frame(in: .named("contenuHumalis")).minY - place.frame(in: .scrollView).minY, z)
    }

    func body(content: Content) -> some View {
        if let t = s.dz {
            let z = z, x = ContexteDessin(z: z, vue: .zero)
            content
                .background { fond(t) }
                .visualEffect { vue, place in
                    let p = Self.part(t, place, z)
                    let entre = { (a: CGFloat, b: CGFloat) in a + (b - a) * p }
                    let haute = place.size.height
                    return vue
                        .scaleEffect(t.sc.map { entre($0[0], $0[1]) } ?? 1, anchor: UnitPoint(x: t.ox / 100, y: t.oy / 100))
                        .opacity(t.op.map { entre($0[0], $0[1]) } ?? 1)
                        .offset(y: t.ty.map { entre($0[0].en(haute, x) ?? 0, $0[1].en(haute, x) ?? 0) } ?? 0)
                }
        } else { content }
    }

    /** Le flou et la couleur qui viennent derrière l'élément : le verre du système tient lieu de « backdrop-filter ». */
    private func fond(_ t: TrajetHumalis) -> some View {
        let z = z, a = (s.ar ?? [0, 0, 0, 0]).map { $0 * z }
        return ZStack {
            if let fl = t.fl, fl.contains(where: { $0 > 0 }) {
                FlouArriereHumalis(rayon: max(fl[0], fl[1]) * z, filtres: s.bf ?? [], z: z).visualEffect { v, place in v.opacity(fl[0] == fl[1] ? 1 : fl[0] < fl[1] ? Self.part(t, place, z) : 1 - Self.part(t, place, z)) }
            }
            if let fo = t.fo {
                Rectangle().fill(fo[0].couleurHumalis).visualEffect { v, place in v.opacity(1 - Self.part(t, place, z)) }
                Rectangle().fill(fo[1].couleurHumalis).visualEffect { v, place in v.opacity(Self.part(t, place, z)) }
            }
        }
        .clipShape(UnevenRoundedRectangle(topLeadingRadius: a[0], bottomLeadingRadius: a[3], bottomTrailingRadius: a[2], topTrailingRadius: a[1], style: .circular))
        .allowsHitTesting(false)
    }
}

/**
 * « position: fixed » : l'élément est posé dans l'écran, et n'avance pas quand la page défile. « sticky » : il suit la page, puis
 * s'arrête au haut donné. Le décalage se calcule pendant le défilement, sans refaire la mise en page.
 */
struct ColleHumalis: ViewModifier {
    let s: StyleHumalis
    @Environment(\.echelleHumalis) private var z
    @Environment(\.vueHumalis) private var vue
    @Environment(\.zoneHautHumalis) private var zoneHaut
    @Environment(\.zoneBasHumalis) private var zoneBas
    @State private var trajet = TrajetDuBlocFixe()
    init(_ s: StyleHumalis) { self.s = s }

    func body(content: Content) -> some View {
        let x = ContexteDessin(z: z, vue: vue, zoneHaut: zoneHaut, zoneBas: zoneBas)
        let s = s
        content
            .environment(\.trajetDuBlocFixe, trajet)
            .transaction { t in if t[CleAuDefilement.self] { t.animation = t[CleTrajetDuContenu.self] } }
            .visualEffect { vue, place in vue.offset(Self.decalage(s, x, place)) }
            .transaction { t in
                guard t[CleAuDefilement.self] else { return }
                t[CleTrajetDuContenu.self] = t.animation
                t.animation = trajet.tn?.animation ?? t.animation
            }
    }

    /** Le bord gauche d'un élément fixe. Tenu des deux côtés, à sa propre largeur, entre deux marges « auto » : au milieu, comme dans un navigateur. */
    nonisolated static func gauche(_ s: StyleHumalis, _ x: ContexteDessin, _ large: CGFloat, _ avant: CGFloat, _ apres: CGFloat) -> CGFloat? {
        let largeur = x.vue.width
        guard let g = s.le?.en(largeur, x) else { return s.ri?.en(largeur, x).map { largeur - $0 - large - apres } }
        if let d = s.ri?.en(largeur, x), s.la != nil || s.lk != nil, let ma = s.ma, ma[3].auto, ma[1].auto { return g + (largeur - g - d - large) / 2 }
        return g + avant
    }

    nonisolated private static func decalage(_ s: StyleHumalis, _ x: ContexteDessin, _ place: GeometryProxy) -> CGSize {
        if let haut = s.sk?.en(nil, x) {
            return CGSize(width: 0, height: max(0, haut - place.frame(in: .scrollView).minY))
        }
        guard s.fx == true else { return .zero }
        let ici = place.frame(in: .named("vueHumalis")), t = place.size
        // Le même bas que « 100dvh » : celui de l'écran si la page y descend, ou le bord du clavier ouvert.
        let largeur = x.vue.width, hauteur = x.vue.height
        let m = (s.ma ?? []).map { $0.m?.en(largeur, x) ?? 0 }
        let mh = m.isEmpty ? 0 : m[0], md = m.isEmpty ? 0 : m[1], mb = m.isEmpty ? 0 : m[2], mg = m.isEmpty ? 0 : m[3]
        let gauche = gauche(s, x, t.width, mg, md)
        let haut = s.to?.en(hauteur, x).map { $0 + mh } ?? s.bo?.en(hauteur, x).map { hauteur - $0 - t.height - mb }
        return CGSize(width: gauche.map { $0 - ici.minX } ?? 0, height: haut.map { $0 - ici.minY } ?? 0)
    }
}

/** « overflow: hidden » : un masque coupe le dessin seul ; « clipShape » changeait aussi ce qui reçoit les touchers. */
private struct CoupeHumalis: ViewModifier {
    let actif: Bool
    /** Elle ne coupe pas toujours (« @media ») : le masque reste, vide quand il ne coupe rien. Sans lui, un téléphone tourné effaçait le texte en cours. */
    let stable: Bool
    let forme: UnevenRoundedRectangle
    let coins: [CGFloat], bords: [CGFloat]
    func body(content: Content) -> some View {
        if stable {
            content.mask {
                if !actif { Rectangle().padding(-2000) }
                else if bords.contains(where: { $0 > 0 }) { AnneauHumalis(coins: coins, bords: bords, dedansSeul: true) }
                else { forme }
            }
            .transformPreference(CleOrnementsTouches.self) { if actif { $0 = [] } }
        }
        else if !actif { content }
        // Une boîte bordée coupe au dedans de sa bordure, arrondi compris : une image ronde y reste ronde, sans passer sur la bordure.
        else if bords.contains(where: { $0 > 0 }) { content.mask { AnneauHumalis(coins: coins, bords: bords, dedansSeul: true) }.transformPreference(CleOrnementsTouches.self) { $0 = [] } }
        else { content.mask { forme }.transformPreference(CleOrnementsTouches.self) { $0 = [] } }
    }
}
private struct PolygoneCoupe: ViewModifier {
    let points: [[MesureHumalis]]?
    let x: ContexteDessin
    func body(content: Content) -> some View {
        if let points { content.clipShape(PolygoneHumalis(points: points, x: x)).contentShape(PolygoneHumalis(points: points, x: x)) } else { content }
    }
}

private func graisseHumalis(_ g: Double) -> Font.Weight {
    switch g {
    case ..<150: return .ultraLight
    case ..<250: return .thin
    case ..<350: return .light
    case ..<450: return .regular
    case ..<550: return .medium
    case ..<650: return .semibold
    case ..<750: return .bold
    case ..<850: return .heavy
    default: return .black
    }
}

/** La hauteur naturelle d'une ligne (« line-height: normal ») dans la police du style. */
func hauteurNaturelleHumalis(_ s: StyleHumalis, _ z: CGFloat) -> CGFloat {
    let t = (s.t ?? 16) * z
    #if os(macOS)
    let p = s.f == "monospace" ? NSFont.monospacedSystemFont(ofSize: t, weight: .regular) : s.f.flatMap { NSFont(name: PolicesHumalis.vrai($0, s.g ?? 400), size: t) } ?? NSFont.systemFont(ofSize: t)
    // Sur Mac, SwiftUI arrondit une ligne au point entier supérieur (mesuré : 11,54 donne 12, 18,84 donne 19).
    return (p.ascender - p.descender + p.leading).rounded(.up)
    #else
    let p = s.f == "monospace" ? UIFont.monospacedSystemFont(ofSize: t, weight: .regular) : s.f.flatMap { UIFont(name: PolicesHumalis.vrai($0, s.g ?? 400), size: t) } ?? UIFont.systemFont(ofSize: t)
    return p.lineHeight
    #endif
}

/** La hauteur d'une ligne voulue par le CSS (« line-height »), ou la naturelle. */
func hauteurLigneHumalis(_ s: StyleHumalis, _ z: CGFloat) -> CGFloat {
    s.lp.map { $0 * z } ?? s.li.map { $0 * (s.t ?? 16) * z } ?? hauteurNaturelleHumalis(s, z)
}

/**
 * Comme dans un navigateur : un mot plus long que sa place reste entier et dépasse, et la plus petite largeur d'un texte est celle de son
 * plus long mot. SwiftUI, lui, coupe un mot n'importe où. Le mot n'est mesuré que si la place proposée peut lui manquer.
 */
private struct MotsEntiersHumalis: Layout {
    let texte: String
    let s: StyleHumalis
    let z: CGFloat

    final class Memoire { var mot: CGFloat? }
    func makeCache(subviews: Subviews) -> Memoire { Memoire() }
    func updateCache(_ cache: inout Memoire, subviews: Subviews) { cache = Memoire() }

    private func largeurDuMot(_ cache: Memoire) -> CGFloat {
        if let mot = cache.mot { return mot }
        let t = (s.t ?? 16) * z
        #if os(macOS)
        let base = s.f == "monospace" ? NSFont.monospacedSystemFont(ofSize: t, weight: .regular) : s.f.flatMap { NSFont(name: PolicesHumalis.vrai($0, s.g ?? 400), size: t) } ?? NSFont.systemFont(ofSize: t, weight: NSFont.Weight(poidsHumalis(s.g ?? 400)))
        // Des chiffres à largeur fixe (« tabular-nums ») : le réglage 6, valeur 0, des polices d'Apple.
        let police = s.nb == true ? NSFont(descriptor: base.fontDescriptor.addingAttributes([.featureSettings: [[NSFontDescriptor.FeatureKey.typeIdentifier: 6, .selectorIdentifier: 0]]]), size: t) ?? base : base
        #else
        let base = s.f == "monospace" ? UIFont.monospacedSystemFont(ofSize: t, weight: .regular) : s.f.flatMap { UIFont(name: PolicesHumalis.vrai($0, s.g ?? 400), size: t) } ?? UIFont.systemFont(ofSize: t, weight: UIFont.Weight(poidsHumalis(s.g ?? 400)))
        let police = s.nb == true ? UIFont(descriptor: base.fontDescriptor.addingAttributes([.featureSettings: [[UIFontDescriptor.FeatureKey.type: 6, .selector: 0]]]), size: t) : base
        #endif
        let reglages: [NSAttributedString.Key: Any] = [.font: police, .kern: (s.tr ?? 0) * z]
        // Le trait d'union et la barre laissent passer à la ligne, comme dans un navigateur.
        let mots = texte.split(whereSeparator: { $0.isWhitespace && $0 != "\u{00A0}" && $0 != "\u{202F}" }).flatMap { mot in mot.split(separator: "-", omittingEmptySubsequences: false).enumerated().map { i, p in i < mot.split(separator: "-", omittingEmptySubsequences: false).count - 1 ? p + "-" : p } }
        let large = mots.map { (String($0) as NSString).size(withAttributes: reglages).width }.max() ?? 0
        cache.mot = large.rounded(.up)
        return large.rounded(.up)
    }
    private func place(_ p: ProposedViewSize, _ cache: Memoire) -> ProposedViewSize {
        if p.width == auPlusEtroitHumalis { return ProposedViewSize(width: largeurDuMot(cache), height: p.height) }
        // « overflow-wrap: break-word » : le mot se coupe s'il manque de place.
        guard s.cm == nil, let l = p.width, l.isFinite, l < CGFloat(texte.utf16.count) * (s.t ?? 16) * z * 1.2 else { return p }
        return ProposedViewSize(width: max(l, largeurDuMot(cache)), height: p.height)
    }
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout Memoire) -> CGSize { subviews.first.map { $0.sizeThatFits(equilibrer(place(proposal, cache), $0, cache)) } ?? .zero }
    /** « text-wrap: balance » : la plus petite largeur qui garde le même nombre de lignes, jusqu'à six comme dans Chrome. */
    private func equilibrer(_ p: ProposedViewSize, _ texte: LayoutSubview, _ cache: Memoire) -> ProposedViewSize {
        guard s.ba, let l = p.width, l.isFinite, l > 0 else { return p }
        let une = texte.sizeThatFits(.unspecified).height, h = texte.sizeThatFits(ProposedViewSize(width: l, height: nil)).height
        guard h > une * 1.5, h < une * 6.5 else { return p }
        var bas = max(largeurDuMot(cache), l / 2), haut = l
        while haut - bas > 1 { let milieu = (bas + haut) / 2; if texte.sizeThatFits(ProposedViewSize(width: milieu, height: nil)).height > h + 0.5 { bas = milieu } else { haut = milieu } }
        return ProposedViewSize(width: haut.rounded(.up), height: p.height)
    }
    /** La ligne de base du texte, pour l'aligner avec ses voisins (« align-items: baseline »). */
    func explicitAlignment(of guide: VerticalAlignment, in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout Memoire) -> CGFloat? {
        guard guide == .firstTextBaseline || guide == .lastTextBaseline, let texte = subviews.first else { return nil }
        return bounds.minY + texte.dimensions(in: place(ProposedViewSize(width: bounds.width, height: proposal.height), cache))[guide]
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout Memoire) {
        // Déjà mis en équilibre par sa mesure, un texte garde cette largeur.
        subviews.first?.place(at: bounds.origin, anchor: .topLeading, proposal: place(ProposedViewSize(width: bounds.width, height: proposal.height), cache))
    }
}
/** Un texte que le programme calcule, dans son style. */
struct TexteCalculeHumalis: View {
    let texte: String
    let s: StyleHumalis
    init(_ texte: String, _ s: StyleHumalis) { self.texte = texte; self.s = s }
    var body: some View { Text(verbatim: texte).modifier(StyleTexteHumalis(s, mots: texte)) }
}
/** « accent » et « code » : les mots entourés de leurs signes (U+E010, U+E011, U+E012) prennent le style de leur <span> ou de leur <code>. */
struct TexteMarqueHumalis: View {
    let texte: String
    let s: StyleHumalis
    let accent: StyleHumalis?
    let code: StyleHumalis?
    @Environment(\.echelleHumalis) private var echelle
    @Environment(\.dynamicTypeSize) private var reglage
    init(_ texte: String, _ s: StyleHumalis, accent: StyleHumalis?, code: StyleHumalis?) { self.texte = texte; self.s = s; self.accent = accent; self.code = code }
    var body: some View {
        let z = echelle * reglage.lettresHumalis
        var ecrit = AttributedString(), nu = "", mot = "", sien: StyleHumalis?
        func poser() {
            guard !mot.isEmpty else { return }
            nu += mot
            var a = AttributedString(mot)
            if let sien {
                let police = policeHumalis(sien, (sien.t ?? 16) * z)
                a.font = sien.it == true ? police.italic() : police
                a.foregroundColor = (sien.c ?? [0, 0, 0, 1]).couleurHumalis
                if let fond = sien.fo?.first?.c, fond[3] > 0 { a.backgroundColor = fond.couleurHumalis }
                if sien.td == "u" { a.underlineStyle = .single }
            }
            ecrit += a; mot = ""
        }
        for c in texte {
            switch c {
            case "\u{E010}": poser(); sien = accent
            case "\u{E011}": poser(); sien = code
            case "\u{E012}": poser(); sien = nil
            default: mot.append(c)
            }
        }
        poser()
        return Text(ecrit).modifier(StyleTexteHumalis(s, mots: nu)).accessibilityLabel(Text(verbatim: nu))
    }
}
/** « text-transform: capitalize » : la première lettre de chaque mot, sans toucher aux autres. */
func motsEnCapitaleHumalis(_ texte: String) -> String {
    var debut = true
    return String(texte.flatMap { c -> [Character] in
        defer { debut = c.isWhitespace || (debut && !c.isLetter && !c.isNumber) }
        return debut && c.isLetter ? Array(String(c).uppercased()) : [c]
    })
}
/** Le texte d'un ornement (« content: "€ " ») : il se voit, VoiceOver ne le lit pas. */
struct OrnementEcritHumalis: View {
    let s: StyleHumalis
    var body: some View { if let mots = s.ct { TexteCalculeHumalis(mots, s).accessibilityHidden(true) } }
}
/** La police d'un style, à cette taille. */
func policeHumalis(_ s: StyleHumalis, _ t: CGFloat) -> Font {
    s.f == "monospace" ? .system(size: t, design: .monospaced).weight(graisseHumalis(s.g ?? 400)) : s.f.map { PolicesHumalis.police($0, s.g ?? 400, t, graisseHumalis(s.g ?? 400)) } ?? .system(size: t).weight(graisseHumalis(s.g ?? 400))
}
/** La graisse du CSS, sur l'échelle des polices du système. */
private func poidsHumalis(_ g: Double) -> CGFloat { g < 450 ? 0 : g < 550 ? 0.23 : g < 650 ? 0.3 : g < 750 ? 0.4 : 0.56 }

/**
 * La taille du texte choisie dans les réglages de l'iPhone ou de l'iPad (toujours 1 sur Mac) : les lettres et leurs lignes la suivent,
 * les boîtes gardent leurs mesures. Les mêmes rapports que le texte courant du système, deux fois plus grand au plus.
 */
extension DynamicTypeSize {
    var lettresHumalis: CGFloat {
        switch self {
        case .xSmall: return 14 / 17
        case .small: return 15 / 17
        case .medium: return 16 / 17
        case .large: return 1
        case .xLarge: return 19 / 17
        case .xxLarge: return 21 / 17
        case .xxxLarge: return 23 / 17
        case .accessibility1: return 28 / 17
        case .accessibility2: return 33 / 17
        default: return 2
        }
    }
}

/** Le texte : police, graisse, couleur, interligne, à l'échelle et à la taille choisie par la personne. */
private struct TexteDeboutHumalis: Layout {
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let t = subviews.first?.sizeThatFits(ProposedViewSize(width: proposal.height, height: nil)) ?? .zero
        return CGSize(width: t.height, height: t.width)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        subviews.first?.place(at: CGPoint(x: bounds.midX, y: bounds.midY), anchor: .center, proposal: ProposedViewSize(width: bounds.height, height: bounds.width))
    }
}

extension StyleHumalis {
    /** Un soulignement dont le CSS règle la couleur, le genre, l'épaisseur ou la distance. */
    var traitRegle: Bool { td != nil && (tdc != nil || tds != nil || tde != nil || uo != nil) }
}
/** Le soulignement (ou la barre) que le CSS règle, sous chaque ligne. */
@available(iOS 18.0, macOS 15.0, *)
struct TraitDuTexteHumalis: TextRenderer {
    let s: StyleHumalis
    let z: CGFloat
    func draw(layout: Text.Layout, in ctx: inout GraphicsContext) {
        let v = s, t = (s.t ?? 16) * z, epais = v.tde.map { $0 * z } ?? max(1, t / 16)
        let teinte = GraphicsContext.Shading.color((v.tdc ?? s.c ?? [0, 0, 0, 1]).couleurHumalis)
        for ligne in layout {
            ctx.draw(ligne)
            let b = ligne.typographicBounds, de = b.origin.x, a = de + b.width
            guard a > de else { continue }
            let y = s.td == "b" ? b.origin.y - t * 0.3 : b.origin.y + (v.uo.map { $0 * z } ?? t * 0.12) + epais / 2
            func droite(_ ou: CGFloat, _ style: StrokeStyle) { ctx.stroke(Path { $0.move(to: CGPoint(x: de, y: ou)); $0.addLine(to: CGPoint(x: a, y: ou)) }, with: teinte, style: style) }
            switch v.tds {
            case "d": droite(y, StrokeStyle(lineWidth: epais, dash: [epais * 3, epais * 2]))
            case "p": droite(y, StrokeStyle(lineWidth: epais, lineCap: .round, dash: [0.01, epais * 2]))
            case "l": droite(y, StrokeStyle(lineWidth: epais)); droite(y + epais * 2, StrokeStyle(lineWidth: epais))
            case "w":
                let pas = epais * 4
                var onde = Path(), x = de, haut = true
                onde.move(to: CGPoint(x: de, y: y))
                while x < a { onde.addQuadCurve(to: CGPoint(x: x + pas, y: y), control: CGPoint(x: x + pas / 2, y: y + (haut ? -pas : pas) * 0.75)); x += pas; haut.toggle() }
                var coupe = ctx
                coupe.clip(to: Path(CGRect(x: de, y: y - pas, width: a - de, height: pas * 2)))
                coupe.stroke(onde, with: teinte, lineWidth: epais)
            default: droite(y, StrokeStyle(lineWidth: epais))
            }
        }
    }
}

struct StyleTexteHumalis: ViewModifier {
    let s: StyleHumalis
    /** Le texte écrit, quand la page le connaît : un mot plus long que sa place reste entier. */
    let mots: String?
    @Environment(\.echelleHumalis) private var echelle
    @Environment(\.dynamicTypeSize) private var reglage
    private var z: CGFloat { echelle * reglage.lettresHumalis }
    @Environment(\.displayScale) private var pixels
    /** Une ligne de ce texte, mesurée telle que SwiftUI la dessine : la référence de l'interligne. */
    @State private var mesuree: CGFloat?
    init(_ s: StyleHumalis, mots: String? = nil) { self.s = s; self.mots = mots }

    /**
     * La hauteur d'une ligne telle que SwiftUI la dessine. Mesurée sur une ligne témoin, invisible ;
     * avant la mesure, estimée par la police (arrondie au pixel de l'écran, au point sur Mac).
     */
    private var naturelle: CGFloat {
        if let mesuree { return mesuree }
        let n = hauteurNaturelleHumalis(s, z)
        return pixels > 0 ? (n * pixels - 0.001).rounded(.up) / pixels : n
    }

    @ViewBuilder func body(content: Content) -> some View {
        // « font-size: 0 » : le texte reste pour le lecteur d'écran, mais ne prend aucune place.
        if (s.t ?? 16) <= 0 { content.frame(width: 0, height: 0).opacity(0) }
        // « writing-mode: vertical-rl » : la ligne, tournée d'un quart de tour ; sa longueur devient la hauteur.
        else if s.ev != nil { TexteDeboutHumalis { ecrit(content).rotationEffect(.degrees(90)) } }
        else if let mots, s.cm != "a", s.nw != true, s.el != true, s.lc == nil, mots.contains(where: { !$0.isWhitespace }) { MotsEntiersHumalis(texte: s.cas == "u" ? mots.uppercased() : s.cas == "m" ? motsEnCapitaleHumalis(mots) : mots, s: s, z: z) { ecrit(content) } }
        else { ecrit(content) }
    }
    /** « capitalize » : SwiftUI ne sait pas le faire, le texte est réécrit. */
    @ViewBuilder private func ecrit(_ content: Content) -> some View {
        if s.traitRegle {
            if #available(iOS 18.0, macOS 15.0, *) { mis(content).textRenderer(TraitDuTexteHumalis(s: s, z: z)) }
            // Avant, le système place le trait lui-même : il en prend la couleur.
            else { mis(content).underline(s.td == "u", color: s.tdc?.couleurHumalis).strikethrough(s.td == "b", color: s.tdc?.couleurHumalis) }
        } else { mis(content) }
    }
    /** « text-indent » : une image vide, de la largeur du retrait, ouvre la première ligne. */
    @ViewBuilder private func mis(_ content: Content) -> some View {
        if let retrait = s.ti, let mots { texte(Text(Image(size: CGSize(width: max(0, retrait * z), height: 1)) { _ in }) + Text(verbatim: s.cas == "m" ? motsEnCapitaleHumalis(mots) : mots)) }
        else if s.cas == "m", let mots { texte(Text(verbatim: motsEnCapitaleHumalis(mots))) } else { texte(content) }
    }

    private func texte<V: View>(_ content: V) -> some View {
        let t = (s.t ?? 16) * z
        var police = policeHumalis(s, t)
        if s.it == true { police = police.italic() }
        if s.nb == true { police = police.monospacedDigit() }
        let voulue: CGFloat? = s.lp.map { $0 * z } ?? s.li.map { $0 * t }
        let ecart = voulue.map { $0 - naturelle } ?? 0
        func styler(_ encre: Color) -> some View {
            let ecrit = content
                .font(police)
                .foregroundStyle(encre)
                .tracking((s.tr ?? 0) * z)
                .underline(s.td == "u" && !s.traitRegle)
                .strikethrough(s.td == "b" && !s.traitRegle)
                .textCase(s.cas == "u" ? .uppercase : s.cas == "l" ? .lowercase : nil)
                .multilineTextAlignment(s.ta == "c" ? .center : s.ta == "e" ? .trailing : .leading)
                // Sans « truncationMode » : couper par « … » est déjà l'usage, et l'écrire tenait un « champ texte long » sur une ligne.
                .lineLimit(s.nw == true || s.el == true ? 1 : s.lc)
            return Group {
                // Un interligne plus serré que la police (« line-height: 0.95 ») : lineSpacing ne descend pas sous zéro.
                // Depuis iOS 26 et macOS 26, la hauteur de ligne exacte vaut celle du CSS, sur toutes les lignes.
                if ecart < 0, let voulue {
                    if #available(iOS 26.0, macOS 26.0, *) {
                        // Le système garde le haut de la ligne et retire tout en bas ; le navigateur retire autant des deux côtés.
                        ecrit.lineHeight(.exact(points: voulue)).offset(y: ecart / 2)
                    } else {
                        ecrit.padding(.vertical, ecart / 2)
                    }
                } else {
                    ecrit.lineSpacing(ecart).padding(.vertical, ecart / 2)
                }
            }
        }
        let couleurTexte = (s.c ?? [0, 0, 0, 1]).couleurHumalis
        let decoupe = s.bct == true && ((s.fo?.isEmpty == false) || s.fi != nil || s.ic != nil)
        return Group {
            if decoupe {
                TexteDecoupeHumalis(s: s, x: ContexteDessin(z: echelle, vue: .zero), masque: styler(.white), dessus: styler(couleurTexte))
            } else {
                styler(couleurTexte)
            }
        }
            .background {
                if voulue != nil {
                    Text(verbatim: "Hg").font(police).fixedSize().hidden()
                        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { if mesuree != $0 { mesuree = $0 } }
                }
            }
    }
}

#if os(macOS)
/** Comme une maquette : pas de titre, le contenu passe sous les trois boutons. */
private struct FenetreMacDessineeHumalis: NSViewRepresentable {
    final class Vue: NSView {
        func regler() {
            guard let f = window else { return }
            f.titleVisibility = .hidden
            f.titlebarAppearsTransparent = true
            f.styleMask.insert(.fullSizeContentView)
            f.titlebarSeparatorStyle = .none
        }
        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            regler()
        }
    }
    func makeNSView(context: Context) -> Vue { Vue() }
    // SwiftUI remet le titre à chaque changement de page.
    func updateNSView(_ v: Vue, context: Context) { DispatchQueue.main.async { v.regler() } }
}
#endif

#if os(macOS)
/**
 * « dessinee pour 1440 par 900 » : la page a ces 900 points sous la barre de titre, comme dans un navigateur. La fenêtre
 * s'ouvre donc plus haute de sa barre, dans la limite de l'écran ; une taille choisie par la personne ne change pas.
 */
private struct FenetreAuDessinHumalis: NSViewRepresentable {
    let hauteur: CGFloat
    @MainActor static var reglees = NSHashTable<NSWindow>.weakObjects()
    final class Vue: NSView {
        var hauteur: CGFloat = 0
        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            DispatchQueue.main.async { [weak self] in self?.regler() }
        }
        func regler() {
            guard let f = window, !FenetreAuDessinHumalis.reglees.contains(f) else { return }
            FenetreAuDessinHumalis.reglees.add(f)
            let barre = f.frame.height - f.contentLayoutRect.height
            guard barre > 0, abs(f.frame.height - hauteur) < 1 else { return }
            var cadre = f.frame
            let ecran = f.screen?.visibleFrame ?? cadre.insetBy(dx: 0, dy: -barre)
            cadre.size.height = min(hauteur + barre, ecran.height)
            cadre.origin.y = min(max(ecran.minY, f.frame.maxY - cadre.height), ecran.maxY - cadre.height)
            f.setFrame(cadre, display: true)
        }
    }
    func makeNSView(context: Context) -> Vue { let v = Vue(); v.hauteur = hauteur; return v }
    func updateNSView(_ v: Vue, context: Context) {}
}

/** ⌘[ : la page d'avant, sans rien montrer. */
private struct RetourClavierHumalis: View {
    @Environment(\.dismiss) private var fermer
    @Environment(\.isPresented) private var ouverte
    var body: some View {
        Button("") { fermer() }.keyboardShortcut("[", modifiers: .command).disabled(!ouverte).opacity(0).accessibilityHidden(true)
    }
}

/** Sur les Mac récents, le titre de la fenêtre se montre malgré « titleVisibility ». */
private struct SansTitreHumalis: ViewModifier {
    func body(content: Content) -> some View {
        if #available(macOS 15.0, *) { content.toolbar(removing: .title) } else { content }
    }
}
#endif

func couleurHumalis(_ s: StyleHumalis) -> Color { (s.c ?? [0, 0, 0, 1]).couleurHumalis }

${BORDS_DE_PAGE_SWIFT}
func echelleDessinHumalis(_ t: CGSize, _ l: CGFloat, _ h: CGFloat) -> CGFloat { max(0.5, min(t.width / l, t.height / h)) }

#if os(iOS)
/** La fenêtre de l'application ; un widget n'en a pas, et le système lui interdit de la demander. */
@MainActor func fenetreDeLApplicationHumalis() -> UIWindow? {
    #if HUMALIS_WIDGETS
    return nil
    #else
    return UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first
    #endif
}

/**
 * « env(safe-area-inset-top) » : la barre d'état seule (l'heure, la batterie), comme dans Safari.
 * Dans une page ouverte par-dessus une autre, la zone sûre de la vue compte aussi la barre de
 * navigation ; celle de la fenêtre, non.
 */
@MainActor func zoneHautEcranHumalis(_ vue: CGFloat) -> CGFloat {
    let fenetre = fenetreDeLApplicationHumalis()
    return fenetre.map { min($0.safeAreaInsets.top, vue) } ?? vue
}

/** Le bas de l'écran sans le clavier (la barre d'accueil), lu à côté de la page : il départage les deux dans la zone sûre. */
private struct SondeDuBasHumalis: ViewModifier {
    @Binding var barre: CGFloat?
    func body(content: Content) -> some View {
        content.background {
            GeometryReader { g in Color.clear.onChange(of: g.safeAreaInsets.bottom, initial: true) { _, v in barre = v } }
                .ignoresSafeArea(.keyboard)
        }
    }
}

/** Toucher la page hors d'un bouton ou d'un champ quitte la saisie, comme dans un navigateur. Un bouton garde son toucher. */
private struct QuitterLaSaisieHumalis: ViewModifier {
    func body(content: Content) -> some View {
        content
            // Le vide de la page n'est à personne : cette couche le reçoit.
            .background { Color.clear.contentShape(Rectangle()).accessibilityHidden(true) }
            .gesture(SpatialTapGesture(coordinateSpace: .global).onEnded { toucher in
                guard let fenetre = fenetreDeLApplicationHumalis(),
                      let champ = fenetre.saisieEnCoursHumalis, !champ.convert(champ.bounds, to: nil).contains(toucher.location) else { return }
                champ.resignFirstResponder()
            })
    }
}

private extension UIView {
    /** Le champ qui a le clavier, dans cette vue. */
    var saisieEnCoursHumalis: UIView? { isFirstResponder ? self : subviews.lazy.compactMap(\.saisieEnCoursHumalis).first }
}

extension BordsDePageHumalis {
    @MainActor init(_ g: GeometryProxy, barre: CGFloat?, sousLaBarre: Bool, jusquEnBas: Bool) {
        self.init(visible: g.size.height, dessus: g.safeAreaInsets.top, heure: zoneHautEcranHumalis(g.safeAreaInsets.top), dessous: g.safeAreaInsets.bottom, barre: barre, sousLaBarre: sousLaBarre, jusquEnBas: jusquEnBas)
    }
}
#endif

/**
 * Une page dessinée. Sur Mac : toute la place, à l'échelle de la fenêtre ; « en pleine fenetre », à sa taille, sous la barre
 * de titre, et la page défile si elle est plus haute.
 * Sur iPhone et iPad : comme Safari, un pixel CSS pour un point, les « @media » suivant la largeur
 * de l'écran ; le contenu reste dans la zone sûre, le fond passe dessous, la page défile.
 */
struct PageDessineeHumalis<Contenu: View>: View {
    let largeur: CGFloat
    let hauteur: CGFloat
    var fond: StyleHumalis = .racine
    /** Son CSS lit « env(safe-area-inset-top) » : sur iPhone, la page passe sous la barre d'état. */
    var pleinEcran = false
    /** Le même, dans ces façons de voir la page seulement (une règle de téléphone ne vaut pas sur un iPad). */
    var pleinEcranParmi: [Int]? = nil
    /** Son CSS lit « env(safe-area-inset-bottom) » : sur iPhone, la page descend jusqu'au bas de l'écran. */
    var jusquEnBas = false
    /** Ce que le CSS dit de la barre de la page : cachée, fine, ses couleurs. */
    var barreDeDefilement: StyleHumalis? = nil
    /** « en pleine fenetre », sur Mac : le titre de la fenêtre. Un pixel du CSS vaut alors un point. */
    var titre: String? = nil
    @ViewBuilder let contenu: () -> Contenu
    /** Son identité, pour n'imprimer que la page de la fenêtre de devant. */
    @State private var page = PageAImprimerHumalis()
    @Environment(\.echelleFenetreHumalis) private var fenetre
    @Environment(\.colorScheme) private var theme
    @Environment(\.colorSchemeContrast) private var contraste
    @Environment(\.accessibilityReduceMotion) private var mouvementReduit
    #if os(macOS)
    var body: some View {
        // Comme sur iPhone : la page a sa propre navigation. Le bouton retour du système doublait la hauteur de la barre de titre,
        // d'une page à l'autre ; ⌘[ ramène toujours à la page d'avant.
        if let titre { aSaTaille.modifier(HoteDesFenetresHumalis()).navigationTitle(titre).navigationBarBackButtonHidden(true).background(RetourClavierHumalis()).background(FenetreAuDessinHumalis(hauteur: hauteur)) } else { aLEchelle.modifier(HoteDesFenetresHumalis()) }
    }
    private var aSaTaille: some View {
        let agrandi = AgrandissementHumalis.commun.facteur
        let papier = PlagesDessinees.imprimable ? ImpressionHumalis.commune.papier(page) : nil
        return GeometryReader { g in
            let _ = fenetre == nil ? VarianteDessinHumalis.commune.regler(g.fenetreHumalis(agrandi), theme == .dark, contraste: contraste == .increased, mouvementReduit: mouvementReduit) : ()
            ScrollView(.vertical) {
                BoiteHumalis(StyleHumalis.racine) { contenu() }
                    .surLePapierHumalis(papier, page)${css?.barres ? '\n                    .barreHumalis(barreDeDefilement ?? .racine)' : ''}
                    .environment(\.echelleHumalis, papier == nil ? agrandi : 1)
                    .environment(\.vueHumalis, papier ?? g.size)
                    .modifier(RepereEssaiHumalis(taille: fenetre == nil ? g.size : .zero, z: agrandi))
                    .frame(width: papier?.width ?? g.size.width, alignment: .topLeading)
                    .frame(minHeight: papier == nil ? g.size.height : 0, alignment: .topLeading)
                    .modifier(SuiviDuDefilementHumalis())
                    .coordinateSpace(.named("contenuHumalis"))
            }
            .coordinateSpace(.named("vueHumalis"))
            .scrollBounceBehavior(.basedOnSize)
            .scrollIndicators(barreDeDefilement?.sn == true ? .never : .automatic)
            // Une fenêtre dessinée commence sous la barre de titre : sans cette coupe, la page qui défile se voit, floue, derrière le titre.
            .frame(width: g.size.width, height: g.size.height)
            .clipped()
        }
        .overlay(alignment: .topLeading) { if papier != nil { ImpressionHumalis.commune.cliche } }
        .background { BoiteHumalis(fond) { EmptyView() } }
        .background { GeometryReader { g in Color.clear.modifier(SuiviVarianteHumalis(index: VarianteDessinHumalis.indexPour(g.fenetreHumalis(agrandi), theme == .dark, contraste: contraste == .increased, mouvementReduit: mouvementReduit))) } }
    }
    private var aLEchelle: some View {
        let agrandi = AgrandissementHumalis.commun.facteur
        let papier = PlagesDessinees.imprimable ? ImpressionHumalis.commune.papier(page) : nil
        return GeometryReader { g in
            // Dans la coquille, c'est la fenêtre entière qui choisit la variante.
            let _ = fenetre == nil ? VarianteDessinHumalis.commune.regler(g.fenetreHumalis(agrandi), theme == .dark, contraste: contraste == .increased, mouvementReduit: mouvementReduit) : ()
            // Plus haute que la fenêtre (une longue page, un texte agrandi), elle défile, comme sur le site.
            ScrollView(.vertical) {
                BoiteHumalis(StyleHumalis.racine) { contenu() }
                    .surLePapierHumalis(papier, page)${css?.barres ? '\n                    .barreHumalis(barreDeDefilement ?? .racine)' : ''}
                    // Une page à l'échelle s'y tient aussi sur le papier : son dessin entier dans la largeur de la feuille.
                    .environment(\.echelleHumalis, papier.map { $0.width / largeur } ?? fenetre ?? echelleDessinHumalis(g.size, largeur, hauteur) * agrandi)
                    .environment(\.vueHumalis, papier ?? g.size)
                    .modifier(RepereEssaiHumalis(taille: fenetre == nil ? g.size : .zero, z: fenetre ?? echelleDessinHumalis(g.size, largeur, hauteur) * agrandi))
                    .frame(width: papier?.width ?? g.size.width, alignment: .topLeading)
                    .frame(minHeight: papier == nil ? g.size.height : 0, alignment: .topLeading)
                    .modifier(SuiviDuDefilementHumalis())
                    .coordinateSpace(.named("contenuHumalis"))
            }
            .coordinateSpace(.named("vueHumalis"))
            .scrollBounceBehavior(.basedOnSize)
            .scrollIndicators(barreDeDefilement?.sn == true ? .never : .automatic)
            .frame(width: g.size.width, height: g.size.height)
        }
        .overlay(alignment: .topLeading) { if papier != nil { ImpressionHumalis.commune.cliche } }
        .ignoresSafeArea()
        .background(FenetreMacDessineeHumalis())
        .toolbarBackground(.hidden, for: .windowToolbar)
        .modifier(SansTitreHumalis())
        .background { GeometryReader { g in Color.clear.modifier(SuiviVarianteHumalis(index: VarianteDessinHumalis.indexPour(g.fenetreHumalis(agrandi), theme == .dark, contraste: contraste == .increased, mouvementReduit: mouvementReduit))) } }
    }
    #else
    @State private var barre: CGFloat?
    var body: some View {
        GeometryReader { g in
            let _ = fenetre == nil ? VarianteDessinHumalis.commune.regler(g.fenetreHumalis(), theme == .dark, contraste: contraste == .increased, mouvementReduit: mouvementReduit) : ()
            let plein = pleinEcranParmi?.contains(VarianteDessinHumalis.indexPour(g.fenetreHumalis(), theme == .dark, contraste: contraste == .increased, mouvementReduit: mouvementReduit)) ?? pleinEcran
            let bords = BordsDePageHumalis(g, barre: barre, sousLaBarre: plein && fenetre == nil, jusquEnBas: jusquEnBas && fenetre == nil)
            let papier = PlagesDessinees.imprimable ? ImpressionHumalis.commune.papier(page) : nil
            ScrollView(.vertical) {
                BoiteHumalis(StyleHumalis.racine) { contenu() }
                    .surLePapierHumalis(papier, page)${css?.barres ? '\n                    .barreHumalis(barreDeDefilement ?? .racine)' : ''}
                    .environment(\.echelleHumalis, 1)
                    .environment(\.vueHumalis, papier ?? CGSize(width: g.size.width, height: bords.hauteur))
                    .environment(\.zoneHautHumalis, bords.haut)
                    .environment(\.zoneBasHumalis, bords.bas)
                    .environment(\.jusquEnBasHumalis, jusquEnBas && fenetre == nil)
                    .modifier(RepereEssaiHumalis(taille: fenetre == nil ? g.size : .zero, z: 1))
                    .frame(width: papier?.width ?? g.size.width, alignment: .topLeading)
                    .frame(minHeight: papier == nil ? bords.hauteur : 0, alignment: .topLeading)
                    .modifier(QuitterLaSaisieHumalis())
                    .modifier(SuiviDuDefilementHumalis())
                    .coordinateSpace(.named("contenuHumalis"))
            }
            .coordinateSpace(.named("vueHumalis"))
            .scrollBounceBehavior(.basedOnSize)
            .scrollIndicators(barreDeDefilement?.sn == true ? .never : .automatic)
            .scrollDismissesKeyboard(.interactively)
            .modifier(SansVoileDeBordHumalis(bords: (plein ? Edge.Set.top : []).union(jusquEnBas ? .bottom : [])))
            // Dans la coquille, la zone sûre est déjà laissée par elle : la page n'en ajoute pas une seconde.
            // Une page qui lit « env(safe-area-inset-top) » commence au bord de l'écran, sous la barre d'état.
            // Celle qui lit « env(safe-area-inset-bottom) » finit au bord d'en bas ; clavier ouvert, à son bord à lui.
            .ignoresSafeArea(.container, edges: fenetre == nil ? (plein ? Edge.Set.top : []).union(jusquEnBas && !bords.clavier ? .bottom : []) : .vertical)
        }
        .modifier(SondeDuBasHumalis(barre: $barre))
        .overlay(alignment: .topLeading) { if PlagesDessinees.imprimable, ImpressionHumalis.commune.papier(page) != nil { ImpressionHumalis.commune.cliche } }
        .background { BoiteHumalis(fond) { EmptyView() }.ignoresSafeArea() }
        .background { GeometryReader { g in Color.clear.modifier(SuiviVarianteHumalis(index: VarianteDessinHumalis.indexPour(g.fenetreHumalis(), theme == .dark, contraste: contraste == .increased, mouvementReduit: mouvementReduit))) } }
        // Comme le site au téléphone : pas de barre du système. La page dessinée a sa propre navigation (son lien retour) ;
        // la barre, même transparente, ajoutait un bouton retour et comptait dans la zone sûre (un grand vide en haut).
        // Le balayage depuis le bord gauche ramène toujours à la page d'avant.
        .toolbar(.hidden, for: .navigationBar)
        .background(BalayageRetourHumalis())
    }
    #endif
}

/**
 * Depuis iOS 26, le système voile le haut et le bas d'une page qui défile, dans la couleur de son fond. Une page qui va d'elle-même
 * jusqu'au bord de l'écran a déjà dessiné ce qui passe sous l'heure : le voile y ferait une bande grise.
 */
private struct SansVoileDeBordHumalis: ViewModifier {
    let bords: Edge.Set
    func body(content: Content) -> some View {
        if #available(iOS 26.0, macOS 26.0, *) { content.scrollEdgeEffectHidden(!bords.isEmpty, for: bords.isEmpty ? .all : bords) } else { content }
    }
}

/**
 * L'essai au point près : lancée avec HUMALIS_ESSAI_CADRES=1, l'application écrit la place de chaque
 * élément (« CADRE id x y largeur hauteur »), mesurée depuis le coin de la page comme dans le navigateur.
 */
struct CadreEssaiHumalis: ViewModifier {
    let id: String
    static let actif = ProcessInfo.processInfo.environment["HUMALIS_ESSAI_CADRES"] == "1"
    // Dans l'arrière-plan : la mise en page de l'élément, et ce qu'il dit à sa boîte, ne changent pas.
    func body(content: Content) -> some View {
        content.background {
            if Self.actif {
                GeometryReader { g in
                    let r = g.frame(in: .named("dessinHumalis"))
                    Color.clear.onChange(of: r, initial: true) {
                        print("CADRE \(id) \(r.minX) \(r.minY) \(r.width) \(r.height)")
                        fflush(stdout)
                    }
                }
            }
        }
    }
}

/** Une boîte posée dans l'écran : sa largeur (« width: min(440px, 100vw - 32px) ») et sa place, sans le « fixed » qui la décrit. */
private func boiteSeuleHumalis(_ s: StyleHumalis) -> StyleHumalis {
    var t = s
    for k in [\StyleHumalis.to, \.ri, \.bo, \.le, \.tx, \.ty] { t[keyPath: k] = nil }
    t.ab = nil; t.fx = nil; t.ma = nil
    return t
}

private struct VoileHumalis: View {
    /** « ::backdrop » écrit par le projet ; sans lui, celui du site. */
    var style: StyleHumalis? = nil
    let fermer: (() -> Void)?
    var body: some View {
        // « ::backdrop » du site : rgb(0 0 0 / 0.45).
        ${css?.voiles ? `GeometryReader { g in
            if let style { DecorHumalis(s: style, x: ContexteDessin(z: 1, vue: g.size)) }
            else { Color.black.opacity(0.45) }
        }` : '(style.map { $0.fo?.first?.c?.couleurHumalis ?? .clear } ?? Color.black.opacity(0.45))'}.ignoresSafeArea().contentShape(Rectangle()).onTapGesture { fermer?() }.accessibilityHidden(true)
    }
}

/** « confirmer » dans une application dessinée : le <dialog class="humalis-confirmation"> du site, au-dessus de tout. */
struct QuestionDessineeHumalis: View {
    var body: some View { dedans.environment(\.echelleHumalis, AgrandissementHumalis.commun.facteur) }
    @ViewBuilder private var dedans: some View {
        let c = Confirmation.commun
        let st = StylesSysteme.table
        let _ = { Confirmation.dessinee = true }()
        GeometryReader { g in
            if let d = c.demande, let boite = st["question"] {
                ZStack {
                    #if os(macOS)
                    GardeDuClavierHumalis().accessibilityHidden(true)
                    #endif
                    VoileHumalis${css?.voiles ? '(style: st["question-voile"])' : ''} { c.repondre(false) }
                    // Échap refuse, comme sur le site.
                    Button("") { c.repondre(false) }.keyboardShortcut(.cancelAction).opacity(0).accessibilityHidden(true)
                    BoiteHumalis(boiteSeuleHumalis(boite)) {
                        Text(verbatim: d.question).modifier(StyleTexteHumalis(st["question-texte"] ?? .racine)).itemHumalis(st["question-texte"] ?? .racine)
                        BoiteHumalis(st["question-boutons"] ?? .racine) {
                            Button { c.repondre(false) } label: { BoiteHumalis(st["question-non"] ?? .racine) { Text(verbatim: d.non).modifier(StyleTexteHumalis(st["question-non"] ?? .racine)) }.modifier(CibleTactileHumalis()) }
                                .buttonStyle(BoutonDessineHumalis()).itemHumalis(st["question-non"] ?? .racine)
                            Button { c.repondre(true) } label: { BoiteHumalis(st["question-oui"] ?? .racine) { Text(verbatim: d.oui).modifier(StyleTexteHumalis(st["question-oui"] ?? .racine)) }.modifier(CibleTactileHumalis()) }
                                .buttonStyle(BoutonDessineHumalis()).itemHumalis(st["question-oui"] ?? .racine)
                        }
                        .itemHumalis(st["question-boutons"] ?? .racine)
                    }
                    .frame(width: boite.la?.en(g.size.width, ContexteDessin(z: AgrandissementHumalis.commun.facteur, vue: g.size)))
                    // La hauteur de son contenu, comme un <dialog>.
                    .fixedSize(horizontal: boite.la == nil, vertical: boite.ha == nil)
                    .accessibilityElement(children: .contain)
                    .accessibilityAddTraits(.isModal)
                }
                .frame(width: g.size.width, height: g.size.height)
                .environment(\.vueHumalis, g.size)
                .transition(.opacity)
            }
        }
        .animation(.easeOut(duration: 0.15), value: c.demande == nil)
    }
}

/** La pile des messages, « .humalis-messages » du site : en haut de l'écran, au milieu ; ou contre le bord que son CSS nomme (« right » sans « left », ou l'inverse). */
struct PileMessagesDessineeHumalis: View {
    /// L'écran se mesure après la mise en page : un « GeometryReader » posé ici sur la navigation la ferait dépendre d'elle-même (une page vide).
    @State private var ecran = CGSize.zero
    var body: some View { dedans.environment(\.echelleHumalis, AgrandissementHumalis.commun.facteur) }
    @ViewBuilder private var dedans: some View {
        let st = StylesSysteme.table
        Color.clear.onGeometryChange(for: CGSize.self) { $0.size } action: { ecran = $0 }.overlay(alignment: .top) {
            if ecran.width > 0, let pile = st["messages"] {
                let x = ContexteDessin(z: AgrandissementHumalis.commun.facteur, vue: ecran)
                let droite = pile.le == nil ? pile.ri?.en(ecran.width, x) : nil
                let gauche = pile.ri == nil && pile.tx == nil ? pile.le?.en(ecran.width, x) : nil
                BoiteHumalis(boiteSeuleHumalis(pile)) {
                    ForEach(Messages.commun.liste) { m in
                        let cle = "message-\(m.genre)"
                        let boite = st[cle] ?? .racine
                        BoiteHumalis(boite) {
                            if let avant = st["\(cle)-avant"] { BoiteHumalis(avant) { EmptyView() }.itemHumalis(avant) }
                            Text(verbatim: m.texte).modifier(StyleTexteHumalis(st["\(cle)-texte"] ?? .racine)).itemHumalis(st["\(cle)-texte"] ?? .racine)
                            if let action = m.action {
                                ${css?.actionMessage ? String.raw`let styleAction = st["\(cle)-action"] ?? boite
                                Button { Messages.commun.fermer(m.id); Task { await action.faire() } } label: {
                                    BoiteHumalis(styleAction) { Text(verbatim: action.libelle).modifier(StyleTexteHumalis(styleAction)) }.modifier(CibleTactileHumalis())
                                }.buttonStyle(BoutonDessineHumalis()).itemHumalis(styleAction)` : 'Button(action.libelle) { Messages.commun.fermer(m.id); Task { await action.faire() } }.buttonStyle(BoutonDessineHumalis()).modifier(StyleTexteHumalis(boite))'}
                            }
                            Button { Messages.commun.fermer(m.id) } label: { BoiteHumalis(st["\(cle)-fermer"] ?? .racine) { Text(verbatim: "×").modifier(StyleTexteHumalis(st["\(cle)-fermer"] ?? .racine)) } }
                                .buttonStyle(BoutonDessineHumalis()).modifier(CibleTactileHumalis()).itemHumalis(st["\(cle)-fermer"] ?? .racine)
                                .accessibilityLabel(Text(verbatim: "Fermer le message"))
                        }
                        .itemHumalis(boite)
                        .modifier(SecousseMessageHumalis(repetitions: m.repetitions))
                        .transition(.move(edge: droite != nil ? .trailing : gauche != nil ? .leading : .top).combined(with: .opacity))
                        .identifiantHumalis("message")
                    }
                }
                .frame(width: pile.la?.en(ecran.width, x) ?? min(512 * x.z, ecran.width - 32), height: hauteurPileHumalis(pile, ecran.height, x))
                // Sans hauteur ni « bottom » (la feuille de base), la liste a la hauteur de ses messages, comme sur le site.
                .fixedSize(horizontal: false, vertical: hauteurPileHumalis(pile, ecran.height, x) == nil)
                .padding(.top, pile.to?.en(ecran.height, x) ?? 16)
                .padding(.trailing, droite ?? 0)
                .padding(.leading, gauche ?? 0)
                .frame(maxWidth: .infinity, alignment: droite != nil ? .topTrailing : gauche != nil ? .topLeading : .top)
                .environment(\.vueHumalis, ecran)
                .animation(.default, value: Messages.commun.liste.map(\.id))
            }
        }
        .allowsHitTesting(!Messages.commun.liste.isEmpty)
    }
}

/** La hauteur de la pile des messages : la sienne (« height »), ou celle que laissent « top » et « bottom » ensemble ; sinon aucune. */
private func hauteurPileHumalis(_ pile: StyleHumalis, _ ecran: CGFloat, _ x: ContexteDessin) -> CGFloat? {
    if let h = pile.ha?.en(ecran, x) { return h }
    guard let haut = pile.to?.en(ecran, x), let bas = pile.bo?.en(ecran, x) else { return nil }
    return max(0, ecran - haut - bas)
}

#if os(macOS)
/** Une fenêtre ouverte, posée par la page au-dessus d'elle-même. */
/** La fenêtre garde l'environnement de là où elle est écrite, sauf le thème : il peut changer pendant qu'elle est ouverte (son propre bouton « Sombre »). */
struct FenetrePoseeHumalis: Identifiable { let id: UUID; let vue: @MainActor (ColorScheme) -> AnyView }
struct CleFenetresHumalis: PreferenceKey {
    nonisolated(unsafe) static let defaultValue: [FenetrePoseeHumalis] = []
    static func reduce(value: inout [FenetrePoseeHumalis], nextValue: () -> [FenetrePoseeHumalis]) { value += nextValue() }
}
/**
 * Tab reste dans la fenêtre ouverte, comme dans un <dialog> : il va d'une de ses saisies à l'autre, jamais à celles de la page derrière.
 * À l'ouverture, la première prend le curseur ; à la fermeture, il revient où il était. Avec l'accès complet au clavier, macOS parcourt aussi les boutons.
 */
private struct GardeDuClavierHumalis: NSViewRepresentable {
    final class Repere: NSView {
        private var moniteur: Any?
        private weak var avant: NSView?
        private weak var fenetre: NSWindow?
        override func hitTest(_ point: NSPoint) -> NSView? { nil }
        override func viewWillMove(toWindow nouvelle: NSWindow?) {
            super.viewWillMove(toWindow: nouvelle)
            if let nouvelle, moniteur == nil {
                (fenetre, avant) = (nouvelle, Self.saisie(nouvelle))
                DispatchQueue.main.async { [weak self] in if let self, let window, let premiere = self.saisies(window)?.first { window.makeFirstResponder(premiere) } }
                moniteur = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] e in self.map { $0.passer(e) ? nil : e } ?? e }
            } else if nouvelle == nil, let moniteur {
                NSEvent.removeMonitor(moniteur)
                self.moniteur = nil
                DispatchQueue.main.async { [weak fenetre, weak avant] in if let fenetre, let avant, avant.window === fenetre, Self.saisie(fenetre) == nil { fenetre.makeFirstResponder(avant) } }
            }
        }
        private static func saisie(_ f: NSWindow) -> NSView? { (f.firstResponder as? NSTextView).flatMap { $0.isFieldEditor ? $0.delegate as? NSView : $0 } }
        /** Celles de la fenêtre, dans l'ordre ; rien si une autre est ouverte par-dessus. */
        private func saisies(_ f: NSWindow) -> [NSView]? {
            guard let racine = f.contentView else { return nil }
            var lues: [NSView] = [], derniere: Repere?
            // Les vues se suivent dans l'ordre où elles sont peintes : celles d'après ce repère sont dans la fenêtre.
            func parcourir(_ v: NSView) {
                if v.isHidden { return }
                if let r = v as? Repere { derniere = r; lues = [] } else if let t = v as? NSTextField, t.isEditable, t.isEnabled { lues.append(t) } else if let t = v as? NSTextView, t.isEditable, !t.isFieldEditor { lues.append(t) }
                v.subviews.forEach(parcourir)
            }
            parcourir(racine)
            guard derniere === self else { return nil }
            // De haut en bas, puis dans le sens de la lecture.
            func avant(_ a: NSView, _ b: NSView) -> Bool {
                let ici = a.convert(a.bounds, to: nil), la = b.convert(b.bounds, to: nil)
                return abs(ici.midY - la.midY) > 4 ? ici.midY > la.midY : ici.minX < la.minX
            }
            return lues.sorted(by: avant)
        }
        /** Vrai : la touche est prise. */
        private func passer(_ e: NSEvent) -> Bool {
            guard let window, e.window === window, e.keyCode == 48, e.modifierFlags.isDisjoint(with: [.command, .control, .option]), let saisies = saisies(window) else { return false }
            let ici = Self.saisie(window)
            // Dans une zone de texte, Tab s'écrit ou garde le sens que la page lui donne.
            if ici is NSTextView, saisies.contains(where: { $0 === ici }) { return false }
            guard !saisies.isEmpty else { return true }
            let pas = e.modifierFlags.contains(.shift) ? -1 : 1, rang = saisies.firstIndex { $0 === ici }
            // Accès complet au clavier : macOS passe aussi par les boutons. S'il arrive à une saisie de la page, le tour de la fenêtre recommence.
            if NSApplication.shared.isFullKeyboardAccessEnabled {
                DispatchQueue.main.async { [weak window] in
                    if let window, let la = Self.saisie(window), !saisies.contains(where: { $0 === la }) { window.makeFirstResponder(pas > 0 ? saisies.first : saisies.last) }
                }
                return false
            }
            window.makeFirstResponder(saisies[((rang ?? (pas > 0 ? -1 : 0)) + pas + saisies.count) % saisies.count])
            return true
        }
    }
    func makeNSView(context: Context) -> Repere { Repere() }
    func updateNSView(_ v: Repere, context: Context) {}
}
/** La page, et les fenêtres qu'elle a ouvertes par-dessus. */
private struct HoteDesFenetresHumalis: ViewModifier {
    @Environment(\.colorScheme) private var theme
    func body(content: Content) -> some View {
        let theme = theme
        content
            .focusEffectDisabled()
            .overlayPreferenceValue(CleFenetresHumalis.self) { posees in ZStack { ForEach(posees) { $0.vue(theme) } } }
    }
}
#endif

#if os(iOS)
/**
 * Un lien ou une redirection depuis une fenêtre : elle part d'abord, la page s'ouvre ensuite. Les deux ensemble, la fenêtre restait figée
 * à l'écran le temps de préparer la page : le doigt sentait son appui et rien ne bougeait.
 */
@MainActor enum FenetresOuvertesHumalis {
    private static var ouvertes: [UUID: () -> Void] = [:]
    private static var suite: (() -> Void)?
    static func ouverte(_ id: UUID, fermer: @escaping () -> Void) { ouvertes[id] = fermer }
    static func partie(_ id: UUID) {
        ouvertes[id] = nil
        // Deux images de l'écran : sans elles, la page se préparerait avant que le départ de la fenêtre ne se voie.
        if ouvertes.isEmpty, suite != nil { Task { try? await Task.sleep(for: .milliseconds(34)); if ouvertes.isEmpty { continuer() } } }
    }
    /** Vrai si une fenêtre était là : elle se ferme, puis la suite se fait. */
    static func fermerPuis(_ ensuite: @escaping () -> Void) -> Bool {
        if ouvertes.isEmpty { return false }
        suite = ensuite
        for fermer in ouvertes.values { fermer() }
        // Une fenêtre qui ne dirait jamais son départ ne retient pas la page.
        Task { try? await Task.sleep(for: .milliseconds(400)); if suite != nil { ouvertes = [:]; continuer() } }
        return true
    }
    private static func continuer() {
        guard let ensuite = suite else { return }
        suite = nil
        ensuite()
    }
}
#endif

/** Une fenêtre d'une page dessinée : le <dialog class="humalis-fenetre"> du site, centré sur le voile. */
/**
 * Le début d'un menu long de « taille » dans une place de « toute » points, à huit points des bords au moins. « contre » : le bouton ; s'il n'y a
 * pas la place de ce côté-ci, le menu passe de l'autre, avec le même écart.
 */
func placeDansLEcranHumalis(_ debut: CGFloat, _ taille: CGFloat, _ toute: CGFloat, contre: (CGFloat, CGFloat)?) -> CGFloat {
    let marge: CGFloat = 8, tient = { (d: CGFloat) in d >= marge && d + taille <= toute - marge }
    if tient(debut) { return debut }
    if let (haut, bas) = contre {
        let autre = haut + bas - debut - taille
        if tient(autre) { return autre }
    }
    return max(marge, min(debut, toute - marge - taille))
}

struct FenetreDessineeHumalis<Contenu: View>: View {
    @Binding var ouverte: Bool
    let titre: String
    var description: String? = nil
    var obligatoire = false
    let boite: StyleHumalis
    let styles: [String: StyleHumalis]
    @ViewBuilder let contenu: () -> Contenu
    @Environment(\.echelleHumalis) private var z
    @Environment(\.vueHumalis) private var vue
    #if os(macOS)
    @Environment(\.self) private var environnement
    @State private var id = UUID()
    #else
    @Environment(\.zoneHautHumalis) private var zoneHaut
    @Environment(\.jusquEnBasHumalis) private var jusquEnBas
    @State private var barre: CGFloat?
    @State private var id = UUID()
    #endif

    /** La taille du menu une fois posé : elle dit s'il tient de ce côté du bouton. */
    @State private var pose = CGSize.zero

    /** Où commence un bord mesuré sur un élément nommé (« bottom: anchor(top) ») ; rien : il n'est pas à l'écran. 0 pour un bord de l'écran. */
    private func depart(_ i: Int, _ t: CGSize, _ origine: CGPoint) -> CGFloat? {
        guard let part = boite.xc?[i] else { return 0 }
        guard let cadre = boite.xa.flatMap({ AncresDuCssHumalis.commun.cadre($0) }) else { return nil }
        let ici = i == 0 || i == 2 ? cadre.minY - origine.y + part * cadre.height : cadre.minX - origine.x + part * cadre.width
        return i == 2 ? t.height - ici : i == 1 ? t.width - ici : ici
    }

    /**
     * « position: fixed » avec un bord choisi (« inset: auto auto 82px 14px ») : la fenêtre se pose là, sinon au milieu. « position-anchor » :
     * contre l'élément nommé, qu'elle suit.
     */
    private func place(_ x: ContexteDessin, _ t: CGSize, _ origine: CGPoint) -> (Alignment, EdgeInsets) {
        let libre = { (i: Int) in boite.ma?[i].auto != true }
        // Le bord, puis la marge : « margin-top: 12vh; margin-bottom: auto » pose la fenêtre en haut.
        let au = { (bord: MesureHumalis?, i: Int, taille: CGFloat) -> CGFloat? in
            guard libre(i), let d = depart(i, t, origine), let m = bord?.en(taille, x) else { return nil }
            return d + m + (boite.ma?[i].m?.en(t.width, x) ?? 0)
        }
        let gauche = au(boite.le, 3, t.width), droite = au(boite.ri, 1, t.width), haut = au(boite.to, 0, t.height), bas = au(boite.bo, 2, t.height)
        // Contre un bouton, le menu reste dans l'écran : de l'autre côté du bouton s'il n'y tient pas, sinon contre le bord.
        if boite.xc != nil, let cadre = boite.xa.flatMap({ AncresDuCssHumalis.commun.cadre($0) }), pose != .zero, gauche != nil || droite != nil, haut != nil || bas != nil {
            let c = cadre.offsetBy(dx: -origine.x, dy: -origine.y), voulue = CGPoint(x: gauche ?? t.width - droite! - pose.width, y: haut ?? t.height - bas! - pose.height)
            let y = placeDansLEcranHumalis(voulue.y, pose.height, t.height, contre: (c.minY, c.maxY)), px = placeDansLEcranHumalis(voulue.x, pose.width, t.width, contre: nil)
            return (.topLeading, EdgeInsets(top: y, leading: px, bottom: 0, trailing: 0))
        }
        let h: HorizontalAlignment = gauche != nil && droite == nil ? .leading : droite != nil && gauche == nil ? .trailing : .center
        let v: VerticalAlignment = haut != nil && bas == nil ? .top : bas != nil && haut == nil ? .bottom : .center
        return (Alignment(horizontal: h, vertical: v), EdgeInsets(top: v == .top ? haut! : 0, leading: h == .leading ? gauche! : 0, bottom: v == .bottom ? bas! : 0, trailing: h == .trailing ? droite! : 0))
    }

    private var dialogue: some View {
        GeometryReader { g in
            #if os(iOS)
            // La même place que la page : sous la barre d'état et jusqu'en bas si elle y va, et au-dessus du clavier.
            let bords = BordsDePageHumalis(g, barre: barre, sousLaBarre: zoneHaut > 0, jusquEnBas: jusquEnBas)
            let vue = CGSize(width: g.size.width, height: bords.hauteur)
            let x = ContexteDessin(z: z, vue: vue, zoneHaut: bords.haut, zoneBas: bords.bas)
            #else
            let vue = g.size
            let x = ContexteDessin(z: z, vue: vue)
            #endif
            let ici = g.frame(in: .global).origin
            #if os(iOS)
            let (coin, marges) = place(x, vue, CGPoint(x: ici.x, y: zoneHaut > 0 ? 0 : ici.y))
            #else
            let (coin, marges) = place(x, vue, ici)
            #endif
            ZStack {
                #if os(macOS)
                GardeDuClavierHumalis().accessibilityHidden(true)
                #endif
                VoileHumalis(style: styles["voile"], fermer: obligatoire ? nil : { ouverte = false })
                #if os(macOS)
                if !obligatoire { Button("") { ouverte = false }.keyboardShortcut(.cancelAction).opacity(0).accessibilityHidden(true) }
                #endif
                ScrollView {
                    BoiteHumalis(boiteSeuleHumalis(boite.aLaTaille(boite.xa.flatMap { AncresDuCssHumalis.commun.cadre($0) }?.size, z))) {
                        BoiteHumalis(styles["contenu"] ?? .racine) {
                            // Dans sa boîte : un titre que le CSS cache (un point de côté, « opacity: 0 ») reste lu par VoiceOver sans rien laisser voir.
                            BoiteHumalis(styles["titre"] ?? .racine) { Text(verbatim: titre).modifier(StyleTexteHumalis(styles["titre"] ?? .racine)).accessibilityAddTraits(.isHeader) }.itemHumalis(styles["titre"] ?? .racine)
                            if let description { BoiteHumalis(styles["description"] ?? .racine) { Text(verbatim: description).modifier(StyleTexteHumalis(styles["description"] ?? .racine)) }.itemHumalis(styles["description"] ?? .racine) }
                            contenu()
                            if !obligatoire {
                                Button { ouverte = false } label: { BoiteHumalis(styles["fermer"] ?? .racine) { Text(verbatim: "×").modifier(StyleTexteHumalis(styles["fermer"] ?? .racine)) } }
                                    .buttonStyle(BoutonDessineHumalis()).modifier(CibleTactileHumalis()).itemHumalis(styles["fermer"] ?? .racine)
                                    .accessibilityLabel(Text(verbatim: "Fermer"))
                            }
                        }
                        .itemHumalis(styles["contenu"] ?? .racine)
                    }
                    .fixedSize(horizontal: true, vertical: true)
                    .onGeometryChange(for: CGSize.self) { $0.size } action: { pose = $0 }
                    #if os(iOS)
                    .modifier(QuitterLaSaisieHumalis())
                    #endif
                    .padding(marges)
                    .frame(maxWidth: .infinity, minHeight: vue.height, alignment: coin)
                    // À côté de la fenêtre, dans la page : un clic ferme, comme sur le voile.
                    .background { Color.clear.contentShape(Rectangle()).onTapGesture { if !obligatoire { ouverte = false } } }
                }
                .scrollBounceBehavior(.basedOnSize)
                #if os(iOS)
                .scrollDismissesKeyboard(.interactively)
                .ignoresSafeArea(.container, edges: (zoneHaut > 0 ? Edge.Set.top : []).union(jusquEnBas && !bords.clavier ? .bottom : []))
                #endif
            }
            .environment(\.echelleHumalis, z)
            .environment(\.vueHumalis, vue)
            #if os(iOS)
            .environment(\.zoneHautHumalis, bords.haut)
            .environment(\.zoneBasHumalis, bords.bas)
            #endif
            .accessibilityAddTraits(.isModal)
            .onExitCommandHumalis { if !obligatoire { ouverte = false } }
            .id(x.z)
        }
        #if os(iOS)
        .modifier(SondeDuBasHumalis(barre: $barre))
        #endif
    }

    var body: some View {
        Color.clear.frame(width: 0, height: 0)
            #if os(iOS)
            .fullScreenCover(isPresented: $ouverte) {
                dialogue.presentationBackground(.clear)
                    .onAppear { FenetresOuvertesHumalis.ouverte(id) { ouverte = false } }
                    .onDisappear { FenetresOuvertesHumalis.partie(id) }
            }
            .transaction { $0.disablesAnimations = true }
            #else
            // Comme le <dialog> du site : par-dessus la page entière, dans la même fenêtre, à la taille de son CSS.
            .preference(key: CleFenetresHumalis.self, value: ouverte ? [FenetrePoseeHumalis(id: id) { theme in AnyView(dialogue.environment(\.colorScheme, theme).environment(\.self, environnement)) }] : [])
            #endif
            // Un lien de la fenêtre ouvre une autre page : comme sur le web, la fenêtre ne reste pas par-dessus.
            .onChange(of: Routeur.commun.chemin) { _, _ in if ouverte { ouverte = false } }
    }
}

extension View {
    /** Échap ferme, sur Mac et au clavier de l'iPad. */
    @ViewBuilder func onExitCommandHumalis(_ faire: @escaping () -> Void) -> some View {
        #if os(macOS)
        onExitCommand(perform: faire)
        #else
        self
        #endif
    }
}


/** Le repère de l'essai : la taille de la vue et l'échelle du dessin. */
private struct RepereEssaiHumalis: ViewModifier {
    let taille: CGSize
    let z: CGFloat
    private static var page = ProcessInfo.processInfo.environment["HUMALIS_ESSAI_PAGE"]
    func body(content: Content) -> some View {
        if CadreEssaiHumalis.actif && taille != .zero {
            content
                .coordinateSpace(.named("dessinHumalis"))
                .onChange(of: taille, initial: true) {
                    print("VUE \(taille.width) \(taille.height) \(z)")
                    fflush(stdout)
                    // « HUMALIS_ESSAI_PAGE=/panier » : l'essai mesure une autre page que la première.
                    if let page = Self.page { Self.page = nil; Routeur.commun.allerVers(page) }
                }
        } else {
            content
        }
    }
}

/**
 * Une saisie d'une page dessinée : sans le cadre du système, dans la boîte que son CSS décrit.
 * « lignes » au-delà de 1 : une zone de texte qui garde la place de ses lignes, comme <textarea rows>.
 */
${css?.selection ? SELECTION_SWIFT : ''}struct SaisieDessineeHumalis: View {${css?.redimensionnable ? HAUTEUR_SWIFT : ''}
    let s: StyleHumalis
    @Binding var texte: String
    var indice: String? = nil
    var lignes = 1
    var clavier: ClavierHumalis = .texte
    var secret = false
    var nouveau = false
    var code = false
    /** Le nom lu par VoiceOver quand la page cache le libellé (« .humalis-champ > span:first-child »). */
    var nom: String? = nil

    /** Le gris du texte indicatif d'un navigateur. */
    private var invite: Text? { indice.map { Text(verbatim: $0).foregroundStyle(s.ph?.couleurHumalis ?? Color(white: 0.46)) } }

    @State private var visible = false
    /** Comme sur le site : l'œil est dans le champ, à droite, et le texte s'arrête avant lui. */
    private var placeDeLOeil: CGFloat { max(0, 44 - (s.pa?[1] ?? 0) - (s.bd?[1]?.e ?? 0)) * z }

    @ViewBuilder private var saisie: some View {
        if secret && visible {
            TextField("", text: $texte, prompt: invite)
                #if os(iOS)
                .textContentType(nouveau ? .newPassword : .password).textInputAutocapitalization(.never).autocorrectionDisabled()
                #endif
        } else if secret {
            SecureField("", text: $texte, prompt: invite)
                #if os(iOS)
                .textContentType(nouveau ? .newPassword : .password)
                #endif
        } else if lignes > 1 && s.au == true {
            // « field-sizing: content » : la zone a la hauteur de son texte, et défile au-delà de sa hauteur la plus grande.
            TextField("", text: $texte, prompt: invite, axis: .vertical).lineLimit(1...lignesAuPlus)
        } else if lignes > 1 {
            TextField("", text: $texte, prompt: invite, axis: .vertical).lineLimit(${css?.redimensionnable ? 's.vertical == true ? max(1, Int(hauteur / hauteurLigneHumalis(s, lettres))) : ' : ''}lignes, reservesSpace: true)
                .modifier(ZoneDeCodeHumalis(actif: code, texte: $texte))
        } else {
            TextField("", text: $texte, prompt: invite).clavierHumalis(clavier)
        }
    }

    @Environment(\.echelleHumalis) private var z
    @Environment(\.dynamicTypeSize) private var reglage
    /** L'échelle des lettres : celle de la page, et la taille du texte choisie par la personne. */
    private var lettres: CGFloat { z * reglage.lettresHumalis }
    @FocusState private var actif: Bool
    private var auContenu: Bool { lignes > 1 && s.au == true }
    private var lignesAuPlus: Int { s.hM?.p.map { Swift.max(1, Int($0 * z / hauteurLigneHumalis(s, lettres))) } ?? 200 }

    var body: some View {
        BoiteHumalis(s) {
            // Comme une saisie du navigateur : exactement ses lignes de « line-height », pas la hauteur du système.
            saisie
                .modifier(NomDeSaisieHumalis(nom: nom))${css?.selection ? '\n                .modifier(SelectionDuChamp(s: s, actif: actif))' : ''}
                .textFieldStyle(.plain)
                .focused($actif)
                .modifier(StyleTexteHumalis(s))
                ${css?.redimensionnable ? '.frame(minHeight: auContenu ? hauteurLigneHumalis(s, lettres) : hauteur, maxHeight: auContenu ? nil : hauteur)' : '.frame(minHeight: hauteurLigneHumalis(s, lettres) * CGFloat(auContenu ? 1 : lignes), maxHeight: auContenu ? nil : hauteurLigneHumalis(s, lettres) * CGFloat(lignes))'}
                .padding(.trailing, secret ? placeDeLOeil : 0)
                // Un champ prend toute sa boîte, une vingtaine de lettres quand rien ne dit sa largeur. À la taille de
                // son texte, un mot de passe caché n'aurait aucune place : le système lui donne une largeur nulle.
                .frame(minWidth: 0, idealWidth: 10 * (s.t ?? 16) * lettres, maxWidth: .infinity, alignment: .leading)
                .itemHumalis(.ligne)
        }
        // Comme dans le navigateur : toucher la boîte, même hors de la ligne de texte, y met le curseur. Un geste
        // simultané laisse au champ les siens (le menu Coller, la loupe, la sélection).
        .contentShape(Rectangle())
        .simultaneousGesture(TapGesture().onEnded { actif = true })${css?.redimensionnable ? '\n        .overlay(alignment: .bottomTrailing) { poignee }' : ''}
        .overlay(alignment: .trailing) {
            if secret {
                OeilHumalis(visible: $visible)
                    .font(.system(size: 15 * z)).foregroundStyle(couleurHumalis(s).opacity(visible ? 1 : 0.7))
                    .frame(width: 36 * z, height: 36 * z).padding(.trailing, 4 * z)
                    // Le champ montré n'est pas le même que le champ caché : le curseur y revient, à la fin du texte.
                    .onChange(of: visible) {
                        guard actif else { return }
                        Task {
                            actif = true
                            #if os(macOS)
                            // Un champ du Mac qui prend le focus sélectionne tout : la frappe suivante effacerait le mot de passe.
                            try? await Task.sleep(for: .milliseconds(50))
                            if let editeur = NSApp.keyWindow?.firstResponder as? NSTextView, editeur.isFieldEditor { editeur.setSelectedRange(NSRange(location: editeur.string.utf16.count, length: 0)) }
                            #endif
                        }
                    }
            }
        }
        .itemHumalis(s)
    }
}

/** L'état d'un élément dont un style dépend : le pointeur est dessus, ou il a le focus. */
${css?.focusDistinct ? FOCUS_SWIFT : ''}struct EtatDeVueHumalis { var survol = false; var focus = false${css?.focusDistinct ? '; var focusVisible = false; var focusDedans = false' : ''}${css?.appuis.size ? '; var appui = false; var appuiCss: Binding<Bool> = .constant(false)' : ''} }

/** L'élément et ce qu'il contient, écrits d'après son état (« :hover », « :focus », « :focus-within »). */
struct EtatVueHumalis<Contenu: View>: View {
    @ViewBuilder let contenu: (EtatDeVueHumalis) -> Contenu
    @State private var survol = false${css?.appuis.size ? '\n    @State private var appui = false' : ''}
    @FocusState private var focus: Bool${css?.focusDistinct ? ETAT_FOCUS : ''}
    var body: some View {
        contenu(EtatDeVueHumalis(survol: survol, focus: ${css?.focusDistinct ? '!groupe && focus, focusVisible: !groupe && visible, focusDedans: focus || dedans' : 'focus'}${css?.appuis.size ? ', appui: appui, appuiCss: $appui' : ''}))
            .contentShape(Rectangle())
            .onHover { survol = $0 }
            .focused($focus)${css?.focusDistinct ? SUIVI_FOCUS : ''}
    }
}

/** La largeur du contenu d'un bloc, en pixels du CSS (« @container »). */
struct LargeurDeVueHumalis {
    let l: CGFloat
    func auPlus(_ v: CGFloat) -> Bool { l <= v + 0.01 }
    func auMoins(_ v: CGFloat) -> Bool { l >= v - 0.01 }
    func moinsDe(_ v: CGFloat) -> Bool { !auMoins(v) }
    func plusDe(_ v: CGFloat) -> Bool { !auPlus(v) }
}
/** Un bloc dont la largeur change ce qu'il contient : il se mesure. Avant la première mesure, celle de la page, le plus souvent la bonne réponse. */
struct LargeurVueHumalis<Contenu: View>: View {
    let s: StyleHumalis
    @ViewBuilder let contenu: (LargeurDeVueHumalis) -> Contenu
    @Environment(\.echelleHumalis) private var z
    @Environment(\.vueHumalis) private var vue
    @State private var mesuree: CGFloat?
    init(_ s: StyleHumalis, @ViewBuilder contenu: @escaping (LargeurDeVueHumalis) -> Contenu) { self.s = s; self.contenu = contenu }
    private var autour: CGFloat {
        let x = ContexteDessin(z: z, vue: vue, zoneHaut: 0, zoneBas: 0), pa = s.pa ?? [0, 0, 0, 0]
        return [1, 3].reduce(CGFloat(0)) { $0 + (s.pm?[$1].map { max(0, $0.en(vue.width, x) ?? 0) } ?? pa[$1] * z) + s.bordsEp[$1] * z }
    }
    var body: some View {
        contenu(LargeurDeVueHumalis(l: ((mesuree ?? vue.width) - autour) / max(z, 0.01)))
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { mesuree = $0 }
    }
}

/** Un bouton qui peut être bloqué : son CSS (« :disabled ») dit son allure, le système n'y ajoute rien. */
struct BoutonDessineHumalis: ButtonStyle {${css?.contours ? '\n    var contourCss = false' : ''}${css?.appuis.size ? '\n    var appuiCss: Binding<Bool>? = nil' : ''}
    func makeBody(configuration: ButtonStyleConfiguration) -> some View { CorpsDeBoutonHumalis(${css?.contours ? 'contourCss: contourCss, ' : ''}${css?.appuis.size ? 'appuiCss: appuiCss, ' : ''}configuration: configuration) }
}

#if os(macOS)
/** Un bouton dont un « ::before » peut dépasser : sur Mac, un bouton ne répond jamais hors de sa boîte, l'ornement le déclenche lui-même. */
struct BoutonQuiDepasseHumalis: PrimitiveButtonStyle {
    func makeBody(configuration: PrimitiveButtonStyleConfiguration) -> some View {
        Button(configuration).buttonStyle(BoutonDessineHumalis())
            .overlayPreferenceValue(CleOrnementsTouches.self) { ornements in
                if !ornements.isEmpty {
                    GeometryReader { g in
                        ForEach(ornements.indices, id: \.self) { i in
                            let r = g[ornements[i]]
                            Color.clear.contentShape(Rectangle()).frame(width: r.width, height: r.height).onTapGesture { configuration.trigger() }.offset(x: r.minX, y: r.minY)
                        }
                    }
                    .accessibilityHidden(true)
                }
            }
            .transformPreference(CleOrnementsTouches.self) { $0 = [] }
    }
}
#endif

/** L'anneau du clavier suit les coins, comme « :focus-visible » : rien après un clic, ni après une fenêtre qui se ferme. */
private struct CorpsDeBoutonHumalis: View {${css?.contours ? '\n    var contourCss: Bool' : ''}${css?.appuis.size ? '\n    var appuiCss: Binding<Bool>?' : ''}
    let configuration: ButtonStyleConfiguration
    #if os(macOS)
    @Environment(\.isFocused) private var focus
    @State private var clavier = false
    var body: some View {
        configuration.label${css?.appuis.size ? '.opacity(configuration.isPressed && appuiCss == nil ? 0.75 : 1).onChange(of: configuration.isPressed) { _, presse in appuiCss?.wrappedValue = presse }.onDisappear { appuiCss?.wrappedValue = false }' : '.opacity(configuration.isPressed ? 0.75 : 1)'}
            .overlay { if focus && clavier${css?.contours ? ' && !contourCss' : ''} { RoundedRectangle(cornerRadius: 8, style: .continuous).stroke(Color.accentColor, lineWidth: 2).padding(-2).allowsHitTesting(false) } }
            .onChange(of: focus) { _, la in clavier = la && NSApp.currentEvent?.type == .keyDown }
    }
    #else
    var body: some View { configuration.label${css?.appuis.size ? '.opacity(configuration.isPressed && appuiCss == nil ? 0.75 : 1).onChange(of: configuration.isPressed) { _, presse in appuiCss?.wrappedValue = presse }.onDisappear { appuiCss?.wrappedValue = false }' : '.opacity(configuration.isPressed ? 0.75 : 1)'} }
    #endif
}

/** Le nom d'une saisie dont le libellé est caché à l'œil : VoiceOver le lit à sa place. */
private struct NomDeSaisieHumalis: ViewModifier {
    let nom: String?
    func body(content: Content) -> some View { if let nom { content.accessibilityLabel(Text(verbatim: nom)) } else { content } }
}

/** Une case à cocher dessinée par son CSS : la boîte de l'<input>, cochée ou non. */
struct CaseDessineeHumalis: View {
    let s: StyleHumalis
    @Binding var coche: Bool
    var body: some View {
        Button { coche.toggle() } label: {
            BoiteHumalis(s) {
                // « accent-color » : la couleur de la case cochée, comme dans un navigateur.
                Image(systemName: coche ? "checkmark.square.fill" : "square").resizable().scaledToFit()
                    .foregroundStyle(coche ? s.aa.map { AnyShapeStyle($0.couleurHumalis) } ?? AnyShapeStyle(.foreground) : AnyShapeStyle(.foreground))
                    .itemHumalis(StyleHumalis.plein)
            }
            .modifier(CibleTactileHumalis())
        }
        .buttonStyle(BoutonDessineHumalis())
        .itemHumalis(s)
        .accessibilityAddTraits(coche ? .isSelected : [])
    }
}

/** Une barre de progression dessinée par son CSS : la piste est le fond de l'élément, la valeur a sa couleur. */
/** « progress[value="3"] » : le style de cette valeur, sinon celui de la barre. */
func styleParValeurHumalis(_ s: StyleHumalis, _ valeur: Double, _ cas: [Double: StyleHumalis]) -> StyleHumalis { cas[valeur] ?? s }

/** « chargement » d'une page dessinée : l'anneau du site, d'un quart de tour coloré, puis son texte. Il ne tourne pas si la personne demande moins de mouvement. */
struct ChargementDessineHumalis: View {
    let s: StyleHumalis
    /** Le texte écrit à côté de l'anneau ; sans lui, VoiceOver dit « Chargement ». */
    var nom: String? = nil
    @Environment(\.echelleHumalis) private var z
    @Environment(\.accessibilityReduceMotion) private var calme
    var body: some View {
        let t = (s.t ?? 16) * z, trait = 0.2 * t
        BoiteHumalis(s) {
            TimelineView(.animation(paused: calme)) { temps in
                ZStack {
                    Circle().strokeBorder(Color(.sRGB, red: 0.54, green: 0.54, blue: 0.56, opacity: 0.35), lineWidth: trait)
                    Circle().inset(by: trait / 2).trim(from: 0, to: 0.25).stroke((s.c ?? [0, 0, 0, 1]).couleurHumalis, lineWidth: trait)
                        .rotationEffect(.degrees(-135 + (calme ? 0 : temps.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 0.8) / 0.8 * 360)))
                }
            }
            .frame(width: 1.25 * t, height: 1.25 * t)
            if let nom { TexteCalculeHumalis(nom, s) }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: nom ?? "Chargement"))
        .accessibilityAddTraits(.updatesFrequently)
    }
}

/** « compteur » d'une page dessinée : moins, la valeur, plus, chacun dans la boîte que son CSS lui donne. */
struct CompteurDessineHumalis: View {
    let s: StyleHumalis
    let moins: StyleHumalis
    let nombre: StyleHumalis
    let plus: StyleHumalis
    @Binding var valeur: Double
    var minimum: Double = -.greatestFiniteMagnitude
    var maximum: Double = .greatestFiniteMagnitude
    var description: String? = nil
    private func bouton(_ st: StyleHumalis, _ signe: String, _ nom: String, _ neuf: Double) -> some View {
        Button { valeur = neuf } label: { BoiteHumalis(st) { TexteCalculeHumalis(signe, st) }.modifier(CibleTactileHumalis()) }
            .buttonStyle(BoutonDessineHumalis()).itemHumalis(st).disabled(neuf == valeur).accessibilityLabel(Text(verbatim: nom))
    }
    var body: some View {
        BoiteHumalis(s) {
            bouton(moins, "−", "Moins", Swift.max(minimum, valeur - 1))
            BoiteHumalis(nombre) { TexteCalculeHumalis(formaterNombre(valeur), nombre) }.itemHumalis(nombre)
                .accessibilityElement(children: .ignore).accessibilityLabel(Text(verbatim: description ?? "Quantité")).accessibilityValue(Text(verbatim: formaterNombre(valeur)))
            bouton(plus, "+", "Plus", Swift.min(maximum, valeur + 1))
        }
    }
}

struct BarreDessineeHumalis: View {
    let s: StyleHumalis
    let valeur: Double
    let maximum: Double
    var description: String? = nil
    @Environment(\.echelleHumalis) private var z
    private var part: Double { maximum > 0 ? Swift.min(1, Swift.max(0, valeur / maximum)) : 0 }
    var body: some View {
        BoiteHumalis(s) { EmptyView() }
            .overlay {
                GeometryReader { g in Rectangle().fill((s.pv ?? s.c ?? [0, 0, 0, 1]).couleurHumalis).frame(width: g.size.width * part) }
                    .clipShape(RoundedRectangle(cornerRadius: (s.ar?.first ?? 0) * z))
            }
            .itemHumalis(s)
            .accessibilityElement()
            .accessibilityLabel(Text(verbatim: description ?? "Progression"))
            .accessibilityValue(Text(verbatim: "\(Int((part * 100).rounded())) %"))
    }
}

extension StyleHumalis {
    /** « largeur reglable dans l » : le style avec la largeur gardée ; « rien », celle du CSS. Sans voisin à côté (cote 0), rien ne change. */
    func deLargeurHumalis(_ n: Double?, cote: Int = 1) -> StyleHumalis {
        guard cote != 0 else { return self }
        var s = self
        s.lr = true
        guard let n, n > 0, n.isFinite else { return s }
        s.la = MesureHumalis(p: n); s.fg = 0; s.fs = 0; s.fb = nil
        return s
    }
}

/** Le côté du bord réglable dans la façon de voir la page en cours : 1 à droite, -1 à gauche, 0 sans bord. */
@MainActor func coteHumalis(_ cotes: [Int]) -> Int {
    let v = VarianteDessinHumalis.commune
    _ = v.tour
    return cotes[min(cotes.count - 1, v.index)]
}

/** « largeur reglable » dans une page dessinée : le bord du bloc, du côté de son voisin, dans les limites de son CSS. */
struct PoigneeLargeurHumalis: View {
    let s: StyleHumalis
    @Binding var largeur: Double?
    let depart: Double?
    let droite: Bool
    let nom: String
    var aide: String? = nil
    /** « .humalis-largeur::after » : l'opacité au repos, la couleur et l'épaisseur du trait. */
    var trait: StyleHumalis? = nil
    @Environment(\.echelleHumalis) private var z
    @Environment(\.vueHumalis) private var vue

    var body: some View {
        BordReglableHumalis(couleur: trait?.fo?.first?.c?.couleurHumalis ?? couleurHumalis(s), largeur: $largeur, depart: depart, droite: droite, nom: nom, aide: aide, echelle: z, repos: trait?.op, epaisseur: trait?.la?.p.map { $0 * z }) { v in
            let x = ContexteDessin(z: z, vue: vue)
            let maxi = s.lM?.en(vue.width, x) ?? .infinity, mini = s.lm?.en(vue.width, x) ?? 120 * z
            return Swift.max(mini, Swift.min(maxi, v))
        }
    }
}

/** « avec interrupteur » dans une page dessinée : l'interrupteur du système, à la place et à la couleur du site. */
struct InterrupteurDessineHumalis: View {
    let s: StyleHumalis
    @Binding var coche: Bool
    var body: some View {
        Toggle(isOn: $coche) { EmptyView() }
            .labelsHidden().toggleStyle(.switch)
            .tint((s.cr ?? s.aa).map(\.couleurHumalis))
            .itemHumalis(s)
    }
}

/** « appearance: auto » sur un bouton « enfonce » : l'interrupteur du système, avec son verre et sa vibration. Le programme décide de l'état. */
struct InterrupteurBoutonHumalis: View {
    let s: StyleHumalis
    let mis: Bool
    let nom: String
    let action: () -> Void
    var body: some View {
        Toggle(isOn: Binding(get: { mis }, set: { _ in action() })) { Text(verbatim: nom) }
            .labelsHidden().toggleStyle(.switch)
            .tint((s.cr ?? s.aa).map(\.couleurHumalis))
            .itemHumalis(s)
    }
}

/** Une liste déroulante dessinée par son CSS : la valeur choisie, la flèche, puis le menu du système. */
${css?.radios ? RADIOS_SWIFT : ''}struct ListeDessineeHumalis: View {
    let s: StyleHumalis
    let valeurs: [String]
    var etiquettes: [String]? = nil
    @Binding var choisi: String
    var indice = "Choisissez…"
    private var texte: String { choisi.isEmpty ? indice : texteDuChoixHumalis(choisi, valeurs, etiquettes) }
    var body: some View {
        // Le menu passe par-dessus le dessin : sur Mac, un menu réduit son étiquette à son texte, et la liste perdait sa largeur.
        BoiteHumalis(s) {
            HStack(spacing: 4) {
                Text(verbatim: texte).modifier(StyleTexteHumalis(s))
                Spacer(minLength: 0)
                if s.an != true { Image(systemName: "chevron.up.chevron.down").font(.system(size: 9, weight: .semibold)).foregroundStyle(couleurHumalis(s)) }
            }
            .itemHumalis(StyleHumalis.plein)
        }
        .accessibilityHidden(true)
        .overlay {
            GeometryReader { g in
                Menu {
                    ForEach(valeurs, id: \.self) { v in Button(texteDuChoixHumalis(v, valeurs, etiquettes)) { choisi = v } }
                } label: {
                    Color.clear.frame(width: g.size.width, height: g.size.height).contentShape(Rectangle())
                }
                .menuStyle(.button)
                .menuIndicator(.hidden)
                .buttonStyle(BoutonDessineHumalis())
                .accessibilityValue(Text(verbatim: texte))
            }
        }
        .itemHumalis(s)
    }
}

/**
 * Une date ou une heure dans une page dessinée : la saisie du site, avec sa taille, son bord et ses lettres ; on y touche, et le
 * calendrier ou l'horloge du système s'ouvre à côté. Rien n'est choisi tant que la personne n'a rien choisi.
 */
struct DateDessineeHumalis: View {
    let s: StyleHumalis
    let libelle: String
    @Binding var texte: String
    let genre: GenreDate
    var obligatoire = false
    @State private var ouvert = false

    /** « 2026-11-08 », « 14:30 » : la forme gardée, la même dans tous les pays et tous les calendriers. */
    private var forme: DateFormatter {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.calendar = Calendar(identifier: .gregorian)
        f.dateFormat = genre == .date ? "yyyy-MM-dd" : "HH:mm"
        return f
    }
    private var choisie: Date? { forme.date(from: texte) }
    private var ecrite: String? {
        choisie.map { d in genre == .date ? d.formatted(.dateTime.day(.twoDigits).month(.twoDigits).year()) : d.formatted(.dateTime.hour().minute()) }
    }
    private var indice: String { genre == .date ? "Choisir une date" : "Choisir une heure" }

    var body: some View {
        Button { ouvert = true } label: {
            BoiteHumalis(s) {
                HStack(spacing: 6) {
                    Text(verbatim: ecrite ?? indice).modifier(StyleTexteHumalis(s)).opacity(ecrite == nil ? 0.65 : 1)
                    Spacer(minLength: 0)
                    Image(systemName: genre == .date ? "calendar" : "clock").font(.system(size: 13)).foregroundStyle(couleurHumalis(s)).accessibilityHidden(true)
                }
                .itemHumalis(StyleHumalis.plein)
            }
        }
        .buttonStyle(BoutonDessineHumalis())
        .accessibilityLabel(Text(verbatim: libelle))
        .accessibilityValue(Text(verbatim: ecrite ?? indice))
        .popover(isPresented: $ouvert) { choix.presentationCompactAdaptation(.popover) }
        .itemHumalis(s)
    }

    private var choix: some View {
        VStack(alignment: .leading, spacing: 12) {
            let lien = Binding(get: { choisie ?? Date() }, set: { texte = forme.string(from: $0) })
            if genre == .date {
                DatePicker(libelle, selection: lien, displayedComponents: .date).datePickerStyle(.graphical).labelsHidden()
            } else {
                #if os(macOS)
                DatePicker(libelle, selection: lien, displayedComponents: .hourAndMinute).datePickerStyle(.stepperField).labelsHidden()
                #else
                DatePicker(libelle, selection: lien, displayedComponents: .hourAndMinute).datePickerStyle(.wheel).labelsHidden()
                #endif
            }
            HStack {
                if !obligatoire && choisie != nil { Button("Effacer", role: .destructive) { texte = ""; ouvert = false } }
                Spacer(minLength: 16)
                Button(genre == .date ? "Aujourd'hui" : "Maintenant") { texte = forme.string(from: Date()); ouvert = false }
            }
        }
        .padding(16)
        .frame(minWidth: genre == .date ? 280 : 200)
        .environment(\.calendar, Calendar(identifier: .gregorian))
    }
}

/**
 * La boîte main.humalis-page. Sur le site, le CSS laisse à gauche la place d'une barre latérale fixe ;
 * dans la coquille, la barre est déjà à côté : la marge gauche perd sa largeur (sans passer sous zéro).
 */
struct BoitePageHumalis<Contenu: View>: View {
    let s: StyleHumalis
    @ViewBuilder let contenu: () -> Contenu
    @Environment(\.largeurBarreHumalis) private var barre
    @Environment(\.echelleHumalis) private var z

    init(_ s: StyleHumalis, @ViewBuilder contenu: @escaping () -> Contenu) {
        self.s = s
        self.contenu = contenu
    }

    private var lu: StyleHumalis {
        guard barre > 0, var m = s.ma, let g = m[3].m, g.c == nil, g.v == nil, g.w == nil else { return s }
        var t = s
        m[3] = MargeHumalis(MesureHumalis(p: max(0, (g.p ?? 0) - barre / max(z, 0.01))))
        t.ma = m
        return t
    }

    var body: some View {
        BoiteHumalis(lu) { contenu() }.itemHumalis(lu)
    }
}

/** La barre latérale écrite comme une page, à côté de la pile des pages (Mac, et iPad en grand). */
struct CoquilleDessineeHumalis<Barre: View, Contenu: View>: View {
    let largeur: CGFloat
    let hauteur: CGFloat
    /** « en pleine fenetre » : un pixel du CSS vaut un point, sous la barre de titre du Mac. */
    var pleineFenetre = false
    let sansBarre: Bool
    @ViewBuilder let barre: () -> Barre
    @ViewBuilder let contenu: () -> Contenu
    @Environment(\.colorScheme) private var theme
    @Environment(\.colorSchemeContrast) private var contraste
    @Environment(\.accessibilityReduceMotion) private var mouvementReduit
    @State private var largeurBarre: CGFloat = 0
    var body: some View {
        GeometryReader { g in
            #if os(macOS)
            let agrandi = AgrandissementHumalis.commun.facteur
            let z = (pleineFenetre ? 1 : echelleDessinHumalis(g.size, largeur, hauteur)) * agrandi
            #else
            let agrandi: CGFloat = 1
            let z: CGFloat = 1
            #endif
            let _ = VarianteDessinHumalis.commune.regler(g.fenetreHumalis(agrandi), theme == .dark, contraste: contraste == .increased, mouvementReduit: mouvementReduit)
            BoiteHumalis(StyleHumalis.lire(#"{"d":"flex","ai":"x"}"#)) {
                // Sur iPad, le fond de la barre passe sous l'heure et sous la barre du bas ; son contenu, non.
                if !sansBarre {
                    barre()
                        .modifier(CadreEssaiHumalis(id: "@barre"))
                        .environment(\.fondEtenduHumalis, true)
                        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { largeurBarre = $0 }
                }
                contenu()
                    .environment(\.echelleFenetreHumalis, z)
                    .environment(\.largeurBarreHumalis, sansBarre ? 0 : largeurBarre)
                    .itemHumalis(StyleHumalis.lire(#"{"fg":1,"fs":1,"fb":{"c":0}}"#))
            }
            .environment(\.echelleHumalis, z)
            .environment(\.vueHumalis, g.size)
            .modifier(RepereEssaiHumalis(taille: g.size, z: z))
            .frame(width: g.size.width, height: g.size.height, alignment: .topLeading)
            .modifier(SuiviVarianteHumalis(index: VarianteDessinHumalis.indexPour(g.fenetreHumalis(agrandi), theme == .dark, contraste: contraste == .increased, mouvementReduit: mouvementReduit)))
        }
        #if os(macOS)
        .ignoresSafeArea(edges: pleineFenetre ? [] : .all)
        .background { if !pleineFenetre { FenetreMacDessineeHumalis() } }
        .focusEffectDisabled()
        #endif
    }
}
${EFFETS_DESSIN_SWIFT}`;
export const DESSIN_SWIFT = dessinSwift();

/** Du JSON dans une chaîne brute de Swift. « "# » la fermerait et « \#( » s'exécuterait : le dièse s'écrit \u0023, que JSON relit. */
export const jsonEnSwift = (json: string): string => `#"${json.replaceAll('#', '\\u0023')}"#`;

/** Les tables propres au projet : les icônes, puis les styles rencontrés. */
export function tablesDessin(icones: IconeDessinee[], masques: IconeDessinee[], styles: string): string {
  const json = (i: IconeDessinee) => JSON.stringify({ largeur: i.largeur, hauteur: i.hauteur, traces: i.traces, ...(i.cadrage ? { cadrage: i.cadrage } : {}), ...(i.alignement ? { alignement: i.alignement } : {}), ...(i.reduit ? { reduit: i.reduit } : {}) });
  const lire = (i: IconeDessinee) => `lire(${jsonEnSwift(json(i))})`;
  return `
enum IconesDessinees {
    private static func lire(_ j: String) -> IconeJSON { try! JSONDecoder().decode(IconeJSON.self, from: Data(j.utf8)) }
    static let table: [String: IconeJSON] = [${icones.map((i) => `\n        ${JSON.stringify(i.nom)}: ${lire(i)},`).join('')}${icones.length ? '\n    ' : ':'}]
    static let masques: [IconeJSON] = [${masques.map((i) => `\n        ${lire(i)},`).join('')}${masques.length ? '\n    ' : ''}]
}

${styles}`;
}
