import type { TemplateTranslation } from "../../types";

export const frFR: TemplateTranslation = {
  name: "Étalonnage de thermohygromètre (HR) par erreur d’indication",
  description:
    "Étalonnage de thermohygromètres en humidité relative par comparaison avec une référence de point de rosée. L’HR de référence est calculée par HR = 100·e_w(t_d)/e_w(t) avec la formule de Magnus (WMO CIMO annexe 4.B, par rapport à l’eau, valable de −45 à 60 °C) ; l’erreur d’indication est E = HR indiquée − HR de référence. L’incertitude-type composée est propagée par le moteur GUM à travers les termes exp() (EA-4/02) et inclut un terme d’approximation de la formule de Magnus elle-même (limite d’écart rectangulaire). Le facteur d’élargissement est k = 2 : toutes les grandeurs d’entrée étant de type B, ν_eff = ∞ (EA-4/02 annexe E) et le tableau E.1 donne k = 2,00. Brouillon en attente de revue métrologique.",
  "field.pontos_umidade.label": "Points d’étalonnage en humidité",
  "field.pontos_umidade.column.temperatura.label": "Température de l’air (t)",
  "field.pontos_umidade.column.ponto_orvalho.label":
    "Point de rosée de référence (t_d)",
  "field.pontos_umidade.column.leitura_ur.label": "Humidité relative indiquée",
  "formula.es_t.label":
    "Pression de vapeur saturante à la température de l’air (e_w(t))",
  "formula.es_td.label": "Pression de vapeur au point de rosée (e_w(t_d))",
  "formula.ur_referencia.label": "HR de référence",
  "model.erro_ur.label": "Erreur d’indication en HR (E)",
  "certificate.section.0.title": "MÉTHODE",
  "certificate.section.0.paragraph.0":
    "L’HR de référence est calculée à partir du point de rosée et de la température de l’air par la formule de Magnus (WMO CIMO annexe 4.B) : HR = 100·e_w(t_d)/e_w(t), avec e_w(T) = 6,112·exp(17,62·T/(243,12+T)) hPa. L’erreur d’indication est E = HR indiquée − HR de référence. La formule par rapport à l’eau est valable de −45 à 60 °C (WMO annexe 4.B) ; en dessous de 0 °C s’applique le jeu de coefficients par rapport à la glace, hors du domaine de cette méthode.",
  "certificate.section.1.title": "NOTATIONS",
  "certificate.section.1.item.0.term": "e_w",
  "certificate.section.1.item.0.definition":
    "Pression de vapeur saturante par rapport à l’eau (Magnus, WMO annexe 4.B, valable de −45 à 60 °C).",
  "certificate.section.1.item.1.term": "t_d",
  "certificate.section.1.item.1.definition": "Point de rosée de référence.",
  "certificate.section.1.item.2.term": "E",
  "certificate.section.1.item.2.definition":
    "Erreur d’indication en HR (indiquée − référence).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Incertitude élargie (U = k·u_c, k = 2).",
  "certificate.section.1.item.4.term": "k",
  "certificate.section.1.item.4.definition":
    "Facteur d’élargissement égal à 2 (toutes les grandeurs d’entrée sont de type B, ν_eff = ∞ ; EA-4/02 §5.1, annexe E, tableau E.1).",
  "certificate.section.2.title": "INCERTITUDE DE MESURE",
  "certificate.section.2.paragraph.0":
    "L’incertitude-type composée est propagée selon l’EA-4/02 à partir des incertitudes des grandeurs d’entrée (HR indiquée, température, point de rosée) à travers les termes exp() de la formule de Magnus, augmentée de l’incertitude d’approximation de la formule elle-même (limite d’écart modélisée par une loi rectangulaire).",
  "certificate.section.2.paragraph.1":
    "L’incertitude élargie est U = k·u_c avec k = 2. Toutes les grandeurs d’entrée étant de type B, le nombre effectif de degrés de liberté est infini (EA-4/02 annexe E) et le tableau E.1 donne k = 2,00, condition compatible avec le §5.1 (loi normale et incertitude fiable).",
  "certificate.section.3.item.0":
    "Les résultats se rapportent exclusivement à l’instrument étalonné, au moment de l’étalonnage.",
  "certificate.section.3.item.1":
    "Ce certificat n’a pas de valeur en métrologie légale.",
  "scenario.ponto_23C_orvalho12C.label":
    "Point : air 23 °C, rosée 12 °C, indication 50,5 %RH (dans le domaine, −45…60 °C)",
  "scenario.envelope_90C.label":
    "Cas limite (HORS DU DOMAINE −45…60 °C) : air 90 °C, rosée 85 °C — test numérique du moteur uniquement",
  "governance.summary":
    "Étalonnage de thermohygromètre (humidité relative) par erreur d’indication par rapport à une référence de point de rosée, avec la formule de Magnus de la pression de vapeur saturante (valable de −45 à 60 °C par rapport à l’eau). L’incertitude-type est propagée à travers les termes exp() du moteur GUM (sans coefficients de sensibilité dérivés à la main) et inclut un terme d’approximation de la formule elle-même. Le facteur k = 2 est DÉCIDÉ : toutes les grandeurs d’entrée sont de type B, donc ν_eff = ∞ et le tableau E.1 de l’EA-4/02 donne k = 2,00. BROUILLON en attente de revue métrologique.",
  "governance.measurand":
    "E = HR indiquée − HR de référence ; UR_ref = 100·e_w(t_d)/e_w(t) selon Magnus (WMO CIMO annexe 4.B, par rapport à l’eau, −45 à 60 °C)",
  "governance.source.0.section":
    "Annexe 4.B — pression de vapeur saturante par rapport à l’eau e_w(t) = 6,112·exp(17,62·t/(243,12 + t)) hPa, valable de −45 à 60 °C ; RH = 100·e'_w(p,t_d)/e'_w(p,t)",
  "governance.source.0.title": "WMO No. 8 (Guide de la CIMO)",
  "governance.source.0.edition": "éd. 2018 (vol. I)",
  "governance.source.1.section":
    "page officielle du guide (accès aux volumes/chapitres)",
  "governance.source.1.title":
    "WMO No. 8 (Guide de la CIMO) — page du programme",
  "governance.source.1.edition": "OMM/CIMO",
  "governance.source.2.section":
    "erreur relative maximale de 0,597 % du jeu 6,112/17,62/243,12 par rapport à l’eau (−40 à 50 °C) — source du terme d’approximation, NON de l’OMM",
  "governance.source.2.title":
    "Alduchov & Eskridge (1996), J. Appl. Meteor. 35:601",
  "governance.source.2.edition": "Tableau III (jeu SA90)",
  "governance.source.3.section":
    "k=2 pour une loi normale et fiable + annexe E (type B ⇒ ν=∞) + tableau E.1 (ν=∞ ⇒ k=2,00)",
  "governance.source.3.title": "EA-4/02",
  "governance.source.3.edition": "M:2022",
  "governance.conformance.0.ref": "WMO No. 8 annexe 4.B",
  "governance.conformance.0.note":
    "Modèle : UR_ref = 100·e_w(t_d)/e_w(t) (pression de vapeur réelle au point de rosée de référence t_d rapportée à la pression saturante à la température de l’air t) ; E = UR_ind − UR_ref. Le multiplicateur 6,112 hPa et le facteur d’augmentation f(p) s’annulent dans le rapport.",
  "governance.conformance.1.ref": "WMO No. 8 annexe 4.B",
  "governance.conformance.1.note":
    "Domaine de validité : la formule par rapport à l’eau vaut de −45 à 60 °C (phase pure). En dessous de 0 °C, il existe un jeu distinct par rapport à la glace (6,112·exp(22,46·t/(272,62 + t)), de −65 à 0 °C), non modélisé ici.",
  "governance.conformance.2.ref": "Alduchov & Eskridge (1996) tableau III",
  "governance.conformance.2.note":
    "Le jeu 6,112/17,62/243,12 est celui de Sonntag-1990 (SA90) ; son erreur relative maximale est de 0,597 % sur −40 à 50 °C (cas le plus défavorable vers −35 °C). C’est une LIMITE d’écart, modélisée comme une demi-largeur rectangulaire a = 0,597 % ⇒ u = a/√3 (ν = ∞) sur l’HR de référence. Ce chiffre NE figure PAS dans l’annexe de l’OMM.",
  "governance.conformance.3.ref": "EA-4/02 M:2022 annexe E + tableau E.1",
  "governance.conformance.3.note":
    "Facteur d’élargissement DÉCIDÉ : aucune grandeur d’entrée n’étant de type A avec peu d’observations, l’EA-4/02 considère l’estimation comme suffisamment fiable ; toutes étant de type B, ν_eff = ∞ (annexe E) et le tableau E.1 donne k = 2,00, ce qui est compatible avec le k = 2 que l’EA-4/02 admet pour une loi normale et fiable. C’est pourquoi k est fixé à 2 dans le modèle.",
  "governance.conformance.4.ref": "EA-4/02 M:2022",
  "governance.conformance.4.note":
    "L’incertitude-type est propagée à partir des grandeurs d’entrée (HR indiquée, température, point de rosée) à travers les termes exp() de la formule de Magnus, augmentée du terme d’approximation ; l’incertitude élargie est U = k·u_c (sensibilités symboliques, sans coefficients dérivés à la main).",
  "governance.verificar.0.ref": "Alduchov & Eskridge (1996) tableau III",
  "governance.verificar.0.item":
    "VALEUR à confirmer : la demi-largeur du terme d’approximation de Magnus (c_aprox). Par défaut 0,597 % (limite maximale de −40 à 50 °C, jeu SA90), rectangulaire ⇒ u = a/√3, ν = ∞. Aux points d’utilisation courants, l’écart est inférieur à ce cas le plus défavorable — le métrologue peut justifier une valeur plus faible. Attribué à Alduchov & Eskridge, NON à l’OMM.",
  "governance.verificar.1.ref": "WMO No. 8 annexe 4.B",
  "governance.verificar.1.item":
    "Les coefficients de Magnus (6,112 hPa, 17,62, 243,12 °C) correspondent EXACTEMENT au jeu par rapport à l’eau de l’annexe 4.B — ils ne doivent pas être modifiés.",
  "governance.verificar.2.ref": "WMO No. 8 annexe 4.B",
  "governance.verificar.2.item":
    "Domaine de validité : cette méthode ne couvre que la phase par rapport à l’eau, de −45 à 60 °C. En dessous de 0 °C, on utilise le jeu par rapport à la glace (hors domaine). Maintenez les points d’étalonnage entre −45 et 60 °C.",
  "governance.verificar.3.item":
    "Les incertitudes-types des grandeurs d’entrée sont des valeurs représentatives provisoires (définissez-les à partir des certificats de l’hygromètre à condensation / du thermomètre / de la résolution de l’équipement).",
  "governance.verificar.4.ref": "EA-4/02 M:2022 annexe E",
  "governance.verificar.4.item":
    "k = 2 est décidé (toutes les grandeurs d’entrée de type B ⇒ ν_eff = ∞ ⇒ le tableau E.1 donne 2,00), et non supposé. Si un terme de type A avec peu d’observations est ajouté un jour (p. ex. une colonne de lectures répétées), supprimez le coverageFactor fixe pour que le moteur détermine k par la loi de Student (ν_eff).",
  "governance.verificar.5.item":
    "Hypothèse t_d ≈ t_água ; pas de terme de gradient de température entre le capteur et la référence.",
  "governance.verificar.6.item":
    "Résolution et instabilité à court terme de la lecture de l’équipement.",
  "governance.verificar.7.item":
    "Incertitude-type du thermomètre de référence.",
  "governance.verificar.8.item":
    "Incertitude-type de l’hygromètre à condensation de référence.",
  "governance.verificar.9.item":
    "Le champ procedureCode utilise un tiret (—) comme valeur provisoire ; définissez le code de la procédure du laboratoire dans le contenu du certificat.",
  "governance.omitted.0.appliesWhen": "température inférieure à 0 °C",
  "governance.omitted.0.ref": "WMO No. 8 annexe 4.B",
  "governance.omitted.0.component":
    "Coefficients de Magnus par rapport à la glace (jeu de coefficients différent)",
  "governance.omitted.1.appliesWhen":
    "gradient thermique important entre le capteur et la référence",
  "governance.omitted.1.ref": "WMO No. 8 annexe 4.B",
  "governance.omitted.1.component":
    "Terme de gradient de température (hypothèse t_d ≈ t_água)",
  "governance.workedExample.source":
    "Recalculé de façon indépendante : packages/method-templates/reference/independent-reference.py (fractions exactes et mpmath, sans code du produit) à partir des formules et des entrées de l’exemple ; le test vérifie chaque nombre déclaré par rapport à lui",
};
