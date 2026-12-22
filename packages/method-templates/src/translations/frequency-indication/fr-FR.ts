import type { TemplateTranslation } from "../../types";

export const frFR: TemplateTranslation = {
  name: "Étalonnage de tachymètre par erreur d’indication",
  description:
    "Étalonnage de tachymètres par comparaison directe de la vitesse de rotation indiquée avec une référence (rpm). Erreur d’indication E = lecture moyenne − valeur de référence ; incertitude élargie composée par somme quadratique de la répétabilité (type A), de la résolution de l’instrument, de la contribution de l’étalon (U du certificat ÷ le k de ce même certificat), de la dérive/du vieillissement de l’étalon et de la résolution de lecture de l’étalon (EA-4/02). Facteur d’élargissement k par Welch–Satterthwaite + loi de Student à 95,45 % (EA-4/02 annexe E). Il n’existe pas de guide spécifique au domaine fréquence/vitesse de rotation — seulement l’EA-4/02 générique. Brouillon en attente de revue métrologique.",
  "field.pontos_rotacao.label": "Points d’étalonnage en vitesse de rotation",
  "field.pontos_rotacao.column.valor_referencia.label":
    "Vitesse de rotation de référence (valeur conventionnelle)",
  "field.pontos_rotacao.column.incerteza_referencia.label":
    "Incertitude élargie de l’étalon (U)",
  "field.pontos_rotacao.column.k_referencia.label":
    "Facteur k du certificat de l’étalon",
  "field.pontos_rotacao.column.resolucao.label": "Résolution de l’instrument",
  "field.pontos_rotacao.column.deriva_padrao.label":
    "Limite de dérive/vieillissement de l’étalon (± variation maximale)",
  "field.pontos_rotacao.column.u_resolucao_referencia.label":
    "Incertitude de résolution de lecture de l’étalon",
  "field.pontos_rotacao.column.leitura_1.label": "Lecture 1",
  "field.pontos_rotacao.column.leitura_2.label": "Lecture 2",
  "field.pontos_rotacao.column.leitura_3.label": "Lecture 3",
  "model.erro_rotacao.label": "Erreur d’indication (E)",
  "model.erro_rotacao.quantity.n_i.label": "Indication moyenne du tachymètre",
  "model.erro_rotacao.quantity.n_ref.label": "Vitesse de rotation de référence",
  "model.erro_rotacao.quantity.dn_res.label": "Résolution du tachymètre",
  "model.erro_rotacao.quantity.dn_deriva.label":
    "Dérive et vieillissement de l’étalon de référence",
  "model.erro_rotacao.quantity.dn_res_ref.label":
    "Résolution de lecture de l’étalon de référence",
  "certificate.section.0.title": "MÉTHODE",
  "certificate.section.0.paragraph.0":
    "L’étalonnage est réalisé par comparaison directe entre la vitesse de rotation de référence et l’indication du tachymètre. L’erreur d’indication est E = indication moyenne − valeur de référence.",
  "certificate.section.1.title": "NOTATIONS",
  "certificate.section.1.item.0.term": "VC",
  "certificate.section.1.item.0.definition":
    "Valeur conventionnelle de la vitesse de rotation de référence.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Erreur d’indication (indication − VC).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Incertitude élargie (U = k·u_c), k étant indiqué avec le résultat.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Facteur d’élargissement selon la loi de Student à ≈95,45 % (Welch–Satterthwaite) ; il varie avec le nombre effectif de degrés de liberté.",
  "certificate.section.2.title": "INCERTITUDE DE MESURE",
  "certificate.section.2.paragraph.0":
    "L’incertitude-type composée a été déterminée selon l’EA-4/02 (§4.1), en combinant par somme quadratique les contributions de répétabilité (type A), de résolution de l’instrument, de l’étalon de référence, de dérive/vieillissement de l’étalon et de résolution de lecture de l’étalon.",
  "certificate.section.2.paragraph.1":
    "L’incertitude élargie est U = k·u_c, le facteur d’élargissement k étant déterminé à partir du nombre effectif de degrés de liberté (Welch–Satterthwaite) et de la loi de Student pour une probabilité de couverture d’environ 95,45 % (EA-4/02 annexe E). L’essai comportant 3 lectures (moins de 10 observations), un k = 2 fixe n’est pas applicable (EA-4/02 §5.3) : k tend vers 2 lorsque les termes de type B prédominent et augmente lorsque la répétabilité prédomine. Lorsqu’une contribution rectangulaire domine (les autres, ensemble, ne dépassent pas 0,3 fois celle-ci), k est le facteur de la loi rectangulaire, 1,65 pour 95 % (EA-4/02 §S9.14). La méthode ne prend le facteur de la loi que lorsque l’intervalle qu’il donne couvre la probabilité déclarée à 0,5 point de pourcentage près (pour une contribution rectangulaire à 95,45 %, lorsque les autres, ensemble, ne dépassent pas 0,114 fois celle-ci) ; sinon elle garde le facteur de Student, et le certificat indique que l’intervalle couvre plus que la probabilité déclarée.",
  "certificate.section.2.paragraph.2":
    "Traçabilité : la vitesse de rotation de référence est traçable au SI (seconde / hertz) par la chaîne d’étalonnage de l’étalon de référence déclarée dans son certificat ; cette méthode n’ajoute pas d’étalon de temps/fréquence propre. Il n’existe pas de guide spécifique au domaine vitesse de rotation/fréquence — l’EA-4/02 générique s’applique et peut nécessiter un complément propre au domaine (§1.1).",
  "certificate.section.2.paragraph.3":
    "Les contributions propres au domaine non modélisées (reproductibilité entre montages/angles, base de temps/temps de porte, quantification du stroboscope pour la détection optique ou par contact) sont incluses par le laboratoire lorsqu’elles s’appliquent — voir la liste « Composantes omises » de la méthode, qui indique où et quand chacune s’applique.",
  "certificate.section.3.item.0":
    "Les résultats se rapportent exclusivement à l’instrument étalonné, au moment de l’étalonnage.",
  "certificate.section.3.item.1":
    "Ce certificat n’a pas de valeur en métrologie légale.",
  "scenario.ponto_1500rpm.label":
    "Point à 1500 rpm, U_padrão 1,0 rpm (k=2), résolution 1 rpm",
  "scenario.ponto_1500rpm_repeti_domina.label":
    "Point à 1500 rpm avec U_padrão 0,02 rpm — la répétabilité domine",
  "governance.summary":
    "Étalonnage de tachymètre par erreur d’indication (rpm) par comparaison directe avec une vitesse de rotation de référence. BROUILLON en attente de revue métrologique : modélise la répétabilité, la résolution, l’étalon de référence, la dérive/le vieillissement de l’étalon et la résolution de lecture de l’étalon ; les contributions propres au domaine (reproductibilité, base de temps, quantification du stroboscope) sont circonstancielles (voir Composantes omises). Il n’existe pas de guide spécifique au domaine — seulement l’EA-4/02 générique.",
  "governance.measurand": "E = lecture moyenne − valeur de référence (rpm)",
  "governance.source.0.section": "Annexe E (éq. E.1 + tableau E.1)",
  "governance.source.0.title": "EA-4/02",
  "governance.source.0.edition": "M:2022",
  "governance.conformance.0.ref": "EA-4/02 M:2022 (somme quadratique)",
  "governance.conformance.0.note":
    "Les contributions sont additionnées en quadrature (RSS) et l’incertitude élargie est U = k·u_c. Ce modèle additionne sous cette forme la répétabilité, la résolution, l’étalon de référence, la dérive/le vieillissement de l’étalon et la résolution de lecture de l’étalon ; k est calculé, et non fixé à 2.",
  "governance.conformance.1.ref": "EA-4/02 M:2022 (incertitude de l’étalon)",
  "governance.conformance.1.note":
    "La contribution de l’étalon de référence reprend l’incertitude-type TELLE QUE DONNÉE par le certificat : l’incertitude élargie du certificat divisée par le facteur k de CE certificat. D’où u_referencia = incerteza_referencia / k_referencia (k est saisi, non supposé).",
  "governance.conformance.2.ref": "EA-4/02 M:2022 (résolution)",
  "governance.conformance.2.note":
    "La résolution de l’instrument est traitée comme une loi rectangulaire de demi-largeur résolution/2, divisée par √3. D’où u_resolucao = (resolucao/2)/√3.",
  "governance.conformance.3.ref": "EA-4/02 M:2022 annexe E",
  "governance.conformance.3.note":
    "Un k = 2 fixe exige qu’aucun terme de type A ne provienne de moins de dix observations. L’essai comportant 3 lectures (ν = n−1 = 2), k est obtenu à partir du ν_eff de Welch–Satterthwaite (éq. E.1) et de la loi de Student à 95,45 % (tableau E.1) ; les termes de type B ont ν=∞.",
  "governance.conformance.4.ref": "EA-4/02 M:2022 (traçabilité)",
  "governance.conformance.4.note":
    "La vitesse de rotation de référence est traçable au SI (seconde / hertz) par la chaîne d’étalonnage de l’étalon, déclarée dans le certificat de l’étalon ; cette méthode n’ajoute pas d’étalon de temps/fréquence propre. Il n’existe pas de guide spécifique au domaine vitesse de rotation/fréquence : l’EA-4/02 générique s’applique et peut nécessiter un complément propre au domaine.",
  "governance.conformance.5.ref":
    "EA-4/02 et NIT-DICLA-021 (degrés de liberté de k)",
  "governance.conformance.5.note":
    "Règle déclarée pour les degrés de liberté du facteur d’élargissement : tronquée. Le facteur k de la loi de Student est pris aux degrés de liberté effectifs tronqués à l’entier immédiatement inférieur, comme le prescrivent l’EA-4/02 et la NIT-DICLA-021 pour la lecture de leur tableau des facteurs d’élargissement et comme l’admet le GUM. Le certificat imprime cet entier. Cette méthode est écrite pour des laboratoires accrédités selon les règles de l’EA ou de la Cgcre. En dehors d’elles, le GUM admet aussi la règle fractionnaire, que le laboratoire peut déclarer dans la méthode.",
  "governance.conformance.6.ref":
    "EA-4/02 et EURAMET cg-18 (contribution dominante)",
  "governance.conformance.6.note":
    "Choix déclaré lorsqu’une contribution rectangulaire, triangulaire ou en U domine (les autres, ensemble, ne dépassent pas 0,3 fois celle-ci) : le facteur de cette loi. La sortie suit alors essentiellement la loi de cette contribution et la méthode des degrés de liberté effectifs ne s’applique pas. k est le facteur de la loi pour la probabilité déclarée (1,65 pour la loi rectangulaire à 95 %), et le certificat indique de quelle loi il provient. Le moteur identifie la contribution dominante, et l’écran de revue la montre. La méthode ne prend le facteur de la loi que lorsque l’intervalle qu’il donne couvre la probabilité déclarée à 0,5 point de pourcentage près (pour une contribution rectangulaire à 95,45 %, lorsque les autres, ensemble, ne dépassent pas 0,114 fois celle-ci) ; sinon elle garde le facteur de Student, et le certificat indique que l’intervalle couvre plus que la probabilité déclarée.",
  "governance.verificar.0.ref": "EA-4/02 M:2022 (étalon de référence)",
  "governance.verificar.0.item":
    "La valeur conventionnelle, l’incertitude élargie U et le facteur k de l’étalon de référence sont renseignés automatiquement à partir de l’étalon de référence sélectionné (modifiables) ; vérifiez-les par rapport au certificat de l’étalon avant l’émission.",
  "governance.verificar.1.ref": "EA-4/02 M:2022 (dérive de l’étalon)",
  "governance.verificar.1.item":
    "La limite de dérive/vieillissement de l’étalon de référence (deriva_padrao), la plus grande variation ± attendue entre étalonnages, entre comme loi rectangulaire, u = limite/√3 ; elle est renseignée automatiquement à partir de l’étalon de référence sélectionné lorsque l’étalon indique une limite de dérive (modifiable) ; 0 en l’absence d’historique — vérifiez-la par rapport au certificat.",
  "governance.verificar.2.ref":
    "EA-4/02 M:2022 (résolution de lecture de l’étalon)",
  "governance.verificar.2.item":
    "VALEUR à saisir : incertitude-type de la résolution de LECTURE de l’étalon (u_resolucao_referencia), lorsque la référence est LUE (stroboscope/compteur) au lieu d’être une valeur conventionnelle certifiée. Utilisez 0 lorsque la référence est une consigne certifiée ; sinon, saisissez la décimale de lecture de votre étalon.",
  "governance.verificar.3.ref": "EA-4/02 M:2022 (répétabilité)",
  "governance.verificar.3.item":
    "La répétabilité (type A) utilise l’incertitude-type de la MOYENNE = s/√n (n=3). Si le résultat s’applique à une lecture unique plutôt qu’à la moyenne, on utilise directement s — point de décision pour la revue.",
  "governance.verificar.4.ref":
    "EA-4/02 M:2022 (pas de guide propre au domaine)",
  "governance.verificar.4.item":
    "Il n’existe pas de guide EURAMET cg spécifique à la vitesse de rotation/fréquence — seulement l’EA-4/02 générique. La procédure d’étalonnage, le mode de détection (optique ou par contact) et la traçabilité au SI (seconde/hertz) doivent être confirmés par le métrologue ; indiquez le code réel de la procédure du laboratoire.",
  "governance.verificar.5.ref":
    "EA-4/02 M:2022 (contributions propres au domaine)",
  "governance.verificar.5.item":
    "Les contributions propres au domaine (reproductibilité entre montages/angles, base de temps/temps de porte, quantification du stroboscope) ne figurent PAS dans le modèle ; ajoutez-les lorsque l’utilisation correspond au cas indiqué dans Composantes omises.",
  "governance.omitted.0.appliesWhen":
    "utilisation avec un montage/un angle de lecture différents de ceux de l’étalonnage ; ajoutez la composante en répétant les séries dans des positions différentes",
  "governance.omitted.0.ref": "EA-4/02 M:2022 (reproductibilité du montage)",
  "governance.omitted.0.component":
    "Reproductibilité entre montages/angles de détection — variation lors du repositionnement du capteur sur l’axe entre les séries",
  "governance.omitted.1.appliesWhen":
    "lecture par comptage d’impulsions avec une fenêtre de temps courte, où la quantification de la base de temps est importante au regard de la résolution",
  "governance.omitted.1.ref": "EA-4/02 M:2022 (base de temps)",
  "governance.omitted.1.component":
    "Base de temps / temps de porte — fenêtre de comptage du fréquencemètre de l’étalon ou de l’instrument",
  "governance.omitted.2.appliesWhen":
    "détection optique par stroboscope (au lieu d’un capteur à contact) ; ajoutez le pas de balayage comme terme rectangulaire",
  "governance.omitted.2.ref": "EA-4/02 M:2022 (stroboscope)",
  "governance.omitted.2.component":
    "Quantification du stroboscope — pas de balayage en fréquence de la détection optique par stroboscope",
  "governance.workedExample.source":
    "Recalculé de façon indépendante : packages/method-templates/reference/independent-reference.py (fractions exactes et mpmath, sans code du produit) à partir des formules et des entrées de l’exemple ; le test vérifie chaque nombre déclaré par rapport à lui",
};
