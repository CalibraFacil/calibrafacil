import type { TemplateTranslation } from "../../types";

export const frFR: TemplateTranslation = {
  name: "Étalonnage gravimétrique de volume (verrerie)",
  description:
    "Étalonnage gravimétrique de verrerie volumétrique à un trait (fioles, pipettes) à 20 °C : à chaque remplissage, on pèse le récipient vide et rempli d’eau, et la masse d’eau est convertie en volume par l’équation ISO 4787 / EURAMET cg-19 éq. (1), avec la masse volumique de l’eau par la formule de Tanaka (éq. 2). Le résultat est la moyenne des remplissages, avec la répétabilité s(V₀)/√n des remplissages eux-mêmes ; les incertitudes de la balance, du thermomètre, du ménisque, des masses volumiques de l’air et des poids et du coefficient de dilatation sont des données de l’étalonnage. L’incertitude est propagée par le moteur GUM (EA-4/02 / cg-19). Brouillon en attente de revue métrologique.",
  "field.ponto.label": "Volume étalonné",
  "field.ponto.column.volume_nominal.label": "Volume nominal de la verrerie",
  "field.determinacoes.label": "Remplissages (au moins deux)",
  "field.determinacoes.column.I_L.label": "Pesée du récipient plein (I_L)",
  "field.determinacoes.column.I_E.label": "Pesée du récipient vide (I_E)",
  "field.determinacoes.column.t_w.label": "Température de l’eau (t_w)",
  "field.t_a.label": "Température de l’air (t_A0)",
  "field.amplitude_t_w.label":
    "Plus grand écart de température dans l’eau (t_max − t_min)",
  "field.pureza_agua.label":
    "Limite de l’écart de masse volumique dû à la pureté de l’eau (ppm)",
  "field.u_evaporacao.label": "Incertitude-type de l’évaporation (u(δV_evap))",
  "field.rho_a.label": "Masse volumique de l’air (ρ_A)",
  "field.rho_b.label": "Masse volumique des poids de référence (ρ_B)",
  "field.gamma.label": "Coef. de dilatation volumique du matériau (γ)",
  "field.u_balanca.label":
    "Incertitude-type d’une pesée (étalonnage et résolution de la balance)",
  "field.u_termometro.label":
    "Incertitude-type de la température de l’eau (étalonnage et résolution du thermomètre)",
  "field.u_rho_a.label":
    "Incertitude-type de la masse volumique de l’air (u(ρ_A))",
  "field.u_rho_b.label":
    "Incertitude-type de la masse volumique des poids (u(ρ_B))",
  "field.gamma_semiamplitude.label":
    "Demi-étendue du coefficient de dilatation (rectangulaire)",
  "field.menisco_semiamplitude.label":
    "Demi-étendue de l’ajustage du ménisque de cet instrument (rectangulaire)",
  "formula.volume_enchimento.label": "Volume à 20 °C de chaque remplissage",
  "formula.media_I_L.label": "Moyenne des pesées du récipient plein",
  "formula.media_I_E.label": "Moyenne des pesées du récipient vide",
  "formula.media_t_w.label": "Moyenne de la température de l’eau",
  "formula.desvio_v0.label": "Écart-type des volumes des remplissages (s(V₀))",
  "formula.n_enchimentos.label": "Nombre de remplissages (n)",
  "model.volume_v0.label": "Volume à 20 °C (V₀), moyenne des remplissages",
  "model.volume_v0.quantity.I_L.label": "Moyenne des pesées du récipient plein",
  "model.volume_v0.quantity.I_E.label": "Moyenne des pesées du récipient vide",
  "model.volume_v0.quantity.t_w.label": "Moyenne de la température de l’eau",
  "model.volume_v0.quantity.dt_w.label":
    "Inhomogénéité de la température de l’eau",
  "model.volume_v0.quantity.dt_s.label":
    "Écart de température entre l’eau et l’instrument",
  "model.volume_v0.quantity.drho_w_form.label":
    "Formule de la masse volumique de l’eau (Tanaka)",
  "model.volume_v0.quantity.drho_w_pur.label": "Pureté de l’eau",
  "model.volume_v0.quantity.rho_a.label": "Masse volumique de l’air",
  "model.volume_v0.quantity.rho_b.label":
    "Masse volumique des poids de référence",
  "model.volume_v0.quantity.gamma.label": "Coefficient de dilatation cubique",
  "model.volume_v0.quantity.dv_men.label": "Ajustage du ménisque",
  "model.volume_v0.quantity.dv_evap.label": "Évaporation",
  "model.volume_v0.quantity.dv_rep.label":
    "Répétabilité de la moyenne des remplissages",
  "certificate.section.0.title": "MÉTHODE",
  "certificate.section.0.paragraph.0":
    "Méthode gravimétrique (EURAMET cg-19 §6.1 éq. 5 / §6.4 éq. 16 / ISO 4787) : à chaque remplissage, la masse d’eau contenue ou délivrée est convertie en volume à 20 °C, avec la masse volumique de l’eau par la formule de Tanaka (éq. 2). Le volume déclaré est la moyenne des n remplissages ; l’écart-type s(V₀) des volumes des remplissages et n sont déclarés avec lui (cg-19 §6.3.9, note 1).",
  "certificate.section.1.title": "NOTATIONS",
  "certificate.section.1.item.0.term": "V₀",
  "certificate.section.1.item.0.definition":
    "Volume à la température de référence de 20 °C, moyenne des remplissages.",
  "certificate.section.1.item.1.term": "ρ_W",
  "certificate.section.1.item.1.definition":
    "Masse volumique de l’eau (Tanaka, cg-19 éq. 2).",
  "certificate.section.1.item.2.term": "ρ_B",
  "certificate.section.1.item.2.definition":
    "Masse volumique des poids de référence (cg-19 §6.3.5).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Incertitude élargie U = k·u_c, k étant déterminé à partir du nombre effectif de degrés de liberté par Welch–Satterthwaite (loi de Student, 95,45 %).",
  "certificate.section.2.title": "INCERTITUDE DE MESURE",
  "certificate.section.2.paragraph.0":
    "L’incertitude-type composée est propagée selon l’EA-4/02 à partir des incertitudes des grandeurs d’entrée de l’équation (5) de l’EURAMET cg-19, chacune celle de l’étalonnage lui-même : les pesées (balance), la température de l’eau (thermomètre), l’inhomogénéité de cette température et son écart à celle de l’instrument (cg-19 §6.3.2), la masse volumique de l’eau avec l’incertitude de la formule de Tanaka et celle de la pureté de l’eau (§6.3.3), la masse volumique de l’air (§6.3.4), la masse volumique des poids de référence, le coefficient de dilatation, l’ajustage du ménisque de cet instrument (§6.3.7.1), l’évaporation (§6.3.8) et la répétabilité de la moyenne des remplissages, u(δV_rep) = s(V₀)/√n (§6.3.9, éq. 15).",
  "certificate.section.2.paragraph.1":
    "Le facteur d’élargissement k n’est pas fixé à 2 : le nombre effectif de degrés de liberté est estimé par la formule de Welch–Satterthwaite (cg-19 §6.7 éq. 28 / EA-4/02 annexe E), avec ν = n − 1 pour la répétabilité, et le k de Student pour 95,45 % en est déduit ; avec peu de remplissages, k est nettement supérieur à 2.",
  "certificate.section.3.item.0":
    "Les résultats se rapportent exclusivement à l’instrument étalonné, au moment de l’étalonnage.",
  "certificate.section.3.item.1":
    "Ce certificat n’a pas de valeur en métrologie légale.",
  "scenario.pipeta_10mL_tres_enchimentos.label":
    "Pipette jaugée de 10 mL, classe A, trois remplissages, balance de 0,1 mg",
  "scenario.envelope_agua_fria_5C.label":
    "Cas limite : eau à 5 °C (confirme l’absence d’erreur DOMAIN/EXPONENT)",
  "governance.summary":
    "Étalonnage gravimétrique de verrerie volumétrique à un trait (fiole jaugée / pipette) à la température de référence t0 = 20 °C. Le résultat est la moyenne des remplissages, comme dans la cg-19, avec la répétabilité des remplissages eux-mêmes ; l’incertitude est propagée par le moteur GUM (sans coefficients de sensibilité dérivés à la main). BROUILLON en attente de revue métrologique.",
  "governance.measurand":
    "V0 = (Ī_L − Ī_E)·[1/(ρ_W(t̄_W + δt_W) + δρ_W,form + δρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t̄_W + δt_W + δt_s − t0)] + ΔV_men + ΔV_evap + ΔV_rep, avec les moyennes des n remplissages (ISO 4787 / cg-19 éq. 5 et éq. 16)",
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
  "governance.conformance.0.ref": "cg-19 (équation du volume)",
  "governance.conformance.0.note":
    "V0 = Δm·A·B·C + ΔV_men + ΔV_evap + ΔV_rep, où Δm est la moyenne de I_L − I_E sur les remplissages, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). Les termes ΔV ont une espérance nulle : ils ne portent qu’une incertitude-type et leurs propres degrés de liberté.",
  "governance.conformance.1.ref": "cg-19 (masse volumique de l’eau)",
  "governance.conformance.1.note":
    "Masse volumique de l’eau ρ_W par la formule de Tanaka avec les coefficients a1=−3.983035, a2=301.797, a3=522528.9, a4=69.34881, a5=0.999974950 g/mL. Intégrée à l’expression de V0 pour que l’incertitude de la température se propage par ρ_W et par le terme γ ; l’incertitude de la formule elle-même, 4,5 × 10⁻⁷ g/mL, est celle du guide et ne dépend pas du laboratoire.",
  "governance.conformance.2.ref": "cg-19 (répétabilité)",
  "governance.conformance.2.note":
    "Le volume déclaré est la moyenne des n remplissages du tableau, et u(δV_rep) = s(V₀)/√n vient des volumes des remplissages eux-mêmes, avec ν = n − 1 ; le tableau en demande au moins deux. Le certificat déclare s(V₀) et n, pour que celui qui fait une seule mesure prenne s(V₀) et non s(V₀)/√n. Un laboratoire qui a une répétabilité combinée de son historique peut la déclarer dans la méthode et l’utiliser à la place de s(V₀).",
  "governance.conformance.3.ref": "cg-19 (ménisque)",
  "governance.conformance.3.note":
    "L’ajustage du ménisque dépend de l’instrument : avec une échelle, la demi-étendue est la moitié de la résolution de l’échelle ; avec un trait, u = u_p·E, l’incertitude de positionnement du point le plus bas du ménisque multipliée par l’aire de la section où il se trouve, que l’on saisit comme demi-étendue rectangulaire √3·u. L’exemple du guide (fiole de 1000 mL) utilise 0,015 mL ; une pipette de 10 mL à tige de 3,5 mm avec u_p = 0,05 mm donne environ 0,0008 mL.",
  "governance.conformance.4.ref":
    "EA-4/02 et NIT-DICLA-021 (degrés de liberté de k)",
  "governance.conformance.4.note":
    "Règle déclarée pour les degrés de liberté du facteur d’élargissement : tronquée. Le k de la loi t est pris au nombre effectif de degrés de liberté tronqué à l’entier immédiatement inférieur, comme l’EA-4/02 et la NIT-DICLA-021 le prescrivent pour la lecture de leur tableau de facteurs d’élargissement et comme le GUM l’admet ; le certificat imprime cet entier. Avec trois remplissages, ν_eff est proche de 2 et k proche de 4,5.",
  "governance.conformance.5.ref":
    "EA-4/02 et EURAMET cg-18 (contribution dominante)",
  "governance.conformance.5.note":
    "Choix déclaré lorsqu’une contribution rectangulaire, triangulaire ou en U domine (les autres, ensemble, ne dépassent pas 0,3 fois celle-ci) : le facteur de cette loi. La sortie suit alors essentiellement la loi de cette contribution et la méthode des degrés de liberté effectifs ne s’applique pas. k est le facteur de la loi pour la probabilité déclarée (1,65 pour la loi rectangulaire à 95 %), et le certificat indique de quelle loi il provient. Le moteur identifie la contribution dominante, et l’écran de revue la montre. La méthode ne prend le facteur de la loi que lorsque l’intervalle qu’il donne couvre la probabilité déclarée à 0,5 point de pourcentage près (pour une contribution rectangulaire à 95,45 %, lorsque les autres, ensemble, ne dépassent pas 0,114 fois celle-ci) ; sinon elle garde le facteur de Student, et le certificat indique que l’intervalle couvre plus que la probabilité déclarée.",
  "governance.conformance.6.ref": "cg-19 (termes de l’équation 5)",
  "governance.conformance.6.note":
    "L’équation 5 de la cg-19 comporte des termes que le modèle inclut : δt_W, l’inhomogénéité de la température de l’eau, rectangulaire de demi-étendue (t_max − t_min)/2 ; δt_s, l’écart entre la température de l’eau et celle de l’instrument, rectangulaire de demi-étendue |t_A0 − t_W|/8 (l’approche prudente du guide) ; δρ_W,form, l’incertitude de la formule de Tanaka ; δρ_W, la pureté de l’eau, rectangulaire avec la limite en ppm que le laboratoire déclare ; ΔV_evap, l’évaporation. L’incertitude de la formule CIPM de la masse volumique de l’air est déjà comprise dans u(ρ_A), comme dans l’équation 12 du guide.",
  "governance.conformance.7.ref": "cg-19 (exemple 1)",
  "governance.conformance.7.note":
    "L’exemple de la fiole de 1000 mL est vérifié dans un test avec les données du guide, les moyennes du tableau 1 et le s(V₀) = 0,044 mL de n = 10 remplissages, déclaré comme répétabilité combinée (le guide n’imprime pas les remplissages) : u, ν_eff et U aux chiffres imprimés. Deux différences ont leur cause dans le guide lui-même : le volume donne 999,622 mL et non 999,628 mL, parce que la masse volumique de l’eau par la formule de Tanaka à 19,11 °C est 0,998386 g/mL et que le volume imprimé suppose 0,998381 g/mL ; et k donne 2,14, non 2,15, parce que le moteur prend k à ν = 19, l’entier immédiatement inférieur à ν_eff, tandis que le guide lit la ligne ν = 18 du tableau.",
  "governance.verificar.0.ref": "cg-19 (masse volumique de l’air)",
  "governance.verificar.0.item":
    "ρ_A et son incertitude viennent de la mesure de la température, de la pression et de l’humidité de l’air pendant l’étalonnage (formule CIPM, cg-19) ; saisissez les valeurs de votre propre mesure.",
  "governance.verificar.1.ref": "cg-19 (masse volumique des poids)",
  "governance.verificar.1.item":
    "ρ_B et son incertitude viennent du certificat du jeu de poids ou de la classe OIML R 111-1.",
  "governance.verificar.2.ref": "cg-19 (balance et thermomètre)",
  "governance.verificar.2.item":
    "u_balanca combine l’étalonnage et la résolution de la balance pour une pesée ; u_termometro, l’étalonnage et la résolution du thermomètre : ils viennent des certificats de vos équipements.",
  "governance.verificar.3.item":
    "L’identifiant du type d’équipement est 'pipeta' — il vaut aussi pour les fioles jaugées.",
  "governance.verificar.4.ref": "cg-19 (dilatation volumique)",
  "governance.verificar.4.item":
    "Coefficient de dilatation cubique = 3 × linéaire (cg-19, note) ; la demi-étendue est celle du fabricant ou, sans information, ±5 % de celui-ci.",
  "governance.verificar.5.ref": "cg-19 (corrélations)",
  "governance.verificar.5.item":
    "Aucune corrélation modélisée entre les grandeurs d’entrée (p. ex. masse volumique de l’eau/température, traitées par la fonction ρ_W(t_w) intégrée).",
  "governance.verificar.6.ref": "cg-19 (température, pureté et évaporation)",
  "governance.verificar.6.item":
    "Saisissez la température de l’air (pour l’écart entre l’eau et l’instrument), le plus grand écart de température mesuré dans l’eau, la limite de pureté de l’eau en ppm et l’incertitude-type de l’évaporation (zéro lorsque la pesée suit l’ajustage du ménisque ou que l’instrument est bouché).",
  "governance.omitted.0.appliesWhen":
    "instruments à piston ou variabilité de manipulation importante",
  "governance.omitted.0.ref": "cg-19 (manipulation)",
  "governance.omitted.0.component":
    "manipulation de l’instrument (pipettes à piston)",
  "governance.omitted.1.appliesWhen":
    "lorsque le laboratoire l’a estimée : déclarez-la comme corrélation entre I_L et I_E dans le modèle",
  "governance.omitted.1.ref": "cg-19 (corrélation entre les pesées)",
  "governance.omitted.1.component":
    "la corrélation r(I_L, I_E) entre les pesées du récipient plein et vide, que le guide dit faible et peut-être négligeable, sans lui donner de valeur",
  "governance.omitted.2.appliesWhen": "lorsque le laboratoire les identifie",
  "governance.omitted.2.ref": "cg-19 (masse)",
  "governance.omitted.2.component":
    "δm, les influences sur la masse que u(I_L) et u(I_E) ne couvrent pas, pour lesquelles le guide ne donne pas de valeur",
  "governance.omitted.3.appliesWhen":
    "instruments gradués : une méthode avec un tableau de remplissages par point",
  "governance.omitted.3.ref": "cg-19 (verrerie graduée)",
  "governance.omitted.3.component":
    "plusieurs points d’une burette ou d’une éprouvette graduée, chacun avec ses remplissages",
  "governance.workedExample.source":
    "Recalculé de façon indépendante : packages/method-templates/reference/independent-reference.py (fractions exactes et mpmath, sans code du produit) à partir des formules et des entrées de l’exemple ; le test vérifie chaque nombre déclaré par rapport à lui ; k tiré de la loi de Student à 95,45 % avec le ν_eff de Welch–Satterthwaite tronqué à l’entier immédiatement inférieur",
};
