import type { TemplateTranslation } from "../../types";

export const frCA: TemplateTranslation = {
  name: "Étalonnage d’un instrument de mesure de force en usage industriel par comparaison directe",
  description:
    "Étalonnage d’un instrument de mesure de force en usage industriel (dynamomètre, capteur de force avec indicateur, indicateur de force d’une machine d’essai) par comparaison directe, à forces croissantes, avec une force de référence (machine de force ou instrument de transfert étalonné), en trois séries, comme l’EURAMET cg-4 v3.0 traite l’étalonnage des machines d’essai selon l’ISO 7500-1 (annexe B). Erreur d’indication E = moyenne des trois séries − force de référence. Incertitude selon l’équation (30) du cg-4 : répétabilité (écart-type de la moyenne des séries), résolution au zéro et à la force appliquée, et les contributions de l’étalon (étalonnage, température, dérive et approximation de l’équation d’interpolation, équation (32)). Il ne s’agit pas de la classification d’un instrument de transfert selon l’ISO 376, que cette méthode n’effectue pas. Facteur d’élargissement k par Welch–Satterthwaite et la loi de Student à 95,45 %. Brouillon en attente de revue métrologique.",
  "field.pontos_forca.label": "Points d’étalonnage en force",
  "field.pontos_forca.column.valor_referencia.label": "Force de référence",
  "field.pontos_forca.column.incerteza_referencia.label":
    "Incertitude élargie de la force de référence (U)",
  "field.pontos_forca.column.k_referencia.label":
    "Facteur k du certificat de l’étalon",
  "field.pontos_forca.column.resolucao_zero.label":
    "Résolution de l’indicateur au zéro",
  "field.pontos_forca.column.resolucao.label":
    "Résolution de l’indicateur à la force appliquée",
  "field.pontos_forca.column.u_aproximacao.label":
    "Incertitude-type de l’approximation de l’équation d’interpolation de l’étalon",
  "field.pontos_forca.column.leitura_1.label": "Indication dans la série 1",
  "field.pontos_forca.column.leitura_2.label": "Indication dans la série 2",
  "field.pontos_forca.column.leitura_3.label": "Indication dans la série 3",
  "field.deriva_padrao.label":
    "Plus grande variation relative de la sensibilité de l’étalon entre deux étalonnages consécutifs",
  "field.coef_temperatura_padrao.label":
    "Coefficient de température de la sensibilité de l’étalon",
  "field.diferenca_temperatura.label":
    "Écart entre la température de cet étalonnage et celle de l’étalonnage de l’étalon",
  "model.erro_forca.label": "Erreur d’indication (E)",
  "model.erro_forca.quantity.F_i.label":
    "Moyenne des indications dans les trois séries",
  "model.erro_forca.quantity.F_ref.label": "Force de référence",
  "model.erro_forca.quantity.dF_res_zero.label":
    "Résolution de l’indicateur au zéro",
  "model.erro_forca.quantity.dF_res_carga.label":
    "Résolution de l’indicateur à la force appliquée",
  "model.erro_forca.quantity.dF_temperatura.label": "Température de l’étalon",
  "model.erro_forca.quantity.dF_deriva.label":
    "Dérive de la sensibilité de l’étalon",
  "model.erro_forca.quantity.dF_aproximacao.label":
    "Approximation de l’équation d’interpolation de l’étalon",
  "certificate.section.0.title": "MÉTHODE",
  "certificate.section.0.paragraph.0":
    "L’étalonnage est réalisé par comparaison directe entre la force de référence et l’indication de l’instrument, à forces croissantes, en trois séries. L’erreur d’indication est E = moyenne des indications dans les trois séries − force de référence, comme l’EURAMET cg-4 v3.0 traite l’étalonnage des instruments de force en usage industriel (section 7.2 et annexe B). Cet étalonnage ne classe pas l’instrument selon l’ISO 376.",
  "certificate.section.1.title": "CONVENTIONS",
  "certificate.section.1.item.0.term": "F_ref",
  "certificate.section.1.item.0.definition": "Force de référence.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Erreur d’indication (moyenne des indications − F_ref).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Incertitude élargie (U = k·u_c), le k étant indiqué avec le résultat.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Facteur d’élargissement obtenu par la loi de Student à ≈95,45 % (Welch–Satterthwaite); il varie avec le nombre effectif de degrés de liberté.",
  "certificate.section.2.title": "INCERTITUDE DE MESURE",
  "certificate.section.2.paragraph.0":
    "L’incertitude-type composée a été déterminée selon l’EURAMET cg-4 v3.0, équations (30) à (32), et l’EA-4/02, en combinant quadratiquement la répétabilité (écart-type de la moyenne des trois séries), la résolution de l’indicateur au zéro et à la force appliquée, l’incertitude de la force de référence (U/k du certificat de l’étalon), l’effet de la température et la dérive de la sensibilité de l’étalon, et l’approximation de son équation d’interpolation.",
  "certificate.section.2.paragraph.1":
    "L’incertitude élargie est U = k·u_c, le facteur d’élargissement k étant déterminé à partir du nombre effectif de degrés de liberté (Welch–Satterthwaite) et de la loi de Student pour une probabilité d’élargissement d’environ 95,45 % (EA-4/02 annexe E). Comme la répétabilité provient de trois séries (moins de dix observations), un k = 2 fixe ne s’applique pas (EA-4/02 §5.3) : k tend vers 2 lorsque les termes de type B prédominent et augmente lorsque la répétabilité prédomine. Lorsqu’une contribution rectangulaire domine (les autres, ensemble, ne dépassent pas 0,3 fois celle-ci), k est le facteur de la loi rectangulaire, 1,65 pour 95 % (EA-4/02 §S9.14). La méthode ne prend le facteur de la loi que lorsque l’intervalle qu’il donne couvre la probabilité déclarée à 0,5 point de pourcentage près (pour une contribution rectangulaire à 95,45 %, lorsque les autres, ensemble, ne dépassent pas 0,114 fois celle-ci); sinon elle garde le facteur de Student, et le certificat indique que l’intervalle couvre plus que la probabilité déclarée.",
  "certificate.section.2.paragraph.2":
    "Les résultats valent pour des forces croissantes et pour le mode de chargement (traction ou compression) de l’étalonnage. Les contributions de l’usage ultérieur de l’instrument (réversibilité à forces décroissantes, conditions d’introduction de la force, composantes parasites, profil temps-charge, indicateur de remplacement, force dynamique, effets électromagnétiques ; EURAMET cg-4 section 7.1) ne font pas partie de cette incertitude d’étalonnage.",
  "certificate.section.3.item.0":
    "Les résultats se rapportent exclusivement à l’instrument étalonné, au moment de l’étalonnage.",
  "certificate.section.3.item.1":
    "Ce certificat n’a aucune valeur aux fins de la métrologie légale.",
  "scenario.ponto_2kN_cg4_anexo_b.label":
    "Point de 2 kN de l’annexe B de l’EURAMET cg-4 : erreurs des trois séries du guide (0,43 %, 0,41 % et 0,49 %), erreur moyenne de 0,443 % (le guide imprime 0,44 %) et répétabilité de 0,024 %",
  "scenario.ponto_1kN_repeti_domina.label":
    "Point de 1 kN avec un U de l’étalon de 0,01 N et un étalon sans dérive ni effet de température : la répétabilité domine",
  "governance.summary":
    "Étalonnage d’un instrument de mesure de force en usage industriel par comparaison directe, à forces croissantes et en trois séries, comme l’EURAMET cg-4 v3.0 traite l’étalonnage selon l’ISO 7500-1 (équations 30 à 32, annexe B). Le bilan reproduit celui de l’annexe B du guide. Il ne couvre pas la classification des instruments de transfert selon l’ISO 376. BROUILLON en attente de revue métrologique.",
  "governance.measurand":
    "E = moyenne des indications dans les trois séries − force de référence (EURAMET cg-4 v3.0)",
  "governance.source.0.section": "équations (30) à (32) ; annexe B",
  "governance.source.0.title": "EURAMET cg-4",
  "governance.source.0.edition": "v3.0 (02/2022)",
  "governance.source.1.section": "annexe E (éq. E.1 + tableau E.1)",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref":
    "cg-4 v3.0, sections 6 et 7 (quel étalonnage)",
  "governance.conformance.0.note":
    "Le cg-4 traite deux cas d’étalonnage d’instruments. L’étalonnage d’un instrument de transfert selon l’ISO 376 comporte six séries avec des rotations de 120°, des séries décroissantes, un essai de fluage, l’erreur de zéro et l’équation d’interpolation ajustée, et son incertitude additionne huit composantes (équation 15), avec k = 2 fondé sur au moins 32 déformations. L’étalonnage d’un instrument en usage industriel contre une force de référence (ISO 7500-1, annexe B) comporte trois séries croissantes et l’incertitude de l’équation (30). Cette méthode est le second cas.",
  "governance.conformance.1.ref": "cg-4 v3.0 éq. (30) et (31)",
  "governance.conformance.1.note":
    "W = k·√(w_rep² + w_res² + w_std²). w_rep est l’écart-type de la moyenne de l’erreur dans les trois séries (type A, ν = 2). w_res additionne la résolution au zéro et à la force appliquée, chacune divisée par √12 (loi rectangulaire de demi-étendue r/2).",
  "governance.conformance.2.ref": "cg-4 v3.0 éq. (32)",
  "governance.conformance.2.note":
    "w_std = √(w_cal² + w_temp² + w_drift² + w_approx²) : l’incertitude de la force de référence (U/k du certificat de l’étalon), l’effet de la température (coefficient de température de l’étalon multiplié par l’écart à la température de son étalonnage, loi rectangulaire), la dérive (la plus grande variation de la sensibilité de l’étalon entre deux étalonnages consécutifs, loi rectangulaire) et l’approximation de l’équation d’interpolation de l’étalon (nulle lorsque l’indicateur utilise l’équation d’étalonnage du certificat).",
  "governance.conformance.3.ref": "cg-4 v3.0, annexe B",
  "governance.conformance.3.note":
    "L’exemple de la méthode est le point de 2 kN de l’annexe B du guide, avec les indications que donnent les erreurs des trois séries que le guide imprime (0,43 %, 0,41 % et 0,49 % de 2000 N : 2008,6 N, 2008,2 N et 2009,8 N) : l’erreur moyenne est de 0,443 % (le guide imprime 0,44 %) et la répétabilité de 0,024 %, et le bilan reproduit w_res 0,204 %, w_cal 0,160 %, w_temp 0,003 %, w_drift 0,058 %, w_c 0,267 %, et W 0,534 % (11 N) avec k = 2. Les forces de référence de chaque série de l’annexe B proviennent des coefficients d’étalonnage de l’instrument de transfert, que le guide n’imprime pas ; chaque série prend donc la force nominale comme référence. Les neuf points de l’annexe sont vérifiés dans un test.",
  "governance.conformance.4.ref": "cg-4 v3.0 éq. (30) et EA-4/02",
  "governance.conformance.4.note":
    "L’annexe B double w_c (k = 2). L’équation (30) laisse k ouvert, et l’EA-4/02 n’admet k = 2 que si aucun terme de type A ne provient de moins de dix observations ; avec trois séries ν = 2, cette méthode prend donc k de la loi de Student au nombre effectif de degrés de liberté (Welch–Satterthwaite). Dans l’exemple de l’annexe B la répétabilité est faible et k = 2,00 ; lorsqu’elle domine, k atteint 4,5.",
  "governance.conformance.5.ref": "cg-4 v3.0 (répétabilité regroupée)",
  "governance.conformance.5.note":
    "La répétabilité provient des trois séries de chaque point, comme dans l’annexe B ; le guide ne la tire pas de l’historique de l’instrument, et la méthode ne déclare pas de répétabilité regroupée.",
  "governance.conformance.6.ref":
    "EA-4/02 et NIT-DICLA-021 (degrés de liberté de k)",
  "governance.conformance.6.note":
    "Règle déclarée pour les degrés de liberté du facteur d’élargissement : tronquée. Le facteur k de la loi de Student est pris aux degrés de liberté effectifs tronqués à l’entier immédiatement inférieur, comme le prescrivent l’EA-4/02 et la NIT-DICLA-021 pour la lecture de leur tableau des facteurs d’élargissement et comme l’admet le GUM. Le certificat imprime cet entier. Cette méthode est écrite pour des laboratoires accrédités selon les règles de l’EA ou de la Cgcre. En dehors d’elles, le GUM admet aussi la règle fractionnaire, que le laboratoire peut déclarer dans la méthode.",
  "governance.conformance.7.ref":
    "EA-4/02 et EURAMET cg-18 (contribution dominante)",
  "governance.conformance.7.note":
    "Choix déclaré lorsqu’une contribution rectangulaire, triangulaire ou en U domine (les autres, ensemble, ne dépassent pas 0,3 fois celle-ci) : le facteur de cette loi. La sortie suit alors essentiellement la loi de cette contribution et la méthode des degrés de liberté effectifs ne s’applique pas. k est le facteur de la loi pour la probabilité déclarée (1,65 pour la loi rectangulaire à 95 %), et le certificat indique de quelle loi il provient. Le moteur identifie la contribution dominante, et l’écran de revue la montre. La méthode ne prend le facteur de la loi que lorsque l’intervalle qu’il donne couvre la probabilité déclarée à 0,5 point de pourcentage près (pour une contribution rectangulaire à 95,45 %, lorsque les autres, ensemble, ne dépassent pas 0,114 fois celle-ci); sinon elle garde le facteur de Student, et le certificat indique que l’intervalle couvre plus que la probabilité déclarée.",
  "governance.verificar.0.ref": "cg-4 v3.0 éq. (32) (w_cal)",
  "governance.verificar.0.item":
    "La force de référence, l’incertitude élargie U et le facteur k de l’étalon sont remplis à partir de l’étalon sélectionné (modifiables). Pour un instrument de transfert, U est l’incertitude de la force calculée par son équation d’interpolation à la force du point (celle de son certificat) ; vérifiez-la sur le certificat avant d’émettre.",
  "governance.verificar.1.ref": "cg-4 v3.0 (w_drift)",
  "governance.verificar.1.item":
    "VALEUR à saisir : la plus grande variation relative de la sensibilité de l’étalon entre deux étalonnages consécutifs, en %, prise comme demi-étendue d’une loi rectangulaire. Sans historique, le cg-4 suggère de l’estimer d’après le comportement d’étalons semblables ; n’utilisez 0 que pour une machine à poids morts.",
  "governance.verificar.2.ref": "cg-4 v3.0 éq. (29) (w_temp)",
  "governance.verificar.2.item":
    "VALEUR à saisir : le coefficient de température de la sensibilité de l’étalon (%/K, d’après la spécification du fabricant ; l’éq. 29 le donne pour 10 K) et l’écart entre la température de cet étalonnage et celle de l’étalonnage de l’étalon.",
  "governance.verificar.3.ref": "cg-4 v3.0 (résolution)",
  "governance.verificar.3.item":
    "La résolution au zéro et à la force appliquée est celle de l’indicateur ; si la lecture fluctue de plus que la résolution, utilisez la moitié de l’étendue de la fluctuation.",
  "governance.verificar.4.ref": "cg-4 v3.0 (approximation de l’équation)",
  "governance.verificar.4.item":
    "u_aproximacao est nulle lorsque l’indicateur de l’étalon utilise l’équation d’étalonnage de son certificat ; lorsqu’il interpole linéairement entre des points, saisissez l’incertitude-type de cette approximation.",
  "governance.omitted.0.appliesWhen":
    "étalonnage d’un instrument de transfert pour sa classification selon l’ISO 376",
  "governance.omitted.0.ref": "cg-4 v3.0 (ISO 376)",
  "governance.omitted.0.component":
    "Classification d’un instrument de transfert selon l’ISO 376 : reproductibilité sur des séries tournées de 120° (w₂), répétabilité dans une orientation (w₃), fluage (w₅), dérive du zéro (w₆) et interpolation (w₈), avec l’équation d’interpolation ajustée et la courbe de w_c ajustée sur l’étendue. La méthode évalue chaque point séparément et n’ajuste ni équation d’interpolation ni courbe d’incertitude : le moteur donne un résultat scalaire par point.",
  "governance.omitted.1.appliesWhen":
    "lorsque le client demande des forces décroissantes ; la méthode n’étalonne que des forces croissantes",
  "governance.omitted.1.ref": "cg-4 v3.0 éq. (27)",
  "governance.omitted.1.component":
    "Réversibilité — w_rev = v/(100 %·√3), d’une série décroissante",
  "governance.omitted.2.appliesWhen":
    "étalon lu avec une résolution non négligeable devant son incertitude ; ajoutez-la dans u_aproximacao ou dans l’incertitude de l’étalon",
  "governance.omitted.2.ref": "cg-4 v3.0 (résolution de l’étalon)",
  "governance.omitted.2.component":
    "Résolution de l’indicateur de l’instrument de transfert, que l’annexe B ne compte pas (négligeable avec une lecture à 10⁻⁵ mV/V)",
  "governance.omitted.3.appliesWhen":
    "incertitude d’usage, que le client calcule avec les conditions d’usage ; ce n’est pas un résultat de cet étalonnage",
  "governance.omitted.3.ref": "cg-4 v3.0 (usage ultérieur)",
  "governance.omitted.3.component":
    "Conditions d’introduction de la force, composantes parasites, profil temps-charge, indicateur de remplacement, force dynamique et effets électromagnétiques lors de l’usage ultérieur de l’instrument",
  "governance.workedExample.source":
    "EURAMET cg-4 v3.0, annexe B, force nominale de 2 kN, avec les erreurs des trois séries que le guide imprime ; les contributions, w_c et W imprimés (avec le facteur 2 du guide) et les autres nombres déclarés sont vérifiés avec la référence indépendante packages/method-templates/reference/independent-reference.py",
};
