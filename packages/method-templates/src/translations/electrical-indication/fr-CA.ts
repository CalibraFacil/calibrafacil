import type { TemplateTranslation } from "../../types";

export const frCA: TemplateTranslation = {
  name: "Étalonnage d’un multimètre (tension continue) par erreur d’indication",
  description:
    "Étalonnage de multimètres numériques en tension continue par comparaison directe de l’indication avec une source/un calibrateur de référence. Erreur d’indication E = lecture moyenne − valeur appliquée (EA-4/02, éq. S9.1); incertitude par somme quadratique de la répétabilité/instabilité à court terme (type A), de la résolution (loi rectangulaire, ½·résolution/√3, EA-4/02) et de l’étalon (U élargie du certificat divisée par le k de ce même certificat, EA-4/02). Pour un multimètre numérique de faible résolution, le bilan est dominé par la résolution (essentiellement rectangulaire) : la méthode du nombre effectif de degrés de liberté de l’annexe E NE s’applique PAS (EA-4/02) et on adopte le facteur k=2 recommandé par la cg-15. Tension continue seulement; c.a. reporté. Brouillon en attente de revue métrologique.",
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
  "formula.media.label": "Indication moyenne",
  "formula.erro.label": "Erreur d’indication (E)",
  "formula.desvio_padrao.label": "Écart-type expérimental",
  "formula.u_repetibilidade.label": "Incertitude de répétabilité (type A)",
  "formula.u_resolucao.label": "Incertitude due à la résolution",
  "formula.u_referencia.label": "Incertitude de l’étalon de référence",
  "formula.u_combinada.label": "Incertitude-type composée",
  "formula.u_expandida.label": "Incertitude élargie (U)",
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
    "Incertitude élargie (U = k·u_c), avec k = 2.",
  "certificate.section.2.title": "INCERTITUDE DE MESURE",
  "certificate.section.2.paragraph.0":
    "L’incertitude-type composée a été déterminée selon l’EA-4/02, par somme quadratique des contributions de la répétabilité/instabilité à court terme, de la résolution (composante de loi rectangulaire de demi-largeur ½·résolution, EA-4/02 §S9.7) et de l’étalon de référence (EA-4/02 §S9.6); les trois contributions déclarées suivent la cg-15 §5.1.5.1.",
  "certificate.section.2.paragraph.1":
    "Pour un multimètre de faible résolution, le bilan est dominé par la résolution et la loi résultante est essentiellement rectangulaire. Dans ce cas, la méthode du nombre effectif de degrés de liberté de l’annexe E de l’EA-4/02 ne s’applique pas (EA-4/02 §S9.11). L’incertitude élargie est déclarée comme l’incertitude-type multipliée par un facteur d’élargissement k = 2, ce qui correspond à une probabilité de couverture d’au moins 95 % — le facteur recommandé de façon générale par la cg-15 §5.1.5.4, qui situe k entre 1,65 (lorsque la part rectangulaire domine) et 2 (lorsque la part normale domine) et indique qu’il n’existe pas de formule fermée pour k.",
  "certificate.section.2.paragraph.2":
    "Remarque : pour l’exemple particulier de 100 V de l’EA-4/02 §S9.12, dominé par la résolution, le guide rapporte k = 1,65 (loi rectangulaire). Cette méthode adopte k = 2 selon la recommandation générale de la cg-15 §5.1.5.4 — point à confirmer par le métrologue pour chaque étendue d’utilisation.",
  "certificate.section.2.paragraph.3":
    "S’applique uniquement à la tension continue; c.a. reporté. Les contributions situationnelles (dérive, décalage/non-linéarité/gain, température ambiante et tension du secteur du calibrateur — EA-4/02 §S9.8; f.é.m. thermique — cg-15 §3.4.6.1) sont incluses par le laboratoire lorsqu’elles s’appliquent (voir la liste « Composantes omises » de la méthode).",
  "certificate.section.3.item.0":
    "Les résultats se rapportent exclusivement à l’instrument étalonné, au moment de l’étalonnage (cg-15 §5.1.6.1).",
  "certificate.section.3.item.1":
    "Ce certificat n’a aucune valeur aux fins de la métrologie légale.",
  "scenario.ponto_10V.label":
    "Point de 10 V en tension continue, U_étalon 5 mV (k=2), résolution 1 mV",
  "governance.summary":
    "Étalonnage d’un multimètre numérique en tension continue par erreur d’indication. BROUILLON en attente de revue métrologique : somme en quadrature (RSS) de la répétabilité/instabilité (type A), de la résolution (loi rectangulaire ½·résolution/√3, EA-4/02) et de l’étalon (U du certificat ÷ le k de ce même certificat, EA-4/02). Comme le bilan est dominé par la résolution (essentiellement rectangulaire), l’annexe E de l’EA-4/02 ne s’applique pas et on adopte le facteur k=2 recommandé par la cg-15.",
  "governance.measurand":
    "E = lecture moyenne − valeur appliquée (EA-4/02, éq. S9.1)",
  "governance.source.0.section":
    "NOTE sur le facteur k pour un multimètre numérique de faible résolution",
  "governance.source.0.title": "EURAMET cg-15",
  "governance.source.0.edition": "v2.0 (03/2011)",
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
    "Pour un multimètre numérique de faible résolution, le bilan est dominé par la résolution : la loi résultante est essentiellement rectangulaire, et la méthode du nombre effectif de degrés de liberté de l’annexe E NE s’applique donc PAS (EA-4/02). La cg-15 situe le facteur à 95 % entre 1,65 (la part rectangulaire domine) et 2 (la part normale domine), affirme qu’il n’existe pas de formule fermée pour k et RECOMMANDE k=2 en général. D’où U = 2·u_c — décision citée, et non la voie de l’annexe E utilisée pour la force, la fréquence et le pesage.",
  "governance.conformance.5.ref": "cg-15 (déclaration de l’incertitude)",
  "governance.conformance.5.note":
    "Formulation type de la déclaration de l’incertitude élargie : U est l’incertitude-type multipliée par k = 2 (≈95 %).",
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
    "DÉCISION citée (et non point en suspens) : pour un multimètre numérique de faible résolution, le bilan est dominé par la résolution (essentiellement rectangulaire) — l’annexe E de l’EA-4/02 ne s’applique pas et la cg-15 recommande k=2 en général. Pour l’exemple de 100 V, l’EA-4/02 rapporte k=1,65 (loi rectangulaire pure); confirmez pour chaque étendue d’utilisation que la composante de résolution domine réellement avant de fixer k=2.",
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
