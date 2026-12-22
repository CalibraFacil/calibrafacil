import type { TemplateTranslation } from "../../types";

export const frCA: TemplateTranslation = {
  name: "Étalonnage d’hygromètre (HR) par comparaison en enceinte climatique",
  description:
    "Étalonnage d’hygromètres et de thermo-hygromètres en humidité relative par comparaison en enceinte climatique, contre un thermomètre étalon et un hygromètre à point de rosée étalon, comme le guide DKD-R 5-8 (PTB/DKD, 2019) le décrit et le calcule dans l’exemple d’enceinte climatique de son annexe A. Quatre modèles liés : la température du gaz dans l’enceinte, le point de rosée dans l’enceinte, l’HR de référence calculée par l’équation de la pression de vapeur saturante sur l’eau sur l’échelle EIT-90 (Hardy, 1998) et l’erreur d’indication E = HR indiquée − HR de référence. Chacun compte le certificat, la résolution, l’interpolation et la dérive de son étalon, l’homogénéité et la stabilité de l’enceinte et, pour l’instrument, la résolution, l’hystérésis, la dissipation de chaleur et l’auto-échauffement. Facteur d’élargissement k par Welch–Satterthwaite et la loi de Student à 95,45 %. Brouillon en attente de revue métrologique.",
  "field.pontos_umidade.label": "Points d’étalonnage d’humidité",
  "field.pontos_umidade.column.ur_nominal.label": "Point d’humidité relative",
  "field.pontos_umidade.column.temperatura.label":
    "Température moyenne du thermomètre étalon",
  "field.pontos_umidade.column.s_temperatura.label":
    "Écart-type des lectures du thermomètre étalon",
  "field.pontos_umidade.column.n_temperatura.label":
    "Nombre de lectures du thermomètre étalon",
  "field.pontos_umidade.column.correcao_termometro.label":
    "Correction du certificat du thermomètre étalon",
  "field.pontos_umidade.column.incerteza_termometro.label":
    "Incertitude élargie du certificat du thermomètre étalon (U)",
  "field.pontos_umidade.column.k_termometro.label":
    "Facteur k du certificat du thermomètre étalon",
  "field.pontos_umidade.column.ponto_orvalho.label":
    "Point de rosée (ou de givre) moyen de l’hygromètre à point de rosée étalon",
  "field.pontos_umidade.column.s_orvalho.label":
    "Écart-type des lectures de l’hygromètre à point de rosée",
  "field.pontos_umidade.column.n_orvalho.label":
    "Nombre de lectures de l’hygromètre à point de rosée",
  "field.pontos_umidade.column.correcao_espelho.label":
    "Correction du certificat de l’hygromètre à point de rosée",
  "field.pontos_umidade.column.incerteza_espelho.label":
    "Incertitude élargie du certificat de l’hygromètre à point de rosée (U)",
  "field.pontos_umidade.column.k_espelho.label":
    "Facteur k du certificat de l’hygromètre à point de rosée",
  "field.pontos_umidade.column.inomogeneidade_t.label":
    "Inhomogénéité spatiale de la température dans l’enceinte (demi-étendue)",
  "field.pontos_umidade.column.instabilidade_t.label":
    "Instabilité temporelle de la température dans l’enceinte (demi-étendue)",
  "field.pontos_umidade.column.radiacao.label":
    "Influence du rayonnement sur la température (demi-étendue)",
  "field.pontos_umidade.column.inomogeneidade_td.label":
    "Inhomogénéité spatiale du point de rosée dans l’enceinte (demi-étendue)",
  "field.pontos_umidade.column.instabilidade_td.label":
    "Instabilité temporelle du point de rosée dans l’enceinte (demi-étendue)",
  "field.pontos_umidade.column.leitura_ur.label":
    "Humidité relative moyenne indiquée",
  "field.pontos_umidade.column.s_ur.label":
    "Écart-type des lectures de l’instrument",
  "field.pontos_umidade.column.n_ur.label":
    "Nombre de lectures de l’instrument",
  "field.pontos_umidade.column.histerese_ur.label":
    "Écart entre les indications descendante et montante (0 sans séquence d’hystérésis)",
  "field.resolucao_termometro.label": "Résolution du thermomètre étalon",
  "field.interpolacao_termometro.label":
    "Interpolation entre les points d’étalonnage du thermomètre étalon (demi-étendue)",
  "field.deriva_termometro.label":
    "Dérive du thermomètre étalon depuis son étalonnage (demi-étendue)",
  "field.conexao_termometro.label":
    "Technique de raccordement du thermomètre étalon (demi-étendue)",
  "field.termoeletrica_termometro.label":
    "Tensions thermoélectriques parasites du thermomètre étalon (demi-étendue)",
  "field.dissipacao_termometro.label":
    "Dissipation de chaleur du thermomètre étalon (demi-étendue)",
  "field.autoaquecimento_termometro.label":
    "Auto-échauffement du thermomètre étalon (demi-étendue)",
  "field.histerese_termometro.label":
    "Hystérésis du thermomètre étalon (demi-étendue)",
  "field.resolucao_espelho.label":
    "Résolution de l’hygromètre à point de rosée",
  "field.interpolacao_espelho.label":
    "Interpolation entre les points d’étalonnage de l’hygromètre à point de rosée (demi-étendue)",
  "field.deriva_espelho.label":
    "Dérive de l’hygromètre à point de rosée depuis son étalonnage (demi-étendue)",
  "field.repetibilidade_espelho.label":
    "Répétabilité de l’hygromètre à point de rosée (demi-étendue)",
  "field.coef_ambiente_espelho.label":
    "Dépendance du point de rosée mesuré à la température ambiante de la tête de mesure",
  "field.faixa_ambiente_espelho.label":
    "Plage de température ambiante couverte par l’étalonnage de la tête (demi-étendue)",
  "field.perda_pressao.label":
    "Perte de charge dans la ligne de prélèvement de l’hygromètre à point de rosée",
  "field.incerteza_perda_pressao.label":
    "Incertitude de la perte de charge (demi-étendue)",
  "field.sensibilidade_pressao.label":
    "Sensibilité du point de rosée à la pression au miroir",
  "field.resolucao_ur.label":
    "Résolution de l’indication d’humidité de l’instrument",
  "field.dissipacao_item.label":
    "Dissipation de chaleur du capteur de l’instrument (demi-étendue)",
  "field.autoaquecimento_item.label":
    "Auto-échauffement du capteur de l’instrument (demi-étendue)",
  "field.aproximacao_formula.label":
    "Erreur de l’équation de pression de vapeur et arrondi de l’HR calculée (demi-étendue)",
  "formula.ur_referencia.label": "HR de référence",
  "model.temperatura_gas.label": "Température du gaz dans l’enceinte (T_S)",
  "model.temperatura_gas.quantity.T_i.label":
    "Moyenne des lectures du thermomètre étalon",
  "model.temperatura_gas.quantity.dT_cal.label":
    "Étalonnage du thermomètre étalon",
  "model.temperatura_gas.quantity.dT_res.label":
    "Résolution du thermomètre étalon",
  "model.temperatura_gas.quantity.dT_int.label":
    "Interpolation entre les points d’étalonnage",
  "model.temperatura_gas.quantity.dT_dri.label": "Dérive du thermomètre étalon",
  "model.temperatura_gas.quantity.dT_con.label": "Technique de raccordement",
  "model.temperatura_gas.quantity.dT_thv.label":
    "Tensions thermoélectriques parasites",
  "model.temperatura_gas.quantity.dT_htd.label":
    "Dissipation de chaleur du thermomètre étalon",
  "model.temperatura_gas.quantity.dT_sht.label":
    "Auto-échauffement du thermomètre étalon",
  "model.temperatura_gas.quantity.dT_hys.label":
    "Hystérésis du thermomètre étalon",
  "model.temperatura_gas.quantity.dT_inho.label":
    "Inhomogénéité spatiale de la température dans l’enceinte",
  "model.temperatura_gas.quantity.dT_rad.label": "Influence du rayonnement",
  "model.temperatura_gas.quantity.dT_insta.label":
    "Instabilité temporelle de la température dans l’enceinte",
  "model.ponto_orvalho_camara.label": "Point de rosée dans l’enceinte (T_d,S)",
  "model.ponto_orvalho_camara.quantity.Td_i.label":
    "Moyenne des lectures de l’hygromètre à point de rosée",
  "model.ponto_orvalho_camara.quantity.dTd_cal.label":
    "Étalonnage de l’hygromètre à point de rosée",
  "model.ponto_orvalho_camara.quantity.dTd_res.label":
    "Résolution de l’hygromètre à point de rosée",
  "model.ponto_orvalho_camara.quantity.dTd_int.label":
    "Interpolation entre les points d’étalonnage",
  "model.ponto_orvalho_camara.quantity.dTd_dri.label":
    "Dérive de l’hygromètre à point de rosée",
  "model.ponto_orvalho_camara.quantity.dTd_rep.label":
    "Répétabilité de l’hygromètre à point de rosée",
  "model.ponto_orvalho_camara.quantity.c_amb.label":
    "Dépendance à la température ambiante de la tête de mesure",
  "model.ponto_orvalho_camara.quantity.dT_amb.label":
    "Température ambiante de la tête de mesure",
  "model.ponto_orvalho_camara.quantity.c_p.label":
    "Sensibilité du point de rosée à la pression",
  "model.ponto_orvalho_camara.quantity.dp_linha.label":
    "Perte de charge dans la ligne de prélèvement",
  "model.ponto_orvalho_camara.quantity.dTd_inho.label":
    "Inhomogénéité spatiale du point de rosée dans l’enceinte",
  "model.ponto_orvalho_camara.quantity.dTd_inst.label":
    "Instabilité temporelle du point de rosée dans l’enceinte",
  "model.ur_camara.label": "HR de référence dans l’enceinte (U_w,S)",
  "model.ur_camara.quantity.T_S.label": "Température du gaz dans l’enceinte",
  "model.ur_camara.quantity.Td_S.label": "Point de rosée dans l’enceinte",
  "model.ur_camara.quantity.dU_formula.label":
    "Équation de pression de vapeur et arrondi",
  "model.erro_ur.label": "Erreur d’indication d’HR (E)",
  "model.erro_ur.quantity.U_i.label": "Moyenne des indications de l’instrument",
  "model.erro_ur.quantity.dU_res.label":
    "Résolution de l’indication de l’instrument",
  "model.erro_ur.quantity.dU_hys.label": "Hystérésis de l’instrument",
  "model.erro_ur.quantity.dT_htd_x.label":
    "Dissipation de chaleur du capteur de l’instrument",
  "model.erro_ur.quantity.dT_sht_x.label":
    "Auto-échauffement du capteur de l’instrument",
  "model.erro_ur.quantity.T_S.label": "Température du gaz dans l’enceinte",
  "model.erro_ur.quantity.Td_S.label": "Point de rosée dans l’enceinte",
  "model.erro_ur.quantity.dU_formula.label":
    "Équation de pression de vapeur et arrondi",
  "certificate.section.0.title": "MÉTHODE",
  "certificate.section.0.paragraph.0":
    "L’instrument est étalonné par comparaison en enceinte climatique, avec un thermomètre étalon et un hygromètre à point de rosée étalon, selon le guide DKD-R 5-8. L’HR de référence est calculée à partir de la température du gaz et du point de rosée dans l’enceinte, corrigés par les certificats des étalons et, pour le point de rosée, par la perte de charge dans la ligne de prélèvement, avec l’équation de la pression de vapeur saturante sur l’eau sur l’échelle EIT-90 (Hardy, 1998) : HR = 100 · e_w(T_d) / e_w(T). L’erreur d’indication est E = HR indiquée − HR de référence. Sous un point de rosée de 0 °C, le miroir peut porter de la rosée ou du givre; l’opérateur indique lequel, et la pression de vapeur du numérateur est celle de Hardy sur l’eau ou sur la glace, e_i(T_f), selon cette couche (DKD-R 5-8, 5.3.3); l’humidité relative se rapporte à la saturation sur l’eau.",
  "certificate.section.1.title": "CONVENTIONS",
  "certificate.section.1.item.0.term": "e_w",
  "certificate.section.1.item.0.definition":
    "Pression de vapeur saturante sur l’eau (Hardy, 1998, échelle EIT-90).",
  "certificate.section.1.item.1.term": "T",
  "certificate.section.1.item.1.definition":
    "Température du gaz dans l’enceinte.",
  "certificate.section.1.item.2.term": "T_d",
  "certificate.section.1.item.2.definition": "Point de rosée dans l’enceinte.",
  "certificate.section.1.item.3.term": "E",
  "certificate.section.1.item.3.definition":
    "Erreur d’indication d’HR (indiquée − référence).",
  "certificate.section.1.item.4.term": "U",
  "certificate.section.1.item.4.definition":
    "Incertitude élargie (U = k·u_c), le k étant indiqué avec le résultat.",
  "certificate.section.2.title": "INCERTITUDE DE MESURE",
  "certificate.section.2.paragraph.0":
    "L’incertitude-type composée a été déterminée selon le guide DKD-R 5-8 et l’EA-4/02, en propageant par l’équation de l’HR les incertitudes de la température du gaz et du point de rosée dans l’enceinte (moyenne des lectures des étalons, certificats, résolution, interpolation, dérive et autres influences des étalons, homogénéité spatiale et stabilité temporelle de l’enceinte, rayonnement, dépendance ambiante et perte de charge de l’hygromètre à point de rosée) et en ajoutant l’incertitude de l’équation de pression de vapeur et les contributions de l’instrument (moyenne des lectures, résolution, hystérésis, dissipation de chaleur et auto-échauffement).",
  "certificate.section.2.paragraph.1":
    "L’incertitude élargie est U = k·u_c, le facteur d’élargissement k étant déterminé à partir du nombre effectif de degrés de liberté (Welch–Satterthwaite) et de la loi de Student pour une probabilité d’élargissement d’environ 95,45 % (EA-4/02 annexe E). Avec beaucoup de lectures k vaut 2,00, le facteur qu’utilise le DKD-R 5-8 ; avec peu de lectures k augmente, comme le guide le demande pour dix lectures ou moins.",
  "certificate.section.2.paragraph.2":
    "L’hystérésis de l’instrument n’entre que lorsque la séquence d’étalonnage l’examine (points montants et descendants) ; la séquence utilisée est celle indiquée sur le certificat.",
  "certificate.section.3.item.0":
    "Les résultats se rapportent exclusivement à l’instrument étalonné, au moment de l’étalonnage.",
  "certificate.section.3.item.1":
    "Ce certificat n’a aucune valeur aux fins de la métrologie légale.",
  "scenario.camara_80ur_dkd_r_5_8.label":
    "DKD-R 5-8, annexe A, enceinte climatique : 80 %rh à 20 °C, 60 lectures de chaque instrument",
  "scenario.camara_80ur_tres_leituras.label":
    "Le même point avec trois lectures de l’instrument et un écart-type de 1,2 %rh : k vient de la loi de Student",
  "governance.summary":
    "Étalonnage d’hygromètre en humidité relative par comparaison en enceinte climatique contre un thermomètre étalon et un hygromètre à point de rosée étalon, comme le guide DKD-R 5-8 le décrit ; le bilan reproduit l’exemple d’enceinte climatique de son annexe A. L’orientation de la Cgcre pour la température et l’humidité (DOQ-CGCRE-009) demande une enceinte climatique ou un générateur d’humidité et ne donne pas d’exemple d’humidité. BROUILLON en attente de revue métrologique.",
  "governance.measurand":
    "E = HR indiquée − HR de référence ; HR de référence = 100·e_w(T_d,S)/e_w(T_S), avec T_S et T_d,S la température du gaz et le point de rosée dans l’enceinte (DKD-R 5-8)",
  "governance.source.0.section":
    "annexe A, étalonnage en enceinte climatique (tableaux 4 à 7) ; dispositif d’étalonnage ; instruments électroniques ; séquences d’étalonnage",
  "governance.source.0.title": "DKD-R 5-8",
  "governance.source.0.edition":
    "10/2019, révision 0 (PTB, DOI 10.7795/550.20190214EN)",
  "governance.source.1.section":
    "hygromètres étalonnés en enceinte climatique ou en générateur d’humidité ; hygromètre à condensation comme référence ; évaluation de la distribution et de la stabilité de l’enceinte",
  "governance.source.1.title": "DOQ-CGCRE-009",
  "governance.source.1.edition": "révision 07 (avr. 2020)",
  "governance.source.2.section":
    "pression de vapeur saturante sur l’eau, coefficients EIT-90 g0 à g7",
  "governance.source.2.title":
    "Hardy, ITS-90 formulations for vapor pressure, frostpoint temperature, dewpoint temperature, and enhancement factors in the range −100 to +100 °C",
  "governance.source.2.edition":
    "Third International Symposium on Humidity & Moisture, 1998",
  "governance.source.3.section": "annexe E (éq. E.1 + tableau E.1)",
  "governance.source.3.title": "EA-4/02",
  "governance.source.3.edition": "M:2022",
  "governance.conformance.0.ref": "DKD-R 5-8, annexe A (modèle)",
  "governance.conformance.0.note":
    "Le guide calcule en quatre étapes, chacune avec son bilan : la température du gaz dans l’enceinte (tableau 4), le point de rosée dans l’enceinte (tableau 5), l’HR de référence calculée à partir des deux (tableau 6) et l’erreur d’indication de l’instrument (tableau 7). La méthode a un modèle de mesure par étape, et les deux derniers lisent les précédents : le moteur les évalue ensemble, avec les covariances, de sorte que l’incertitude de l’erreur est la propagation de toutes les contributions de base.",
  "governance.conformance.1.ref": "DKD-R 5-8 (enceinte climatique)",
  "governance.conformance.1.note":
    "L’homogénéité spatiale et la stabilité temporelle de l’enceinte entrent séparément pour la température et pour le point de rosée, chacune rectangulaire avec le plus grand écart au point de référence dans le volume d’étalonnage et la plus grande variation sur 30 min après le régime établi ; le rayonnement entre par l’écart entre des thermomètres d’émissivités différentes. Ce sont des valeurs de la caractérisation de l’enceinte, par point.",
  "governance.conformance.2.ref": "DKD-R 5-8 (étalons)",
  "governance.conformance.2.note":
    "Thermomètre étalon : moyenne des lectures (type A), certificat (correction et U/k), résolution, interpolation entre les points d’étalonnage, dérive, technique de raccordement, tensions thermoélectriques, dissipation de chaleur, auto-échauffement et hystérésis. Hygromètre à point de rosée : moyenne, certificat, résolution, interpolation, dérive, répétabilité, dépendance à la température ambiante de la tête de mesure et perte de charge dans la ligne de prélèvement, corrigée et avec son incertitude.",
  "governance.conformance.3.ref":
    "DKD-R 5-8 et Hardy (1998) (équation de l’HR)",
  "governance.conformance.3.note":
    "L’HR de référence est 100·e_w(T_d)/e_w(T), avec l’équation de Wexler pour la pression de vapeur saturante sur l’eau et les coefficients EIT-90 de Hardy (1998). Avec elle l’exemple du guide donne 79,28 %rh, comme l’imprime le tableau 6 ; la formule de Magnus qu’utilisait la méthode donnait 79,31 %rh. Le facteur d’augmentation s’annule dans le rapport lorsque la pression est la même (le guide le néglige pour la même raison). L’incertitude de l’équation et l’arrondi de l’HR calculée entrent comme un terme rectangulaire, 0,1 %rh dans l’exemple du guide. Les sensibilités sont les dérivées de l’équation au point : 4,91 et 5,06 %rh/K à 19,94 °C, là où le guide imprime 4,92 %rh/K pour la température, prise à 20 °C ; les contributions (0,66 et 0,42 %rh) sont celles du guide.",
  "governance.conformance.4.ref": "DKD-R 5-8 (températures corrélées)",
  "governance.conformance.4.note":
    "Dans la méthode, la température du gaz et le point de rosée proviennent de deux instruments indépendants, comme dans le guide. Lorsqu’un même thermomètre, ou un même étalonnage, entre dans les deux mesures, le terme commun est une grandeur que les deux modèles partagent (l’éditeur de modèles permet de la déclarer partagée), et la covariance des deux températures entre dans l’HR de référence.",
  "governance.conformance.5.ref": "DKD-R 5-8 (instrument)",
  "governance.conformance.5.note":
    "De l’instrument entrent la moyenne des lectures (type A, avec le nombre de lectures), la résolution, l’hystérésis (demi-étendue égale à la moitié de l’écart entre les indications descendante et montante, lorsque la séquence l’examine ; nulle pour les séquences qui ne l’examinent pas), la dissipation de chaleur et l’auto-échauffement du capteur, ces deux derniers propagés par la sensibilité de l’HR à la température.",
  "governance.conformance.6.ref":
    "DKD-R 5-8 et EA-4/02 (facteur d’élargissement)",
  "governance.conformance.6.note":
    "Le guide prend k = 2 avec 60 lectures de chaque instrument et dit qu’avec dix lectures ou moins un facteur de la loi de Student peut être nécessaire. Avec les lectures comme données, un k = 2 fixe ne vaut plus pour peu de lectures (EA-4/02) ; la méthode déclare la probabilité de 95,45 % et la règle tronquée, et k vient de la loi de Student au nombre effectif de degrés de liberté : 2,00 dans l’exemple du guide, plus grand avec trois lectures.",
  "governance.conformance.7.ref":
    "EA-4/02 et NIT-DICLA-021 (degrés de liberté de k)",
  "governance.conformance.7.note":
    "Règle déclarée pour les degrés de liberté du facteur d’élargissement : tronquée. Le facteur k de la loi de Student est pris aux degrés de liberté effectifs tronqués à l’entier immédiatement inférieur, comme le prescrivent l’EA-4/02 et la NIT-DICLA-021 pour la lecture de leur tableau des facteurs d’élargissement et comme l’admet le GUM. Le certificat imprime cet entier. Cette méthode est écrite pour des laboratoires accrédités selon les règles de l’EA ou de la Cgcre. En dehors d’elles, le GUM admet aussi la règle fractionnaire, que le laboratoire peut déclarer dans la méthode.",
  "governance.verificar.0.ref": "DKD-R 5-8 (enceinte climatique)",
  "governance.verificar.0.item":
    "VALEURS à saisir par point : l’inhomogénéité spatiale et l’instabilité temporelle de la température et du point de rosée et l’influence du rayonnement, d’après la caractérisation de l’enceinte dans le volume d’étalonnage. N’utilisez pas les valeurs de l’exemple.",
  "governance.verificar.1.ref": "DKD-R 5-8 (étalons)",
  "governance.verificar.1.item":
    "Les corrections et les incertitudes élargies des étalons proviennent de leurs certificats au point ; les termes de résolution, d’interpolation, de dérive et les autres influences des étalons proviennent de l’historique et des investigations du laboratoire.",
  "governance.verificar.2.ref": "DKD-R 5-8 (instrument)",
  "governance.verificar.2.item":
    "Auto-échauffement et dissipation de chaleur du capteur : déterminez-les comme le guide le décrit (lectures juste après la mise sous tension et après 30 min, ou à des débits différents ; retrait progressif du capteur). Avec le capteur et 1 m de câble dans l’enceinte, la dissipation peut être nulle.",
  "governance.verificar.3.ref": "DKD-R 5-8 (séquences)",
  "governance.verificar.3.item":
    "Hystérésis : saisissez l’écart entre les indications descendante et montante lorsque la séquence l’examine ; avec la moyenne des deux sens comme indication, la moitié de cet écart entre comme demi-étendue rectangulaire. Pour les séquences sans retour, saisissez 0 et déclarez la séquence sur le certificat.",
  "governance.verificar.4.ref": "Hardy (1998)",
  "governance.verificar.4.item":
    "Avec le miroir entre −36 °C et 0 °C, il peut porter de la rosée (eau surfondue) ou du givre (glace) : indiquez la couche (1 ou 2), et l’humidité relative de référence utilise l’équation de Hardy sur l’eau ou sur la glace selon celle-ci, toujours rapportée à la saturation sur l’eau. Assurez la phase sur le miroir (par exemple en le refroidissant sous −36 °C sans le laisser dépasser 0 °C ensuite) ou ajoutez au bilan l’erreur possible.",
  "governance.verificar.5.item":
    "Le champ procedureCode utilise un tiret (—) comme espace réservé; définissez le code de procédure du laboratoire dans le contenu du certificat.",
  "governance.omitted.0.appliesWhen":
    "point de rosée entre −36 °C et 0 °C sans procédure qui assure la phase",
  "governance.omitted.0.ref": "DKD-R 5-8 (rosée ou givre)",
  "governance.omitted.0.component":
    "Erreur possible de l’équation lorsque la phase sur le miroir ne peut pas être assurée",
  "governance.omitted.1.appliesWhen":
    "étalonnage hors enceinte climatique avec thermomètre et hygromètre à point de rosée",
  "governance.omitted.1.ref": "DKD-R 5-8 (générateur d’humidité)",
  "governance.omitted.1.component":
    "Référence par un générateur à deux pressions ou à flux mélangés, ou par des étalons de travail d’HR, avec les termes propres à chacun (annexe A, deuxième et troisième exemples)",
  "governance.omitted.2.appliesWhen":
    "pressions différentes au miroir et dans l’enceinte au-delà de la perte de charge corrigée",
  "governance.omitted.2.ref": "DKD-R 5-8 (pression absolue)",
  "governance.omitted.2.component":
    "Pression absolue dans les facteurs d’augmentation, que le guide néglige en raison de leurs très faibles sensibilités",
  "governance.omitted.3.appliesWhen": "instrument lu par sa sortie analogique",
  "governance.omitted.3.ref": "DKD-R 5-8 (signaux analogiques)",
  "governance.omitted.3.component":
    "Multimètre et mise à l’échelle d’un instrument à sortie analogique (4 mA à 20 mA, 0 V à 10 V)",
  "governance.workedExample.source":
    "DKD-R 5-8 (10/2019), annexe A, étalonnage en enceinte climatique à 80 %rh et 20 °C, tableaux 4 à 7 ; les chiffres que le guide imprime (température, point de rosée, HR de référence, leurs incertitudes, l’erreur, u et U) sont vérifiés avec la référence indépendante packages/method-templates/reference/independent-reference.py",
  "field.camada_espelho.label":
    "Couche sur le miroir aux points sous 0 °C (0 = non indiquée; 1 = rosée, eau; 2 = givre, glace)",
  "formula.geada_ponto.label":
    "Givre sur le miroir à ce point (1 = givre, 0 = rosée)",
  "formula.orvalho_corrigido.label":
    "Point de rosée corrigé du miroir et de la perte de charge",
  "formula.temperatura_corrigida.label":
    "Température du gaz corrigée du certificat",
  "model.ur_camara.quantity.G.label": "Givre sur le miroir (1) ou rosée (0)",
  "model.erro_ur.quantity.G.label": "Givre sur le miroir (1) ou rosée (0)",
  "validation.camada_informada.message":
    "Il y a un point de rosée sous 0 °C : indiquez si le miroir portait de la rosée, de l’eau (1), ou du givre, de la glace (2). La pression de vapeur de chaque phase a son équation, et la mauvaise déplace l’humidité relative de référence de quelques pour cent.",
  "validation.camada_valida.message":
    "La couche sur le miroir est 1 (rosée, eau) ou 2 (givre, glace).",
};
