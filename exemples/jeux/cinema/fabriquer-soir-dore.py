# La table d'étalonnage « soir doré » de l'exemple du cinéma, écrite en .cube (17 × 17 × 17), sans dépendance :
#
#   python3 fabriquer-soir-dore.py          écrit soir-dore.cube à côté du script
#
# Une ambiance de fin de journée, comme en donnerait un logiciel d'étalonnage : les ombres tirent vers le bleu-vert,
# les lumières vers l'or, un peu plus de contraste au milieu, et des couleurs un peu plus pleines.
import os

TAILLE = 17


def lisse(x):
    return x * x * (3.0 - 2.0 * x)


def soir_dore(r, g, b):
    # Le contraste : une courbe en S douce autour du gris moyen.
    r, g, b = (0.72 * c + 0.28 * lisse(c) for c in (r, g, b))
    l = 0.2126 * r + 0.7152 * g + 0.0722 * b
    # Ombres bleu-vert, lumières dorées, selon la luminance.
    ombre = (1.0 - l) ** 2
    lumiere = l ** 1.5
    r += -0.025 * ombre + 0.06 * lumiere
    g += 0.005 * ombre + 0.025 * lumiere
    b += 0.035 * ombre - 0.05 * lumiere
    # Des couleurs un peu plus pleines.
    l = 0.2126 * r + 0.7152 * g + 0.0722 * b
    r, g, b = (l + (c - l) * 1.12 for c in (r, g, b))
    return tuple(min(1.0, max(0.0, c)) for c in (r, g, b))


lignes = ['TITLE "soir dore"', '# Produit par fabriquer-soir-dore.py', f'LUT_3D_SIZE {TAILLE}', 'DOMAIN_MIN 0.0 0.0 0.0', 'DOMAIN_MAX 1.0 1.0 1.0']
for ib in range(TAILLE):
    for ig in range(TAILLE):
        for ir in range(TAILLE):
            c = soir_dore(ir / (TAILLE - 1), ig / (TAILLE - 1), ib / (TAILLE - 1))
            lignes.append(' '.join(f'{v:.6f}' for v in c))
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'soir-dore.cube'), 'w', encoding='utf-8') as f:
    f.write('\n'.join(lignes) + '\n')
