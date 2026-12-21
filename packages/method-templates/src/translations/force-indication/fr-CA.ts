import type { TemplateTranslation } from "../../types";

export const frCA: TemplateTranslation = {
  name: "Étalonnage en force par erreur d’indication",
  description:
    "Étalonnage d’instruments de mesure de force (dynamomètres / cellules de charge) par comparaison directe avec une force de référence. Erreur d’indication E = lecture moyenne − valeur de référence; incertitude élargie combinant la répétabilité (type A), la résolution (comptée deux fois → loi triangulaire r/√6), la contribution de l’étalon (W_cal/2 avec le k du certificat), la dérive de la sensibilité et la température, par somme quadratique (EURAMET cg-04 éq. 26). Facteur d’élargissement k par Welch–Satterthwaite + loi de Student à 95,45 % (EA-4/02 annexe E). Brouillon en attente de revue métrologique.",
  "field.pontos_forca.label": "Points d’étalonnage en force",
  "field.pontos_forca.column.valor_referencia.label":
    "Force de référence (valeur conventionnelle)",
  "field.pontos_forca.column.incerteza_referencia.label":
    "Incertitude élargie de l’étalon (U)",
  "field.pontos_forca.column.k_referencia.label":
    "Facteur k du certificat de l’étalon",
  "field.pontos_forca.column.resolucao.label": "Résolution de l’instrument",
  "field.pontos_forca.column.u_deriva.label":
    "Incertitude due à la dérive de la sensibilité (u_drift)",
  "field.pontos_forca.column.u_temperatura.label":
    "Incertitude due à l’effet de la température (u_TCS)",
  "field.pontos_forca.column.leitura_1.label": "Lecture 1",
  "field.pontos_forca.column.leitura_2.label": "Lecture 2",
  "field.pontos_forca.column.leitura_3.label": "Lecture 3",
  "model.erro_forca.label": "Erreur d’indication (E)",
  "model.erro_forca.quantity.F_i.label": "Indication moyenne de l’instrument",
  "model.erro_forca.quantity.F_ref.label": "Force de référence",
  "model.erro_forca.quantity.dF_res_zero.label":
    "Résolution de la lecture du zéro",
  "model.erro_forca.quantity.dF_res_carga.label":
    "Résolution de la lecture sous charge",
  "model.erro_forca.quantity.dF_deriva.label": "Dérive de la sensibilité",
  "model.erro_forca.quantity.dF_temperatura.label": "Effet de la température",
  "certificate.section.0.title": "MÉTHODE",
  "certificate.section.0.paragraph.0":
    "L’étalonnage est réalisé par comparaison directe entre la force de référence appliquée et l’indication de l’instrument. L’erreur d’indication est E = indication moyenne − valeur de référence (EURAMET cg-04 §6 / ISO 376).",
  "certificate.section.1.title": "CONVENTIONS",
  "certificate.section.1.item.0.term": "VC",
  "certificate.section.1.item.0.definition":
    "Valeur conventionnelle de la force de référence.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Erreur d’indication (indication − VC).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Incertitude élargie (U = k·u_c), le k étant indiqué avec le résultat.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Facteur d’élargissement obtenu par la loi de Student à ≈95,45 % (Welch–Satterthwaite); il varie avec le nombre effectif de degrés de liberté.",
  "certificate.section.2.title": "INCERTITUDE DE MESURE",
  "certificate.section.2.paragraph.0":
    "L’incertitude-type composée a été déterminée selon l’EURAMET cg-04 §7.1 (éq. 26) et l’EA-4/02, en combinant par somme quadratique les contributions de la répétabilité (type A), de la résolution (comptée au zéro et en charge), de l’étalon de référence, de la dérive de la sensibilité et de l’effet de la température.",
  "certificate.section.2.paragraph.1":
    "L’incertitude élargie est U = k·u_c, le facteur d’élargissement k étant déterminé à partir du nombre effectif de degrés de liberté (Welch–Satterthwaite) et de la loi de Student pour une probabilité de couverture d’environ 95,45 % (EA-4/02 annexe E). Comme l’essai comporte 3 lectures (moins de 10 observations), un k = 2 fixe n’est pas applicable (EA-4/02 §5.3) : k tend vers 2 lorsque les termes de type B prédominent et augmente lorsque la répétabilité prédomine. Lorsqu’une contribution rectangulaire domine (les autres, ensemble, ne dépassent pas 0,3 fois celle-ci), k est le facteur de la loi rectangulaire, 1,65 pour 95 % (EA-4/02 §S9.14).",
  "certificate.section.2.paragraph.2":
    "Les contributions situationnelles de l’EURAMET cg-04 §7.1 (réversibilité/hystérésis, chargement aux extrémités, composantes parasites/reproductibilité, profil temps-charge, approximations de l’équation d’interpolation, appareil indicateur de remplacement, force dynamique et effets électromagnétiques) sont incluses par le laboratoire lorsqu’elles s’appliquent — voir la liste « Composantes omises » de la méthode, qui indique où et quand chacune s’applique.",
  "certificate.section.3.item.0":
    "Les résultats se rapportent exclusivement à l’instrument étalonné, au moment de l’étalonnage.",
  "certificate.section.3.item.1":
    "Ce certificat n’a aucune valeur aux fins de la métrologie légale.",
  "scenario.ponto_1kN.label":
    "Point de 1 kN, U_étalon 0,5 N (k=2), résolution 0,1 N",
  "scenario.ponto_1kN_repeti_domina.label":
    "Point de 1 kN avec U_étalon 0,01 N — la répétabilité domine",
  "governance.summary":
    "Étalonnage en force par erreur d’indication (dynamomètre / cellule de charge) par comparaison directe avec une force de référence. BROUILLON en attente de revue métrologique : modélise la répétabilité, la résolution (au zéro et en charge), l’étalon de référence, la dérive et la température; les autres contributions de la cg-04 dépendent de la situation (voir Composantes omises).",
  "governance.measurand": "E = lecture moyenne − force de référence",
  "governance.source.0.section": "éq. (26) + annexe A éq. (19) + annexe B",
  "governance.source.0.title": "EURAMET cg-04",
  "governance.source.0.edition": "v3.0 (02/2022)",
  "governance.source.1.section": "Annexe E (éq. E.1 + tableau E.1)",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "cg-04 v3.0 éq. (26)",
  "governance.conformance.0.note":
    "Les contributions sont additionnées en quadrature (RSS) et l’incertitude élargie est W = k·w_c. Ce modèle additionne sous cette forme la répétabilité, la résolution, l’étalon de référence, la dérive de la sensibilité et la température; le k est calculé, non fixé à 2.",
  "governance.conformance.1.ref": "cg-04 v3.0 (« Calibration uncertainty »)",
  "governance.conformance.1.note":
    "La contribution de l’étalon de référence est W_cal/2 — la moitié de l’incertitude élargie de la section 6, c’est-à-dire l’incertitude élargie du certificat divisée par le facteur k de CE certificat. D’où u_referencia = incerteza_referencia / k_referencia (le k est saisi, non présumé).",
  "governance.conformance.2.ref":
    "cg-04 v3.0 annexe A éq. (19) + annexe B (w_res)",
  "governance.conformance.2.note":
    "La résolution de l’indicateur est comptée DEUX fois (lecture au zéro ET en charge), chaque part de loi rectangulaire r/(2√3), en quadrature — ce qui équivaut à une loi triangulaire r/√6. D’où u_resolucao = resolucao/√6 (et non resolucao/√12).",
  "governance.conformance.3.ref": "EA-4/02 M:2022 annexe E",
  "governance.conformance.3.note":
    "Un k = 2 fixe exige qu’aucun terme de type A ne provienne de moins de dix observations. Comme l’essai comporte 3 lectures (ν = n−1 = 2), le k est obtenu par le ν_eff de Welch–Satterthwaite (éq. E.1) et la loi de Student à 95,45 % (tableau E.1); les termes de type B ont ν=∞.",
  "governance.conformance.4.ref": "cg-04 v3.0 / ISO 376",
  "governance.conformance.4.note":
    "Le modèle d’erreur d’indication E = indication moyenne − valeur de référence suit l’étalonnage des instruments de mesure de force (ISO 376) décrit à la section 6.",
  "governance.conformance.5.ref":
    "EA-4/02 et NIT-DICLA-021 (degrés de liberté de k)",
  "governance.conformance.5.note":
    "Règle déclarée pour les degrés de liberté du facteur d’élargissement : tronquée. Le facteur k de la loi de Student est pris aux degrés de liberté effectifs tronqués à l’entier immédiatement inférieur, comme le prescrivent l’EA-4/02 et la NIT-DICLA-021 pour la lecture de leur tableau des facteurs d’élargissement et comme l’admet le GUM. Le certificat imprime cet entier. Cette méthode est écrite pour des laboratoires accrédités selon les règles de l’EA ou de la Cgcre. En dehors d’elles, le GUM admet aussi la règle fractionnaire, que le laboratoire peut déclarer dans la méthode.",
  "governance.conformance.6.ref":
    "EA-4/02 et EURAMET cg-18 (contribution dominante)",
  "governance.conformance.6.note":
    "Choix déclaré lorsqu’une contribution rectangulaire, triangulaire ou en U domine (les autres, ensemble, ne dépassent pas 0,3 fois celle-ci) : le facteur de cette loi. La sortie suit alors essentiellement la loi de cette contribution et la méthode des degrés de liberté effectifs ne s’applique pas. k est le facteur de la loi pour la probabilité déclarée (1,65 pour la loi rectangulaire à 95 %), et le certificat indique de quelle loi il provient. Le moteur identifie la contribution dominante, et l’écran de revue la montre.",
  "governance.verificar.0.ref": "cg-04 v3.0 (w_drift)",
  "governance.verificar.0.item":
    "VALEUR à saisir : incertitude-type de la dérive de la sensibilité (u_deriva). Loi rectangulaire, ± la plus grande variation entre étalonnages successifs divisée par √3. N’utilisez 0 qu’en l’absence d’historique de dérive; sinon, saisissez la valeur de votre instrument.",
  "governance.verificar.1.ref": "cg-04 v3.0 éq. (29) (w_TCS)",
  "governance.verificar.1.item":
    "VALEUR à saisir : incertitude-type due à l’effet de la température sur la sensibilité (u_temperatura), éq. 29, loi rectangulaire. Utilisez 0 lorsque l’instrument est utilisé à la température d’étalonnage; sinon, saisissez la valeur obtenue avec le coefficient TCS de votre capteur.",
  "governance.verificar.2.ref":
    "cg-04 v3.0 (« Calibration uncertainty » = W_cal/2)",
  "governance.verificar.2.item":
    "La valeur conventionnelle, l’incertitude élargie U et le facteur k de l’étalon de référence sont remplis automatiquement à partir de l’étalon de référence sélectionné (modifiables); vérifiez-les par rapport au certificat de l’étalon avant l’émission.",
  "governance.verificar.3.ref": "cg-04 v3.0 / ISO 376",
  "governance.verificar.3.item":
    "La répétabilité (type A) utilise l’incertitude-type de la MOYENNE = s/√n (n=3). Si le résultat s’applique à une lecture unique plutôt qu’à la moyenne, on utilise directement s — point de décision pour la revue.",
  "governance.verificar.4.ref": "cg-04 v3.0 (contributions situationnelles)",
  "governance.verificar.4.item":
    "Les contributions situationnelles de la cg-04 (réversibilité, chargement aux extrémités, composantes parasites/reproductibilité, profil temps-charge, approximations de l’interpolation, appareil indicateur de remplacement, force dynamique, effets électromagnétiques) NE sont PAS dans le modèle; ajoutez-les lorsque l’utilisation correspond au cas indiqué dans Composantes omises.",
  "governance.omitted.0.appliesWhen":
    "mesure de forces décroissantes, sans correction à partir des données d’étalonnage",
  "governance.omitted.0.ref": "cg-04 v3.0 éq. (27)",
  "governance.omitted.0.component":
    "Réversibilité / hystérésis — w_rev = v/(100%·√3) (loi rectangulaire), v = erreur relative de réversibilité (ISO 376)",
  "governance.omitted.1.appliesWhen":
    "utilisation en compression hors des conditions de l’essai de chargement de l’ISO 376, ou utilisation en traction",
  "governance.omitted.1.ref": "cg-04 v3.0 (chargement aux extrémités)",
  "governance.omitted.1.component":
    "Conditions de chargement aux extrémités (end-loading) — essai de la plaque d’appui (bearing pad) de l’ISO 376",
  "governance.omitted.2.appliesWhen":
    "utilisation soumise à des forces parasites plus grandes qu’à l’étalonnage; ajoutez la composante en tournant l’instrument autour de son axe entre les séries",
  "governance.omitted.2.ref":
    "cg-04 v3.0 (composantes parasites / reproductibilité)",
  "governance.omitted.2.component":
    "Composantes parasites / reproductibilité (rotation/repositionnement) — la reproductibilité ne vaut que pour la moyenne de 3 séries sur la machine d’étalonnage",
  "governance.omitted.3.appliesWhen":
    "instrument sensible à la durée d’application de la charge; ajoutez-la lorsque le fluage ou la dérive ne couvrent pas l’effet",
  "governance.omitted.3.ref": "cg-04 v3.0 (profil temps-charge)",
  "governance.omitted.3.component":
    "Profil temps-charge — différence entre l’attente de 30 s de l’ISO 376 et l’utilisation ultérieure (p. ex. ISO 7500-1)",
  "governance.omitted.4.appliesWhen":
    "interpolation linéaire entre les points sur l’indicateur au lieu de l’équation d’étalonnage du certificat",
  "governance.omitted.4.ref": "cg-04 v3.0 (approximations de l’équation)",
  "governance.omitted.4.component":
    "Approximations linéaires de l’équation d’interpolation / de l’équation d’étalonnage",
  "governance.omitted.5.appliesWhen":
    "capteur utilisé avec un appareil indicateur différent de celui de l’étalonnage",
  "governance.omitted.5.ref":
    "cg-04 v3.0 (appareil indicateur de remplacement)",
  "governance.omitted.5.component":
    "Effet de l’appareil indicateur de remplacement — écart entre l’indicateur de l’étalonnage et celui de l’utilisation",
  "governance.omitted.6.appliesWhen":
    "utilisation en conditions dynamiques (réponse en fréquence)",
  "governance.omitted.6.ref": "cg-04 v3.0 (force dynamique)",
  "governance.omitted.6.component":
    "Nature dynamique de la force mesurée — exige une analyse de mesure dynamique (non détaillée dans la cg-04)",
  "governance.omitted.7.appliesWhen":
    "utilisation dans un environnement soumis à des perturbations électromagnétiques importantes",
  "governance.omitted.7.ref": "cg-04 v3.0 (effets électromagnétiques)",
  "governance.omitted.7.component":
    "Effets électromagnétiques (CEM) — peuvent influer de façon importante sur la mesure",
  "governance.workedExample.source":
    "Recalculé de façon indépendante : packages/method-templates/reference/independent-reference.py (fractions exactes et mpmath, sans code du produit) à partir des formules et des entrées de l’exemple; le test vérifie chaque nombre déclaré par rapport à lui",
};
