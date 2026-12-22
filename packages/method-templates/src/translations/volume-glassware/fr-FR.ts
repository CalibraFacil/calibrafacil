import type { TemplateTranslation } from "../../types";

export const frFR: TemplateTranslation = {
  name: "Étalonnage gravimétrique de volume (verrerie)",
  description:
    "Étalonnage gravimétrique de la verrerie volumétrique (fioles jaugées, pipettes, burettes) à 20 °C : on pèse le récipient vide puis rempli d’eau ; la masse d’eau est convertie en volume par l’équation de l’ISO 4787 / EURAMET cg-19 éq. (1), avec la masse volumique de l’eau donnée par la formule de Tanaka (éq. 2). L’incertitude est propagée par le moteur GUM à partir des incertitudes des grandeurs d’entrée (EA-4/02 / cg-19). Brouillon en attente de revue métrologique.",
  "field.determinacoes.label": "Déterminations gravimétriques",
  "field.determinacoes.column.volume_nominal.label":
    "Volume nominal de la verrerie",
  "field.determinacoes.column.I_L.label": "Pesée du récipient plein (I_L)",
  "field.determinacoes.column.I_E.label": "Pesée du récipient vide (I_E)",
  "field.determinacoes.column.t_w.label": "Température de l’eau (t_w)",
  "field.determinacoes.column.rho_a.label": "Masse volumique de l’air (ρ_A)",
  "field.determinacoes.column.rho_b.label":
    "Masse volumique des poids de référence (ρ_B)",
  "field.determinacoes.column.gamma.label":
    "Coef. de dilatation volumique du matériau (γ)",
  "model.volume_v0.label": "Volume à 20 °C (V₀)",
  "certificate.section.0.title": "MÉTHODE",
  "certificate.section.0.paragraph.0":
    "Méthode gravimétrique (EURAMET cg-19 §6.1 éq. 5 / §6.4 éq. 16 / ISO 4787) : la masse d’eau contenue/délivrée est convertie en volume à 20 °C, avec la masse volumique de l’eau donnée par la formule de Tanaka (éq. 2) et la masse volumique des poids de référence (ρ_B) comme grandeur d’entrée. Le modèle ajoute des termes auxiliaires d’espérance nulle pour la lecture du ménisque (ΔV_men) et pour la répétabilité (ΔV_rep).",
  "certificate.section.1.title": "NOTATIONS",
  "certificate.section.1.item.0.term": "V₀",
  "certificate.section.1.item.0.definition":
    "Volume à la température de référence de 20 °C.",
  "certificate.section.1.item.1.term": "ρ_W",
  "certificate.section.1.item.1.definition":
    "Masse volumique de l’eau (Tanaka, cg-19 éq. 2).",
  "certificate.section.1.item.2.term": "ρ_B",
  "certificate.section.1.item.2.definition":
    "Masse volumique des poids de référence (cg-19 §6.3.5).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.2.title": "INCERTITUDE DE MESURE",
  "certificate.section.3.item.0":
    "Les résultats se rapportent exclusivement à l’instrument étalonné, au moment de l’étalonnage.",
  "certificate.section.3.item.1":
    "Ce certificat n’a pas de valeur en métrologie légale.",
  "scenario.envelope_agua_fria_5C.label":
    "Cas limite : eau à 5 °C (confirme l’absence d’erreur DOMAIN/EXPONENT)",
  "governance.summary":
    "Étalonnage gravimétrique de verrerie volumétrique (fiole jaugée / pipette) à la température de référence t0 = 20 °C. L’équation de mesure a été relevée dans le guide cité et concorde ; l’incertitude est propagée par le moteur GUM (sans coefficients de sensibilité dérivés à la main). BROUILLON en attente de revue métrologique.",
  "governance.source.0.title": "EURAMET cg-19",
  "governance.source.0.edition": "v4.1 (12/2025)",
  "governance.source.1.section":
    "source de l’équation de volume, citée par la cg-19",
  "governance.source.1.title": "ISO 4787",
  "governance.source.1.edition": "2010",
  "governance.source.2.section":
    "Annexe E (E.1 Welch–Satterthwaite + tableau E.1)",
  "governance.source.2.title": "EA-4/02",
  "governance.source.2.edition": "M:2022",
  "governance.conformance.0.ref": "cg-19 éq. (5) et éq. (16)",
  "governance.conformance.0.note":
    "V0 = Δm·A·B·C + ΔV_men + ΔV_rep, avec Δm = I_L − I_E, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). Les termes ΔV ont une espérance nulle : ils ne portent qu’une incertitude-type et leurs propres degrés de liberté.",
  "governance.conformance.1.ref": "cg-19 éq. (2)",
  "governance.conformance.1.note":
    "Masse volumique de l’eau ρ_W selon la formule de Tanaka avec les coefficients a1 = −3,983035 ; a2 = 301,797 ; a3 = 522528,9 ; a4 = 69,34881 ; a5 = 0,999974950 g/mL (transcription littérale de la p. 6). Intégrée à l’expression de V0 pour que l’incertitude de la température se propage par ρ_W et par le terme γ (corrélations correctement prises en compte).",
  "governance.conformance.2.ref": "cg-19 (masse volumique des poids)",
  "governance.conformance.2.note":
    "ρ_B (masse volumique des poids de référence) devient une grandeur d’entrée, issue du certificat du jeu de poids ou de la classe OIML R 111-1 (valeur par défaut de la cg-19 = 8,0 g/mL) ; t0 = 20 °C.",
  "governance.conformance.3.ref": "cg-19 (répétabilité et ménisque)",
  "governance.conformance.3.note":
    "ΔV_rep (répétabilité, type A, u = s(V0)/√n, ν = n − 1) et ΔV_men (lecture du ménisque, type B, ν = ∞). L’exemple de la cg-19 et l’ISO 4787 utilisent n = 10 remplissages → ν = 9.",
  "governance.conformance.4.ref": "cg-19 éq. (28) / EA-4/02 annexe E",
  "governance.conformance.5.ref":
    "EA-4/02 et NIT-DICLA-021 (degrés de liberté de k)",
  "governance.conformance.5.note":
    "Règle déclarée pour les degrés de liberté du facteur d’élargissement : tronquée. Le facteur k de la loi de Student est pris aux degrés de liberté effectifs tronqués à l’entier immédiatement inférieur, comme le prescrivent l’EA-4/02 et la NIT-DICLA-021 pour la lecture de leur tableau des facteurs d’élargissement et comme l’admet le GUM. Le certificat imprime cet entier. Cette méthode est écrite pour des laboratoires accrédités selon les règles de l’EA ou de la Cgcre. En dehors d’elles, le GUM admet aussi la règle fractionnaire, que le laboratoire peut déclarer dans la méthode.",
  "governance.conformance.6.ref":
    "EA-4/02 et EURAMET cg-18 (contribution dominante)",
  "governance.conformance.6.note":
    "Choix déclaré lorsqu’une contribution rectangulaire, triangulaire ou en U domine (les autres, ensemble, ne dépassent pas 0,3 fois celle-ci) : le facteur de cette loi. La sortie suit alors essentiellement la loi de cette contribution et la méthode des degrés de liberté effectifs ne s’applique pas. k est le facteur de la loi pour la probabilité déclarée (1,65 pour la loi rectangulaire à 95 %), et le certificat indique de quelle loi il provient. Le moteur identifie la contribution dominante, et l’écran de revue la montre. La méthode ne prend le facteur de la loi que lorsque l’intervalle qu’il donne couvre la probabilité déclarée à 0,5 point de pourcentage près (pour une contribution rectangulaire à 95,45 %, lorsque les autres, ensemble, ne dépassent pas 0,114 fois celle-ci) ; sinon elle garde le facteur de Student, et le certificat indique que l’intervalle couvre plus que la probabilité déclarée.",
  "governance.verificar.0.ref":
    "cg-19 / CIPM (incertitudes des grandeurs d’entrée)",
  "governance.verificar.0.item":
    "Les INCERTITUDES-TYPES des grandeurs d’entrée sont des valeurs REPRÉSENTATIVES, tirées de l’exemple traité de la cg-19 v4.1 (tableau 2). Le métrologue doit les remplacer par celles de ses propres certificats (balance, thermomètre, jeu de poids, masse volumique de l’air) et par la série de répétabilité du laboratoire.",
  "governance.verificar.1.ref": "cg-19 (masse volumique de l’air)",
  "governance.verificar.1.item":
    "ρ_A est prise comme grandeur d’entrée ; la cg-19 la déduit des T/P/HR ambiantes (CIPM). Saisie directement dans cette version.",
  "governance.verificar.2.ref": "cg-19 (masse volumique des poids)",
  "governance.verificar.2.item":
    "ρ_B (masse volumique des poids de référence) provient du certificat du jeu de poids ou de la classe OIML R 111-1 ; la valeur par défaut de 8,0 g/mL n’est que représentative.",
  "governance.verificar.3.ref": "cg-19 / ISO 4787 (répétabilité)",
  "governance.verificar.3.item":
    "ΔV_rep (répétabilité) : amplitude provisoire ; le laboratoire définit u = s(V0)/√n à partir de sa propre série. Le nombre de degrés de liberté ν = n − 1 (n = 10 remplissages → ν = 9) est ce qui rend ν_eff fini et conduit le moteur à déterminer k > 1,96.",
  "governance.verificar.4.ref": "cg-19 (ménisque)",
  "governance.verificar.4.item":
    "ΔV_men (lecture du ménisque) : amplitude provisoire, loi rectangulaire (diviseur √3) ou triangulaire (diviseur √6) selon le dispositif optique ; le laboratoire saisit l’incertitude-type déjà réduite.",
  "governance.verificar.5.item":
    "Le slug du type d’équipement est « pipeta » — il vaut aussi pour la fiole jaugée / la burette.",
  "governance.verificar.6.ref": "cg-19 (dilatation volumique)",
  "governance.verificar.6.item":
    "Coefficient de dilatation volumique = 3 × coefficient linéique (cg-19, note).",
  "governance.verificar.7.ref": "cg-19 (corrélations)",
  "governance.verificar.7.item":
    "Aucune corrélation modélisée entre les grandeurs d’entrée (p. ex. masse volumique de l’eau/température, traitées par la fonction ρ_W(t_w) intégrée).",
  "governance.omitted.0.appliesWhen":
    "instruments à piston ou variabilité de manipulation importante",
  "governance.omitted.0.ref": "cg-19 (manipulation)",
  "governance.omitted.0.component":
    "manipulation de l’instrument (pipettes à piston)",
  "field.determinacoes.column.t_a.label": "Température de l’air (t_A0)",
  "field.determinacoes.column.amplitude_t_w.label":
    "Plus grand écart de température dans l’eau (t_max − t_min)",
  "field.determinacoes.column.pureza_agua.label":
    "Limite de l’écart de masse volumique dû à la pureté de l’eau (ppm)",
  "field.determinacoes.column.u_evaporacao.label":
    "Incertitude-type de l’évaporation (u(δV_evap))",
  "model.volume_v0.quantity.dt_w.label":
    "Inhomogénéité de la température de l’eau",
  "model.volume_v0.quantity.dt_s.label":
    "Écart de température entre l’eau et l’instrument",
  "model.volume_v0.quantity.drho_w_form.label":
    "Formule de la masse volumique de l’eau (Tanaka)",
  "model.volume_v0.quantity.drho_w_pur.label": "Pureté de l’eau",
  "model.volume_v0.quantity.dv_evap.label": "Évaporation",
  "scenario.balao_1000mL_cg19.label":
    "Fiole de 1000 mL (EURAMET cg-19 v4.1, exemple 1)",
  "certificate.section.2.paragraph.0":
    "L’incertitude-type composée est propagée selon l’EA-4/02 à partir des incertitudes des grandeurs d’entrée de l’équation (5) de l’EURAMET cg-19 : les pesées, la température de l’eau, l’inhomogénéité de cette température et son écart avec celle de l’instrument (cg-19 §6.3.2), la masse volumique de l’eau avec l’incertitude de la formule de Tanaka et celle de la pureté de l’eau (§6.3.3), la masse volumique de l’air avec celle de la formule CIPM (§6.3.4), la masse volumique des poids de référence, le coefficient de dilatation, et les termes de lecture du ménisque (§6.3.7.1), d’évaporation (§6.3.8) et de répétabilité (§6.3.9).",
  "governance.measurand":
    "V0 = (I_L − I_E)·[1/(ρ_W(t_W + δt_W) + δρ_W,form + δρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t_W + δt_W + δt_s − t0)] + ΔV_men + ΔV_evap + ΔV_rep (ISO 4787 / cg-19 Eq. 5 et Eq. 16)",
  "governance.conformance.7.ref": "cg-19 (termes de l’équation 5)",
  "governance.conformance.7.note":
    "L’équation 5 de la cg-19 comporte des termes que le modèle inclut : δt_W, l’inhomogénéité de la température de l’eau, rectangulaire de demi-étendue (t_max − t_min)/2 ; δt_s, l’écart entre la température de l’eau et celle de l’instrument, rectangulaire de demi-étendue |t_A0 − t_W|/8 (l’approche prudente du guide) ; δρ_W,form, l’incertitude de la formule de Tanaka, 4,5 × 10⁻⁷ g/mL, que le guide dit d’ajouter ; δρ_W, la pureté de l’eau, rectangulaire avec la limite en ppm que le laboratoire déclare (de quelques ppm pour une eau pure de composition maîtrisée à 20 ppm) ; ΔV_evap, l’évaporation. L’incertitude de la formule CIPM de la masse volumique de l’air (2,4 × 10⁻⁴ en relatif) est déjà dans u(ρ_A), comme dans l’équation 12 du guide.",
  "governance.conformance.8.ref": "cg-19 (exemple 1)",
  "governance.conformance.8.note":
    "L’exemple de la fiole de 1000 mL est reproduit dans les chiffres imprimés de u (0,017 mL), ν_eff (19) et U (0,036 mL). Deux écarts ont leur cause dans le guide lui-même : le volume vaut 999,622 mL et non 999,628 mL, car la masse volumique de l’eau selon Tanaka à 19,11 °C est 0,998386 g/mL et le volume imprimé suppose 0,998381 g/mL sans dire pourquoi ; et k vaut 2,14 et non 2,15, car le moteur prend k à ν = 19, l’entier immédiatement inférieur à ν_eff, tandis que le guide lit la ligne ν = 18 de la table. L’incertitude de la température entre une seule fois, par la formule de Tanaka et par le terme de dilatation ; le guide ajoute u(ρ_W,t) = 1,24 × 10⁻⁶ g/mL là où son équation 10 donne 8,86 × 10⁻⁷ g/mL avec son propre u(t_W) = 0,0045 °C.",
  "governance.verificar.8.ref": "cg-19 (température, pureté et évaporation)",
  "governance.verificar.8.item":
    "Indiquez pour chaque détermination la température de l’air (pour l’écart entre l’eau et l’instrument), le plus grand écart de température mesuré dans l’eau, la limite de pureté de l’eau en ppm et l’incertitude-type de l’évaporation (zéro lorsque la pesée suit le réglage du ménisque ou que l’instrument est bouché).",
  "governance.omitted.1.ref": "cg-19 (corrélation entre les pesées)",
  "governance.omitted.1.component":
    "la corrélation r(I_L, I_E) entre les pesées du récipient plein et vide, que le guide dit faible et peut-être négligeable, sans lui donner de valeur",
  "governance.omitted.1.appliesWhen":
    "lorsque le laboratoire l’a estimée : déclarez-la comme corrélation entre I_L et I_E dans le modèle",
  "governance.omitted.2.ref": "cg-19 (masse)",
  "governance.omitted.2.component":
    "δm, les influences sur la masse que u(I_L) et u(I_E) ne couvrent pas, pour lesquelles le guide ne donne pas de valeur",
  "governance.omitted.2.appliesWhen": "lorsque le laboratoire les identifie",
  "certificate.section.1.item.3.definition":
    "Incertitude élargie U = k·u_c, k étant déterminé à partir du nombre effectif de degrés de liberté par Welch–Satterthwaite (loi de Student, 95,45 %).",
  "certificate.section.2.paragraph.1":
    "Le facteur d’élargissement k n’est pas fixé à 2 : le nombre effectif de degrés de liberté est estimé par la formule de Welch–Satterthwaite (cg-19 §6.7 éq. 28 / EA-4/02 annexe E) et le k de Student pour 95,45 % en est déduit ; le terme de répétabilité, à nombre fini de degrés de liberté (ν = n − 1), rend ν_eff fini (cf. cg-19 §7.1.5).",
  "governance.conformance.4.note":
    "Facteur d’élargissement k NON fixé à 2 : ν_eff estimé par Welch–Satterthwaite et k de Student pour 95,45 % déterminé par le moteur, comme dans la table des facteurs d’élargissement de l’EA-4/02 et dans l’exemple de la cg-19. Le terme ΔV_rep, à ν fini, rend ν_eff fini → k > 2 (cf. l’exemple de la cg-19 : ν_eff = 19 → k = 2,14).",
  "governance.workedExample.source":
    "Recalculé de façon indépendante : packages/method-templates/reference/independent-reference.py (fractions exactes et mpmath, sans code du produit) à partir des formules et des entrées de l’exemple ; le test vérifie chaque nombre déclaré par rapport à lui ; k tiré de la loi de Student à 95,45 % avec le ν_eff de Welch–Satterthwaite tronqué à l’entier immédiatement inférieur",
};
