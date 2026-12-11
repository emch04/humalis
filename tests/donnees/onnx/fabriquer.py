"""Fabrique les trois petits modèles ONNX de référence de l'IA sur l'appareil (`avec le modele "….onnx"`).

`python fabriquer.py` (avec le paquet `onnx`) réécrit, toujours à l'identique :
- `texte-vers-texte.onnx` : reçoit un seul texte et rend un texte (met le texte en majuscules) : le contrat que
  Humalis sait lancer sur l'appareil ;
- `jetons.onnx` : attend « input_ids » et « attention_mask » (des jetons, comme un modèle de langue) : refusé ;
- `texte-vers-nombres.onnx` : reçoit un texte mais rend des nombres : refusé ;
- `sans-locale.onnx` : comme le premier, sans locale écrite : ONNX Runtime le refuse sur iOS (message traduit).
Aucun poids appris : des opérateurs ONNX standard seulement.
"""

import os
import onnx
from onnx import TensorProto, helper

ICI = os.path.dirname(os.path.abspath(__file__))


def ecrire(nom, graphe):
    modele = helper.make_model(graphe, producer_name='humalis-essais', opset_imports=[helper.make_opsetid('', 17)])
    modele.ir_version = 8
    onnx.checker.check_model(modele)
    with open(os.path.join(ICI, nom), 'wb') as f:
        f.write(modele.SerializeToString())


texte = helper.make_tensor_value_info('texte', TensorProto.STRING, [None])
majuscules = helper.make_tensor_value_info('reponse', TensorProto.STRING, [None])
ecrire('texte-vers-texte.onnx', helper.make_graph(
    # La locale est écrite dans le modèle : sur iOS, ONNX Runtime n'en trouve pas sans elle.
    [helper.make_node('StringNormalizer', ['texte'], ['reponse'], case_change_action='UPPER', locale='en_US.UTF-8')],
    'texte_vers_texte', [texte], [majuscules]))

ids = helper.make_tensor_value_info('input_ids', TensorProto.INT64, [1, None])
masque = helper.make_tensor_value_info('attention_mask', TensorProto.INT64, [1, None])
somme = helper.make_tensor_value_info('logits', TensorProto.INT64, [1, None])
ecrire('jetons.onnx', helper.make_graph(
    [helper.make_node('Add', ['input_ids', 'attention_mask'], ['logits'])],
    'jetons', [ids, masque], [somme]))

nombres = helper.make_tensor_value_info('forme', TensorProto.INT64, [1])
ecrire('texte-vers-nombres.onnx', helper.make_graph(
    [helper.make_node('Shape', ['texte'], ['forme'])],
    'texte_vers_nombres', [texte], [nombres]))

ecrire('sans-locale.onnx', helper.make_graph(
    [helper.make_node('StringNormalizer', ['texte'], ['reponse'], case_change_action='UPPER')],
    'sans_locale', [texte], [majuscules]))
