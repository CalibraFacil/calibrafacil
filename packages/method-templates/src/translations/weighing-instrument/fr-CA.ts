import type { TemplateTranslation } from "../../types";

export const frCA: TemplateTranslation = {
  name: "Étalonnage d’un instrument de pesage à fonctionnement non automatique (IPFNA) par erreur d’indication",
  description:
    "Étalonnage d’instruments de pesage à fonctionnement non automatique (balances électroniques) par erreur d’indication E = indication − m_ref (masse conventionnelle des poids étalons), selon l’EURAMET cg-18. Incertitude combinant la répétabilité (type A), l’arrondissage au zéro et en charge, l’excentration, l’incertitude des poids étalons, la poussée de l’air et la dérive, par somme quadratique; facteur d’élargissement k par Welch–Satterthwaite + loi de Student à 95,45 % (annexe B3). Convection reportée ({{verify}}). Brouillon en attente de revue métrologique.",
  "field.pontos_pesagem.label": "Points d’étalonnage de pesage",
  "field.pontos_pesagem.column.carga_nominal.label": "Charge nominale du point",
  "field.pontos_pesagem.column.m_ref.label":
    "Masse conventionnelle des poids étalons (m_ref)",
  "field.pontos_pesagem.column.indicacao.label":
    "Indication à l’essai d’erreur (I)",
  "field.pontos_pesagem.column.incerteza_padrao.label":
    "Incertitude élargie des poids étalons (U)",
  "field.pontos_pesagem.column.k_referencia.label":
    "Facteur k du certificat de l’étalon",
  "field.pontos_pesagem.column.resolucao.label": "Résolution / échelon (d)",
  "field.pontos_pesagem.column.u_empuxo.label":
    "Incertitude due à la poussée de l’air (u(δm_B))",
  "field.pontos_pesagem.column.deriva.label":
    "Limite de dérive des poids étalons (D)",
  "model.erro_indicacao.label": "Erreur d’indication (E)",
  "curveFit.aproximacao_erro.label":
    "Erreur d’indication approchée par une droite passant par l’origine (E_appr)",
  "model.erro_indicacao.quantity.I.label":
    "Indication lors de l’essai d’erreur",
  "model.erro_indicacao.quantity.m_ref.label":
    "Masse conventionnelle des étalons",
  "model.erro_indicacao.quantity.dI_dig0.label": "Arrondi au zéro",
  "model.erro_indicacao.quantity.dI_digL.label": "Arrondi sous charge",
  "model.erro_indicacao.quantity.dI_rep.label": "Répétabilité d’une indication",
  "model.erro_indicacao.quantity.dI_ecc.label": "Excentration",
  "model.erro_indicacao.quantity.dm_B.label": "Poussée de l’air",
  "model.erro_indicacao.quantity.dm_D.label": "Dérive des étalons",
  "certificate.section.0.title": "MÉTHODE",
  "certificate.section.0.paragraph.0":
    "L’étalonnage est réalisé par comparaison entre la masse conventionnelle des poids étalons et l’indication de l’instrument. L’erreur d’indication est E = indication − m_ref (EURAMET cg-18 §7.1-1).",
  "certificate.section.1.title": "CONVENTIONS",
  "certificate.section.1.item.0.term": "m_ref",
  "certificate.section.1.item.0.definition":
    "Masse conventionnelle des poids étalons de référence.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Erreur d’indication (indication − m_ref).",
  "certificate.section.1.item.2.term": "d",
  "certificate.section.1.item.2.definition": "Résolution / échelon.",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition": "Incertitude élargie (U = k·u_c).",
  "certificate.section.2.title": "INCERTITUDE DE MESURE",
  "certificate.section.2.paragraph.0":
    "L’incertitude-type composée a été déterminée selon l’EA-4/02 / cg-18 §7.1.3, en combinant par somme quadratique la répétabilité (type A), l’arrondissage au zéro et en charge, l’excentration, l’incertitude des poids étalons, la poussée de l’air et la dérive.",
  "certificate.section.2.paragraph.1":
    "L’incertitude élargie est U = k·u_c, le facteur d’élargissement k étant déterminé à partir du nombre effectif de degrés de liberté (Welch–Satterthwaite) et de la loi de Student pour une probabilité de couverture d’environ 95,45 % (cg-18 annexe B3). k tend vers 2 lorsque les contributions de type B prédominent et augmente (p. ex. ~2,87 à charge nulle) lorsque la répétabilité prédomine. Lorsqu’une contribution rectangulaire domine (les autres, ensemble, ne dépassent pas 0,3 fois celle-ci), k est le facteur de la loi rectangulaire, 1,65 pour 95 % (EA-4/02 §S9.14). La méthode ne prend le facteur de la loi que lorsque l’intervalle qu’il donne couvre la probabilité déclarée à 0,5 point de pourcentage près (pour une contribution rectangulaire à 95,45 %, lorsque les autres, ensemble, ne dépassent pas 0,114 fois celle-ci); sinon elle garde le facteur de Student, et le certificat indique que l’intervalle couvre plus que la probabilité déclarée.",
  "certificate.section.2.paragraph.2":
    "{{verify}} La contribution de la convection (§7.1.2.4) n’est pas incluse (pertinente pour la classe F1 ou supérieure).",
  "certificate.section.3.item.0":
    "Les résultats se rapportent exclusivement à l’instrument étalonné, au moment de l’étalonnage.",
  "certificate.section.3.item.1":
    "Ce certificat n’a aucune valeur aux fins de la métrologie légale.",
  "scenario.ponto_100g_h1.label":
    "Point 100 g (cg-18 annexe H1, classe E2, option 1)",
  "scenario.aproximacao_h1.label":
    "Quatre charges et l’approximation de l’erreur par une droite passant par l’origine (cg-18 annexe H1, poussée de l’air selon la variation de température, H1.4/A)",
  "governance.summary":
    "Modèle de masse générique, fondé sur un guide (EURAMET cg-18) : étalonnage de balance/IPFNA par erreur d’indication, avec le bilan d’incertitude validé par rapport à l’exemple H1 du guide. Brouillon en attente de revue métrologique.",
  "governance.measurand": "E = indication − m_ref (cg-18)",
  "governance.source.0.title": "EURAMET cg-18",
  "governance.source.0.edition": "v4.0",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.source.2.section": "Tableau 2",
  "governance.source.2.title": "UKAS LAB 14",
  "governance.source.2.edition": "éd. 8 (déc. 2025)",
  "governance.conformance.0.ref": "cg-18 (erreur d’indication)",
  "governance.conformance.0.note":
    "E = I − m_ref, où I est l’indication de l’ESSAI D’ERREUR (lecture nette charge − sans charge) et m_ref la masse conventionnelle des poids étalons. L’écart-type de répétabilité s provient d’un essai DISTINCT de ≥5 chargements — les deux sont gardés séparés ici.",
  "governance.conformance.1.ref": "cg-18 (incertitude de l’indication)",
  "governance.conformance.1.note":
    "u²(I) = d₀²/12 + d_L²/12 + u²(δI_rep) + u²(δI_ecc) : arrondissage des lectures au zéro ET en charge (chacune de loi rectangulaire, d/(2√3)), répétabilité (type A, s) et excentration. À un point sans poids (masse de référence nulle), l’indication est le zéro lui-même : seuls l’arrondissage au zéro et la répétabilité contribuent, comme dans l’exemple du guide, et l’arrondissage en charge n’entre pas.",
  "governance.conformance.2.ref":
    "cg-18 (incertitude de la masse de référence)",
  "governance.conformance.2.note":
    "u²(m_ref) = u²(δm_c) + u²(δm_B) + u²(δm_D) [+ u²(δm_conv)] : valeur certifiée U/k, poussée de l’air et dérive.",
  "governance.conformance.3.ref": "cg-18 (incertitude-type composée)",
  "governance.conformance.3.note":
    "Combinaison par somme quadratique (RSS), grandeurs d’entrée non corrélées.",
  "governance.conformance.4.ref":
    "EA-4/02 et NIT-DICLA-021 (degrés de liberté de k)",
  "governance.conformance.4.note":
    "Règle déclarée pour les degrés de liberté du facteur d’élargissement : tronquée. Le facteur k de la loi de Student est pris aux degrés de liberté effectifs tronqués à l’entier immédiatement inférieur, comme le prescrivent l’EA-4/02 et la NIT-DICLA-021 pour la lecture de leur tableau des facteurs d’élargissement et comme l’admet le GUM. Le certificat imprime cet entier. Cette méthode est écrite pour des laboratoires accrédités selon les règles de l’EA ou de la Cgcre. En dehors d’elles, le GUM admet aussi la règle fractionnaire, que le laboratoire peut déclarer dans la méthode.",
  "governance.conformance.5.ref":
    "EA-4/02 et EURAMET cg-18 (contribution dominante)",
  "governance.conformance.5.note":
    "Choix déclaré lorsqu’une contribution rectangulaire, triangulaire ou en U domine (les autres, ensemble, ne dépassent pas 0,3 fois celle-ci) : le facteur de cette loi. La sortie suit alors essentiellement la loi de cette contribution et la méthode des degrés de liberté effectifs ne s’applique pas. k est le facteur de la loi pour la probabilité déclarée (1,65 pour la loi rectangulaire à 95 %), et le certificat indique de quelle loi il provient. Le moteur identifie la contribution dominante, et l’écran de revue la montre. La méthode ne prend le facteur de la loi que lorsque l’intervalle qu’il donne couvre la probabilité déclarée à 0,5 point de pourcentage près (pour une contribution rectangulaire à 95,45 %, lorsque les autres, ensemble, ne dépassent pas 0,114 fois celle-ci); sinon elle garde le facteur de Student, et le certificat indique que l’intervalle couvre plus que la probabilité déclarée.",
  "governance.verificar.0.item":
    "La poussée de l’air u(δm_B) entre comme incertitude-type (u_empuxo); calculez-la au moyen des équations de poussée de l’air de la cg-18, à partir de la masse volumique de l’air ou de l’erreur maximale tolérée de la classe du poids. Pour les poids E2/E1, la poussée de l’air DOMINE généralement le bilan — n’utilisez pas 0. La limite de dérive D des poids (deriva : D = k_D·U, k_D entre 1 et 3, ou l’erreur maximale tolérée de la classe sans historique, selon la cg-18) entre comme loi rectangulaire, u(δm_D) = D/√3; elle est remplie automatiquement à partir de l’étalon de référence sélectionné lorsque l’étalon déclare une limite de dérive (modifiable); vérifiez-la par rapport au certificat. Ce modèle prend la poussée de l’air comme incertitude-type de loi normale; la méthode de balance par équilibre de masse la prend comme rectangulaire de demi-étendue donnée. Avec la poussée dominante, k suit ici Student (environ 2,00) et peut là être le facteur rectangulaire 1,65, ce qui donne un U environ 17 % plus petit pour le même bilan (dans l’exemple de 150 g du guide : 0,00221 g contre 0,00267 g).",
  "governance.verificar.1.item":
    "La convection dépend de la situation — pertinente pour la classe F1 ou meilleure et fonction de l’acclimatation; ajoutez u(δm_conv)=Δm_conv/√3 lorsqu’elle s’applique.",
  "governance.verificar.2.item":
    "Le diviseur de répétabilité est s (indication unique de l’essai d’erreur); n’utilisez s/√N que si l’indication rapportée est la moyenne de N lectures. Ici, indicacao est une lecture unique : on utilise donc s.",
  "governance.verificar.3.item":
    "La masse conventionnelle m_ref, l’incertitude élargie U et le facteur k du poids étalon sont remplis automatiquement à partir de l’étalon de référence sélectionné (modifiables); vérifiez-les par rapport au certificat de l’étalon avant l’émission (cg-18 : u(δm_c) = U/k; dans la plupart des certificats, k=2). Pour une charge composée de plusieurs poids, additionnez les δm_c de chaque poids ARITHMÉTIQUEMENT (corrélés), et non en quadrature (cg-18; UKAS LAB 14) — la somme arithmétique ≥ somme quadratique; c’est donc le traitement CONSERVATEUR.",
  "governance.verificar.4.item":
    "CONFIRMÉ (audit par rapport à la cg-18 annexe B3 + EA-4/02 tableau E.1) : le facteur d’élargissement k est CALCULÉ (ν_eff par Welch–Satterthwaite + loi de Student bilatérale à 95,45 %) et reproduit le tableau H1 du guide (ν_eff≈15538, k=2,00 au point 100 g). Les formules d’élargissement ont été conservées sans modification. ν_rep = n−1 = 4 vaut pour exactement 5 lectures de répétabilité; termes de type B avec ν=∞.",
  "governance.omitted.0.appliesWhen":
    "classe F1 ou meilleure; fonction de l’acclimatation",
  "governance.omitted.0.ref": "cg-18 (convection)",
  "governance.omitted.0.component": "Convection u(δm_conv) = Δm_conv/√3",
  "governance.omitted.1.appliesWhen":
    "instrument à échelons multiples / à étendues multiples (d varie avec la charge)",
  "governance.omitted.1.ref": "cg-18 (échelon)",
  "governance.omitted.1.component":
    "Échelon unique : le modèle utilise un seul d (colonne resolucao) au zéro (d₀) comme en charge (d_L), c’est-à-dire qu’il suppose d₀ = d_L. Pour un instrument à échelons multiples, d_I varie avec la charge (note de la cg-18 sur les instruments à échelons multiples) — saisissez le d de l’étendue de chaque point.",
  "governance.workedExample.source":
    "EURAMET cg-18 v4.0, annexe H1/A, option 1, charge de 99,9999 g; les chiffres que le guide imprime (erreur, contributions, u(E), ν(eff), k et U(E)) et les autres nombres déclarés sont vérifiés par rapport à la référence indépendante packages/method-templates/reference/independent-reference.py",
  "field.repetibilidade.label": "Essai de répétabilité",
  "field.repetibilidade.column.carga.label": "Charge d’essai",
  "field.repetibilidade.column.leitura_1.label": "Lecture 1",
  "field.repetibilidade.column.leitura_2.label": "Lecture 2",
  "field.repetibilidade.column.leitura_3.label": "Lecture 3",
  "field.repetibilidade.column.leitura_4.label": "Lecture 4",
  "field.repetibilidade.column.leitura_5.label": "Lecture 5",
  "field.excentricidade.label": "Essai d’excentration",
  "field.excentricidade.column.posicao.label": "Position de la charge",
  "field.excentricidade.column.indicacao.label":
    "Indication à la position (I_Li)",
  "field.indicacao_centro.label": "Indication avec la charge au centre (I_L1)",
  "field.carga_excentricidade.label":
    "Charge de l’essai d’excentration (L_ecc)",
  "formula.media_repetibilidade.label": "Moyenne de l’essai de répétabilité",
  "formula.variancia.label": "Variance d’une indication (s²)",
  "formula.desvio_padrao.label": "Écart-type d’une indication (s)",
  "formula.maior_variancia.label":
    "Plus grande variance de l’essai de répétabilité (s²)",
  "formula.diferenca_excentricidade.label":
    "Écart à l’indication au centre (ΔI_ecc)",
  "formula.diferenca_excentricidade_abs.label":
    "Écart absolu à l’indication au centre",
  "formula.maior_diferenca_excentricidade.label":
    "Plus grand écart d’excentration (|ΔI_ecc|max)",
  "certificate.section.2.paragraph.3":
    "L’écart-type de répétabilité déclaré se rapporte à une seule indication, et le plus grand d’entre eux entre dans l’incertitude de chaque point (EURAMET cg-18 §7.1.1.3, §8.3). L’excentration est déclarée par l’écart ΔI_ecc entre l’indication à chaque position et l’indication avec la charge au centre, et par le plus grand d’entre eux, qui entre dans l’incertitude proportionnellement à la charge (cg-18 §6.3, §7.1.1.4; DOQ-CGCRE-097 10.4.1).",
  "governance.omitted.2.ref": "cg-18 (incertitude en service)",
  "governance.omitted.2.component":
    "Incertitude d’un résultat de pesée en service : ce n’est pas un résultat d’étalonnage. La cg-18 l’admet comme information jointe au certificat « sans en faire partie », et elle dépend de conditions d’utilisation que l’étalonnage ne mesure pas (variation de température sur le site, poussée de l’air sur les objets pesés, intervalle entre ajustages, mode de fonctionnement).",
  "governance.omitted.2.appliesWhen":
    "lorsque le client demande l’incertitude en service; calculez-la avec les conditions d’utilisation qu’il déclare",
};
