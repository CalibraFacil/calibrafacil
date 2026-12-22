import type { TemplateTranslation } from "../../types";

export const frCA: TemplateTranslation = {
  name: "Étalonnage d’un multimètre (tension continue) par erreur d’indication",
  description:
    "Étalonnage de multimètres numériques en tension continue par comparaison directe de l’indication avec une source/un calibrateur de référence. Erreur d’indication E = lecture moyenne − valeur appliquée (EA-4/02, éq. S9.1); incertitude par somme quadratique de la répétabilité/instabilité à court terme (type A), de la résolution (loi rectangulaire, ½·résolution/√3, EA-4/02) et de l’étalon (U élargie du certificat divisée par le k de ce même certificat, EA-4/02). Le facteur d’élargissement k provient de la loi t de Student avec le nombre effectif de degrés de liberté (Welch–Satterthwaite) pour environ 95,45 %, comme le recommande la cg-15 v3.0 : avec 3 lectures, la répétabilité est une évaluation de type A fondée sur moins de dix observations, et un k = 2 fixe peut donner une probabilité de couverture inférieure à 95 % (EA-4/02). Tension continue seulement; c.a. reporté. Brouillon en attente de revue métrologique.",
  "field.pontos_tensao.label": "Points d’étalonnage en tension continue",
  "field.pontos_tensao.column.valor_referencia.label":
    "Tension de référence appliquée (valeur conventionnelle)",
  "field.pontos_tensao.column.incerteza_referencia.label":
    "Incertitude élargie de l’étalon (U)",
  "field.pontos_tensao.column.k_referencia.label":
    "Facteur k du certificat de l’étalon",
  "field.pontos_tensao.column.resolucao.label": "Résolution de l’instrument",
  "field.pontos_tensao.column.leitura_1.label": "Lecture 1",
  "field.pontos_tensao.column.leitura_2.label": "Lecture 2",
  "field.pontos_tensao.column.leitura_3.label": "Lecture 3",
  "model.erro_tensao.label": "Erreur d’indication (E)",
  "model.erro_tensao.quantity.V_i.label": "Indication moyenne du multimètre",
  "model.erro_tensao.quantity.V_S.label": "Tension appliquée par l’étalon",
  "model.erro_tensao.quantity.dV_res.label": "Résolution du multimètre",
  "certificate.section.0.title": "MÉTHODE",
  "certificate.section.0.paragraph.0":
    "L’étalonnage est réalisé par comparaison directe entre la tension continue de référence appliquée (source/calibrateur) et l’indication du multimètre. L’erreur d’indication est E = lecture moyenne − valeur appliquée (EA-4/02 §S9.3, éq. S9.1).",
  "certificate.section.1.title": "CONVENTIONS",
  "certificate.section.1.item.0.term": "VC",
  "certificate.section.1.item.0.definition":
    "Valeur conventionnelle de la tension de référence appliquée.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Erreur d’indication (indication − VC).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Incertitude élargie (U = k·u_c), le k étant indiqué avec le résultat.",
  "certificate.section.2.title": "INCERTITUDE DE MESURE",
  "certificate.section.2.paragraph.0":
    "L’incertitude-type composée a été déterminée selon l’EA-4/02, par somme quadratique des contributions de la répétabilité/instabilité à court terme, de la résolution (composante de loi rectangulaire de demi-largeur ½·résolution, EA-4/02 §S9.7) et de l’étalon de référence (EA-4/02 §S9.6); les trois contributions déclarées suivent la cg-15 v3.0 §5.2.3.1.",
  "certificate.section.2.paragraph.1":
    "Le facteur d’élargissement k est celui de la loi t de Student avec le nombre effectif de degrés de liberté ν(eff) de l’incertitude-type composée (formule de Welch–Satterthwaite, EA-4/02 annexe E), pour une probabilité de couverture d’environ 95 %, comme le recommande la cg-15 v3.0 §5.2.3.4 (Note). Avec 3 lectures, la répétabilité est une évaluation de type A fondée sur moins de dix observations, et le critère de fiabilité de l’EA-4/02 §5.3 pour k = 2 n’est pas satisfait : lorsque la répétabilité pèse dans le bilan, k = 2 donnerait une probabilité de couverture inférieure à 95 % (EA-4/02 §5.4).",
  "certificate.section.2.paragraph.2":
    "Lorsque la résolution domine (les autres contributions, ensemble, ne dépassent pas 0,3 fois celle-ci), la loi résultante est essentiellement rectangulaire et la méthode des degrés de liberté effectifs ne s’applique pas (EA-4/02 §S9.11 et §S9.14) : k est alors celui de la loi rectangulaire, 1,65 pour 95 % (EA-4/02 §S9.12), et la déclaration d’incertitude indique qu’il provient de cette loi. La méthode ne prend le facteur de la loi que lorsque l’intervalle qu’il donne couvre la probabilité déclarée à 0,5 point de pourcentage près (pour une contribution rectangulaire à 95,45 %, lorsque les autres, ensemble, ne dépassent pas 0,114 fois celle-ci); sinon elle garde le facteur de Student, et le certificat indique que l’intervalle couvre plus que la probabilité déclarée.",
  "certificate.section.2.paragraph.3":
    "S’applique uniquement à la tension continue; c.a. reporté. Les contributions situationnelles (dérive, décalage/non-linéarité/gain, température ambiante et tension du secteur du calibrateur — EA-4/02 §S9.8; f.é.m. thermique — cg-15 v3.0 §3.4.2.1) sont incluses par le laboratoire lorsqu’elles s’appliquent (voir la liste « Composantes omises » de la méthode).",
  "certificate.section.3.item.0":
    "Les résultats se rapportent exclusivement à l’instrument étalonné, au moment de l’étalonnage (cg-15 v3.0 §5.2.4.1).",
  "certificate.section.3.item.1":
    "Ce certificat n’a aucune valeur aux fins de la métrologie légale.",
  "scenario.ponto_10V.label":
    "Point de 10 V en tension continue, U_étalon 5 mV (k=2), résolution 1 mV",
  "scenario.ponto_10V_repeti_domina.label":
    "Point de 10 V en tension continue où la répétabilité domine : U_étalon 0,2 mV (k=2), résolution 0,01 mV",
  "governance.summary":
    "Étalonnage d’un multimètre numérique en tension continue par l’erreur d’indication. BROUILLON en attente de revue métrologique : somme quadratique (RSS) de la répétabilité/instabilité (type A), de la résolution (rectangulaire ½·résolution/√3, EA-4/02) et de l’étalon (U du certificat ÷ le k de ce même certificat, EA-4/02). Le facteur k provient de la loi t avec le nombre effectif de degrés de liberté (Welch–Satterthwaite), comme le recommande la cg-15 v3.0 : avec 3 lectures, un k = 2 fixe peut sous-estimer U lorsque la répétabilité pèse.",
  "governance.measurand":
    "E = lecture moyenne − valeur appliquée (EA-4/02, éq. S9.1)",
  "governance.source.0.section":
    "NOTE sur la résolution du multimètre numérique et le facteur d’élargissement",
  "governance.source.0.title": "EURAMET cg-15",
  "governance.source.0.edition": "v3.0 (02/2015)",
  "governance.source.1.section": "Supplément 2",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "EA-4/02 M:2022 éq. (S9.1)",
  "governance.conformance.0.note":
    "Le modèle d’erreur d’indication E = lecture − valeur appliquée suit l’éq. (S9.1) : E_X = Vi_X − V_S (+ corrections). La cg-15 ne donne que les titres des colonnes du certificat, et non le modèle.",
  "governance.conformance.1.ref": "cg-15 (composantes de l’incertitude)",
  "governance.conformance.1.note":
    "L’incertitude déclarée tient compte de la résolution et de l’instabilité à court terme de l’instrument, combinées par somme quadratique avec la composante de l’étalon (étalonnage). Ce sont les trois composantes modélisées ici.",
  "governance.conformance.2.ref": "EA-4/02 M:2022 (résolution)",
  "governance.conformance.2.note":
    "La correction de résolution a des limites de ½ du chiffre le moins significatif (½·résolution) ⇒ composante de loi RECTANGULAIRE u = (résolution/2)/√3. (La NOTE de la cg-15 traite du facteur d’élargissement, et non du diviseur de résolution.)",
  "governance.conformance.3.ref": "EA-4/02 M:2022 (incertitude du calibrateur)",
  "governance.conformance.3.note":
    "Le certificat du calibrateur déclare son PROPRE facteur d’élargissement (k=2 dans l’exemple de l’EA-4/02). D’où u_referencia = incerteza_referencia / k_referencia — le k est saisi, non fixé à 2.",
  "governance.conformance.4.ref": "cg-15 + EA-4/02 (facteur k)",
  "governance.conformance.4.note":
    "La cg-15 v3.0 situe le facteur pour 95 % entre 1,65 (la composante rectangulaire domine) et 2 (la composante normale domine), affirme qu’il n’existe pas de formule fermée pour k et RECOMMANDE de choisir k dans la loi t avec le nombre effectif de degrés de liberté ν_eff. L’EA-4/02 n’admet un k = 2 fixe que si aucune contribution ne provient d’une évaluation de type A fondée sur moins de dix observations; ici, il y a 3 lectures. D’où k = t(ν_eff) par Welch–Satterthwaite, la même voie que pour la force, la fréquence et le pesage.",
  "governance.conformance.5.ref": "cg-15 (déclaration de l’incertitude)",
  "governance.conformance.5.note":
    "Énoncé type de l’incertitude élargie : U est l’incertitude-type multipliée par le facteur d’élargissement k, de sorte que la probabilité de couverture corresponde à environ 95 %.",
  "governance.conformance.6.ref":
    "EA-4/02 et NIT-DICLA-021 (degrés de liberté de k)",
  "governance.conformance.6.note":
    "Règle déclarée pour les degrés de liberté du facteur d’élargissement : tronquée. Le facteur k de la loi de Student est pris aux degrés de liberté effectifs tronqués à l’entier immédiatement inférieur, comme le prescrivent l’EA-4/02 et la NIT-DICLA-021 pour la lecture de leur tableau des facteurs d’élargissement et comme l’admet le GUM. Le certificat imprime cet entier. Cette méthode est écrite pour des laboratoires accrédités selon les règles de l’EA ou de la Cgcre. En dehors d’elles, le GUM admet aussi la règle fractionnaire, que le laboratoire peut déclarer dans la méthode.",
  "governance.conformance.7.ref":
    "EA-4/02 et EURAMET cg-18 (contribution dominante)",
  "governance.conformance.7.note":
    "Choix déclaré lorsqu’une contribution rectangulaire, triangulaire ou en U domine (les autres, ensemble, ne dépassent pas 0,3 fois celle-ci) : le facteur de cette loi. La sortie suit alors essentiellement la loi de cette contribution et la méthode des degrés de liberté effectifs ne s’applique pas. k est le facteur de la loi pour la probabilité déclarée (1,65 pour la loi rectangulaire à 95 %), et le certificat indique de quelle loi il provient. Le moteur identifie la contribution dominante, et l’écran de revue la montre. La méthode ne prend le facteur de la loi que lorsque l’intervalle qu’il donne couvre la probabilité déclarée à 0,5 point de pourcentage près (pour une contribution rectangulaire à 95,45 %, lorsque les autres, ensemble, ne dépassent pas 0,114 fois celle-ci); sinon elle garde le facteur de Student, et le certificat indique que l’intervalle couvre plus que la probabilité déclarée.",
  "governance.verificar.0.ref": "cg-15 tableaux 1–2",
  "governance.verificar.0.item":
    "PORTÉE : tension continue seulement (la cg-15 couvre aussi le courant continu, la résistance et la tension/le courant alternatifs — tableaux 1–2). C.a. REPORTÉ à la v1. Le courant continu et la résistance utilisent le même modèle d’erreur d’indication + RSS avec leurs propres unités (modèles distincts, à ajouter après revue).",
  "governance.verificar.1.ref": "EA-4/02 M:2022 (incertitude du calibrateur)",
  "governance.verificar.1.item":
    "L’incertitude ÉLARGIE U du certificat du calibrateur (incerteza_referencia) est remplie automatiquement à partir de l’étalon de référence sélectionné (modifiable) et ramenée ci-dessous à l’incertitude-type au moyen du k de ce même certificat; vérifiez-la par rapport au certificat.",
  "governance.verificar.2.ref": "cg-15 (instabilité à court terme)",
  "governance.verificar.2.item":
    "3 lectures répétées; moyenne arithmétique. La cg-15 traite l’instabilité à court terme de la lecture comme une composante du bilan.",
  "governance.verificar.3.item":
    "n=3 fixe pour correspondre aux 3 colonnes de lecture.",
  "governance.verificar.4.item":
    "Incertitude-type de la MOYENNE = s/√n (n=3). Si le résultat déclaré se rapporte à une lecture unique, l’EA-4/02 utiliserait directement s.",
  "governance.verificar.5.ref": "EA-4/02 M:2022 (étalon de référence)",
  "governance.verificar.5.item":
    "La valeur conventionnelle, l’incertitude élargie U et le facteur k du calibrateur/de l’étalon de référence sont remplis automatiquement à partir de l’étalon de référence sélectionné (modifiables); vérifiez-les par rapport au certificat du calibrateur avant l’émission.",
  "governance.verificar.6.ref":
    "EA-4/02 M:2022 + cg-15 (contributions situationnelles)",
  "governance.verificar.6.item":
    "Ajoutez les composantes situationnelles lorsque le montage l’exige : les corrections du calibrateur de l’EA-4/02 (dérive depuis le dernier étalonnage, décalage/non-linéarité/gain, température ambiante, tension du secteur, effet de charge à l’entrée) et la f.é.m. thermique (zéro non annulé, cg-15). Non modélisées — voir Composantes omises.",
  "governance.verificar.7.ref": "cg-15 + EA-4/02 (facteur k)",
  "governance.verificar.7.item":
    "DÉCISION citée (pas un point ouvert) : k provient de la loi t avec ν_eff, comme le recommande la cg-15 v3.0, sauf lorsque la résolution domine (les autres contributions, ensemble, ne dépassent pas 0,3 fois celle-ci) : la sortie est alors essentiellement rectangulaire, la méthode des degrés de liberté effectifs ne s’applique pas et k est celui de la loi rectangulaire, 1,65 à 95 %, comme le fait l’EA-4/02 dans l’exemple de 100 V. Le moteur identifie ce cas, et l’écran de revue le montre. La méthode ne prend le facteur de la loi que lorsque l’intervalle qu’il donne couvre la probabilité déclarée à 0,5 point de pourcentage près (pour une contribution rectangulaire à 95,45 %, lorsque les autres, ensemble, ne dépassent pas 0,114 fois celle-ci); sinon elle garde le facteur de Student, et le certificat indique que l’intervalle couvre plus que la probabilité déclarée.",
  "governance.omitted.0.appliesWhen":
    "calibrateur hors de sa période d’étalonnage ou présentant un historique de dérive important",
  "governance.omitted.0.ref": "EA-4/02 M:2022 (dérive du calibrateur)",
  "governance.omitted.0.component":
    "Dérive du calibrateur depuis le dernier étalonnage — composante rectangulaire de la correction δV_S (non modélisée; l’amplitude est fournie par le laboratoire).",
  "governance.omitted.1.appliesWhen":
    "utilisation hors des conditions de la spécification d’exactitude du calibrateur, ou point éloigné des points d’ajustage",
  "governance.omitted.1.ref":
    "EA-4/02 M:2022 (décalage, non-linéarité et gain)",
  "governance.omitted.1.component":
    "Effet du décalage, de la non-linéarité et des écarts de gain du calibrateur — composante rectangulaire de la correction δV_S.",
  "governance.omitted.2.appliesWhen":
    "température ambiante hors de la plage de la spécification du calibrateur (p. ex. 18 °C à 23 °C)",
  "governance.omitted.2.ref": "EA-4/02 M:2022 (température ambiante)",
  "governance.omitted.2.component":
    "Écart de la température ambiante hors de la plage spécifiée du calibrateur — composante rectangulaire de la correction δV_S.",
  "governance.omitted.3.appliesWhen":
    "tension du secteur hors de la plage de la spécification du calibrateur (p. ex. 210 V à 250 V)",
  "governance.omitted.3.ref": "EA-4/02 M:2022 (tension du secteur)",
  "governance.omitted.3.component":
    "Écart de la tension du secteur qui alimente le calibrateur hors de la plage spécifiée — composante rectangulaire de la correction δV_S.",
  "governance.omitted.4.appliesWhen":
    "résistance de charge aux bornes du calibrateur inférieure au minimum spécifié (p. ex. < 100 kΩ)",
  "governance.omitted.4.ref": "EA-4/02 M:2022 (effet de charge à l’entrée)",
  "governance.omitted.4.component":
    "Effet de charge à l’entrée dû à la résistance d’entrée finie du multimètre — composante de la correction δV_S.",
  "governance.omitted.5.appliesWhen": "zéro non annulé selon la cg-15",
  "governance.omitted.5.ref": "cg-15 (f.é.m. thermique)",
  "governance.omitted.5.component":
    "Force électromotrice (f.é.m.) thermique — zéro non annulé.",
  "governance.omitted.6.appliesWhen":
    "étalonnage en courant/tension alternatifs (c.a.)",
  "governance.omitted.6.ref": "cg-15 tableaux 1–2",
  "governance.omitted.6.component":
    "Tension/courant alternatifs, réactance et phase — méthode en courant continu seulement; c.a. reporté à la v1.",
  "governance.workedExample.source":
    "Recalculé de façon indépendante : packages/method-templates/reference/independent-reference.py (fractions exactes et mpmath, sans code du produit) à partir des formules et des entrées de l’exemple; le test vérifie chaque nombre déclaré par rapport à lui",
};
