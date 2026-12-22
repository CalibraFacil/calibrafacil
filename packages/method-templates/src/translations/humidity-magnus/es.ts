import type { TemplateTranslation } from "../../types";

export const es: TemplateTranslation = {
  name: "Calibración de higrómetro (HR) por comparación en cámara climática",
  description:
    "Calibración de higrómetros y termohigrómetros en humedad relativa por comparación en cámara climática, frente a un termómetro patrón y un higrómetro de punto de rocío patrón, como la guía DKD-R 5-8 (PTB/DKD, 2019) la describe y la calcula en el ejemplo de cámara climática de su Apéndice A. Cuatro modelos enlazados: la temperatura del gas en la cámara, el punto de rocío en la cámara, la HR de referencia calculada por la ecuación de la presión de vapor de saturación sobre agua en la escala ITS-90 (Hardy, 1998) y el error de indicación E = HR indicada − HR de referencia. Cada uno cuenta el certificado, la resolución, la interpolación y la deriva de su patrón, la homogeneidad y la estabilidad de la cámara y, en el ítem, la resolución, la histéresis, la disipación de calor y el autocalentamiento. Factor de cobertura k por Welch–Satterthwaite y t de Student al 95,45 %. Borrador pendiente de revisión metrológica.",
  "field.pontos_umidade.label": "Puntos de calibración de humedad",
  "field.pontos_umidade.column.ur_nominal.label": "Punto de humedad relativa",
  "field.pontos_umidade.column.temperatura.label":
    "Temperatura media de el termómetro patrón",
  "field.pontos_umidade.column.s_temperatura.label":
    "Desviación típica de las lecturas de el termómetro patrón",
  "field.pontos_umidade.column.n_temperatura.label":
    "Número de lecturas de el termómetro patrón",
  "field.pontos_umidade.column.correcao_termometro.label":
    "Corrección del certificado de el termómetro patrón",
  "field.pontos_umidade.column.incerteza_termometro.label":
    "Incertidumbre expandida del certificado de el termómetro patrón (U)",
  "field.pontos_umidade.column.k_termometro.label":
    "Factor k del certificado de el termómetro patrón",
  "field.pontos_umidade.column.ponto_orvalho.label":
    "Punto de rocío (o de escarcha) medio del higrómetro de punto de rocío patrón",
  "field.pontos_umidade.column.s_orvalho.label":
    "Desviación típica de las lecturas de el higrómetro de punto de rocío",
  "field.pontos_umidade.column.n_orvalho.label":
    "Número de lecturas de el higrómetro de punto de rocío",
  "field.pontos_umidade.column.correcao_espelho.label":
    "Corrección del certificado de el higrómetro de punto de rocío",
  "field.pontos_umidade.column.incerteza_espelho.label":
    "Incertidumbre expandida del certificado de el higrómetro de punto de rocío (U)",
  "field.pontos_umidade.column.k_espelho.label":
    "Factor k del certificado de el higrómetro de punto de rocío",
  "field.pontos_umidade.column.inomogeneidade_t.label":
    "Inhomogeneidad espacial de la temperatura en la cámara (semiamplitud)",
  "field.pontos_umidade.column.instabilidade_t.label":
    "Inestabilidad temporal de la temperatura en la cámara (semiamplitud)",
  "field.pontos_umidade.column.radiacao.label":
    "Influencia de la radiación en la temperatura (semiamplitud)",
  "field.pontos_umidade.column.inomogeneidade_td.label":
    "Inhomogeneidad espacial del punto de rocío en la cámara (semiamplitud)",
  "field.pontos_umidade.column.instabilidade_td.label":
    "Inestabilidad temporal del punto de rocío en la cámara (semiamplitud)",
  "field.pontos_umidade.column.leitura_ur.label":
    "Humedad relativa media indicada",
  "field.pontos_umidade.column.s_ur.label":
    "Desviación típica de las lecturas de el instrumento",
  "field.pontos_umidade.column.n_ur.label":
    "Número de lecturas de el instrumento",
  "field.pontos_umidade.column.histerese_ur.label":
    "Diferencia entre las indicaciones descendente y ascendente (0 sin secuencia de histéresis)",
  "field.resolucao_termometro.label": "Resolución de el termómetro patrón",
  "field.interpolacao_termometro.label":
    "Interpolación entre los puntos de calibración de el termómetro patrón (semiamplitud)",
  "field.deriva_termometro.label":
    "Deriva de el termómetro patrón desde su calibración (semiamplitud)",
  "field.conexao_termometro.label":
    "Técnica de conexión de el termómetro patrón (semiamplitud)",
  "field.termoeletrica_termometro.label":
    "Tensiones termoeléctricas parásitas de el termómetro patrón (semiamplitud)",
  "field.dissipacao_termometro.label":
    "Disipación de calor de el termómetro patrón (semiamplitud)",
  "field.autoaquecimento_termometro.label":
    "Autocalentamiento de el termómetro patrón (semiamplitud)",
  "field.histerese_termometro.label":
    "Histéresis de el termómetro patrón (semiamplitud)",
  "field.resolucao_espelho.label":
    "Resolución de el higrómetro de punto de rocío",
  "field.interpolacao_espelho.label":
    "Interpolación entre los puntos de calibración de el higrómetro de punto de rocío (semiamplitud)",
  "field.deriva_espelho.label":
    "Deriva de el higrómetro de punto de rocío desde su calibración (semiamplitud)",
  "field.repetibilidade_espelho.label":
    "Repetibilidad de el higrómetro de punto de rocío (semiamplitud)",
  "field.coef_ambiente_espelho.label":
    "Dependencia del punto de rocío medido de la temperatura ambiente del cabezal de medida",
  "field.faixa_ambiente_espelho.label":
    "Intervalo de temperatura ambiente cubierto por la calibración del cabezal (semiamplitud)",
  "field.perda_pressao.label":
    "Pérdida de presión en la línea de muestreo del higrómetro de punto de rocío",
  "field.incerteza_perda_pressao.label":
    "Incertidumbre de la pérdida de presión (semiamplitud)",
  "field.sensibilidade_pressao.label":
    "Sensibilidad del punto de rocío a la presión en el espejo",
  "field.resolucao_ur.label":
    "Resolución de la indicación de humedad del instrumento",
  "field.dissipacao_item.label":
    "Disipación de calor del sensor del instrumento (semiamplitud)",
  "field.autoaquecimento_item.label":
    "Autocalentamiento del sensor del instrumento (semiamplitud)",
  "field.aproximacao_formula.label":
    "Error de la ecuación de presión de vapor y redondeo de la HR calculada (semiamplitud)",
  "formula.ur_referencia.label": "HR de referencia",
  "model.temperatura_gas.label": "Temperatura del gas en la cámara (T_S)",
  "model.temperatura_gas.quantity.T_i.label":
    "Media de las lecturas de el termómetro patrón",
  "model.temperatura_gas.quantity.dT_cal.label":
    "Calibración de el termómetro patrón",
  "model.temperatura_gas.quantity.dT_res.label":
    "Resolución de el termómetro patrón",
  "model.temperatura_gas.quantity.dT_int.label":
    "Interpolación entre los puntos de calibración",
  "model.temperatura_gas.quantity.dT_dri.label":
    "Deriva de el termómetro patrón",
  "model.temperatura_gas.quantity.dT_con.label": "Técnica de conexión",
  "model.temperatura_gas.quantity.dT_thv.label":
    "Tensiones termoeléctricas parásitas",
  "model.temperatura_gas.quantity.dT_htd.label":
    "Disipación de calor de el termómetro patrón",
  "model.temperatura_gas.quantity.dT_sht.label":
    "Autocalentamiento de el termómetro patrón",
  "model.temperatura_gas.quantity.dT_hys.label":
    "Histéresis de el termómetro patrón",
  "model.temperatura_gas.quantity.dT_inho.label":
    "Inhomogeneidad espacial de la temperatura en la cámara",
  "model.temperatura_gas.quantity.dT_rad.label": "Influencia de la radiación",
  "model.temperatura_gas.quantity.dT_insta.label":
    "Inestabilidad temporal de la temperatura en la cámara",
  "model.ponto_orvalho_camara.label": "Punto de rocío en la cámara (T_d,S)",
  "model.ponto_orvalho_camara.quantity.Td_i.label":
    "Media de las lecturas de el higrómetro de punto de rocío",
  "model.ponto_orvalho_camara.quantity.dTd_cal.label":
    "Calibración de el higrómetro de punto de rocío",
  "model.ponto_orvalho_camara.quantity.dTd_res.label":
    "Resolución de el higrómetro de punto de rocío",
  "model.ponto_orvalho_camara.quantity.dTd_int.label":
    "Interpolación entre los puntos de calibración",
  "model.ponto_orvalho_camara.quantity.dTd_dri.label":
    "Deriva de el higrómetro de punto de rocío",
  "model.ponto_orvalho_camara.quantity.dTd_rep.label":
    "Repetibilidad de el higrómetro de punto de rocío",
  "model.ponto_orvalho_camara.quantity.c_amb.label":
    "Dependencia de la temperatura ambiente del cabezal",
  "model.ponto_orvalho_camara.quantity.dT_amb.label":
    "Temperatura ambiente del cabezal",
  "model.ponto_orvalho_camara.quantity.c_p.label":
    "Sensibilidad del punto de rocío a la presión",
  "model.ponto_orvalho_camara.quantity.dp_linha.label":
    "Pérdida de presión en la línea de muestreo",
  "model.ponto_orvalho_camara.quantity.dTd_inho.label":
    "Inhomogeneidad espacial del punto de rocío en la cámara",
  "model.ponto_orvalho_camara.quantity.dTd_inst.label":
    "Inestabilidad temporal del punto de rocío en la cámara",
  "model.ur_camara.label": "HR de referencia en la cámara (U_w,S)",
  "model.ur_camara.quantity.T_S.label": "Temperatura del gas en la cámara",
  "model.ur_camara.quantity.Td_S.label": "Punto de rocío en la cámara",
  "model.ur_camara.quantity.dU_formula.label":
    "Ecuación de presión de vapor y redondeo",
  "model.erro_ur.label": "Error de indicación de HR (E)",
  "model.erro_ur.quantity.U_i.label":
    "Media de las indicaciones del instrumento",
  "model.erro_ur.quantity.dU_res.label":
    "Resolución de la indicación del instrumento",
  "model.erro_ur.quantity.dU_hys.label": "Histéresis de el instrumento",
  "model.erro_ur.quantity.dT_htd_x.label":
    "Disipación de calor del sensor del instrumento",
  "model.erro_ur.quantity.dT_sht_x.label":
    "Autocalentamiento del sensor del instrumento",
  "model.erro_ur.quantity.T_S.label": "Temperatura del gas en la cámara",
  "model.erro_ur.quantity.Td_S.label": "Punto de rocío en la cámara",
  "model.erro_ur.quantity.dU_formula.label":
    "Ecuación de presión de vapor y redondeo",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "El instrumento se calibra por comparación en cámara climática, junto con un termómetro patrón y un higrómetro de punto de rocío patrón, según la guía DKD-R 5-8. La HR de referencia se calcula a partir de la temperatura del gas y del punto de rocío en la cámara, corregidos por los certificados de los patrones y, en el punto de rocío, por la pérdida de presión en la línea de muestreo, con la ecuación de la presión de vapor de saturación sobre agua en la escala ITS-90 (Hardy, 1998): HR = 100 · e_w(T_d) / e_w(T). El error de indicación es E = HR indicada − HR de referencia. Por debajo de un punto de rocío de 0 °C el espejo puede tener rocío o escarcha; el operador indica cuál, y la presión de vapor del numerador es la de Hardy sobre agua o sobre hielo, e_i(T_f), según esa capa (DKD-R 5-8, 5.3.3); la humedad relativa se refiere a la saturación sobre agua.",
  "certificate.section.1.title": "CONVENCIONES",
  "certificate.section.1.item.0.term": "e_w",
  "certificate.section.1.item.0.definition":
    "Presión de vapor de saturación sobre agua (Hardy, 1998, escala ITS-90).",
  "certificate.section.1.item.1.term": "T",
  "certificate.section.1.item.1.definition":
    "Temperatura del gas en la cámara.",
  "certificate.section.1.item.2.term": "T_d",
  "certificate.section.1.item.2.definition": "Punto de rocío en la cámara.",
  "certificate.section.1.item.3.term": "E",
  "certificate.section.1.item.3.definition":
    "Error de indicación de HR (indicada − referencia).",
  "certificate.section.1.item.4.term": "U",
  "certificate.section.1.item.4.definition":
    "Incertidumbre expandida (U = k·u_c), con k declarado junto con el resultado.",
  "certificate.section.2.title": "INCERTIDUMBRE DE MEDIDA",
  "certificate.section.2.paragraph.0":
    "La incertidumbre típica combinada se determinó según la guía DKD-R 5-8 y la EA-4/02, propagando por la ecuación de la HR las incertidumbres de la temperatura del gas y del punto de rocío en la cámara (media de las lecturas de los patrones, certificados, resolución, interpolación, deriva y demás influencias de los patrones, homogeneidad espacial y estabilidad temporal de la cámara, radiación, dependencia ambiental y pérdida de presión del higrómetro de punto de rocío) y sumando la incertidumbre de la ecuación de presión de vapor y las contribuciones del instrumento (media de las lecturas, resolución, histéresis, disipación de calor y autocalentamiento).",
  "certificate.section.2.paragraph.1":
    "La incertidumbre expandida es U = k·u_c, con el factor de cobertura k determinado a partir de los grados de libertad efectivos (Welch–Satterthwaite) y de la distribución t de Student para una probabilidad de cobertura de aproximadamente el 95,45 % (EA-4/02 Apéndice E). Con muchas lecturas k es 2,00, el factor que usa la DKD-R 5-8; con pocas lecturas k aumenta, como la guía pide para diez lecturas o menos.",
  "certificate.section.2.paragraph.2":
    "La histéresis del instrumento solo entra cuando la secuencia de calibración la examina (puntos ascendentes y descendentes); la secuencia usada es la indicada en el certificado.",
  "certificate.section.3.item.0":
    "Los resultados se refieren exclusivamente al instrumento calibrado, en el momento de la calibración.",
  "certificate.section.3.item.1":
    "Este certificado no tiene validez para fines de metrología legal.",
  "scenario.camara_80ur_dkd_r_5_8.label":
    "DKD-R 5-8, Apéndice A, cámara climática: 80 %rh a 20 °C, 60 lecturas de cada instrumento",
  "scenario.camara_80ur_tres_leituras.label":
    "El mismo punto con tres lecturas del instrumento y desviación típica de 1,2 %rh: k sale de la distribución t",
  "governance.summary":
    "Calibración de higrómetro en humedad relativa por comparación en cámara climática frente a termómetro patrón e higrómetro de punto de rocío patrón, como la guía DKD-R 5-8 la describe; el balance reproduce el ejemplo de cámara climática de su Apéndice A. La orientación de la Cgcre para temperatura y humedad (DOQ-CGCRE-009) pide cámara climática o generador de humedad y no trae ejemplo de humedad. BORRADOR pendiente de revisión metrológica.",
  "governance.measurand":
    "E = HR indicada − HR de referencia; HR de referencia = 100·e_w(T_d,S)/e_w(T_S), con T_S y T_d,S la temperatura del gas y el punto de rocío en la cámara (DKD-R 5-8)",
  "governance.source.0.section":
    "Apéndice A, calibración en cámara climática (Tablas 4 a 7); dispositivo de calibración; ítems electrónicos; secuencias de calibración",
  "governance.source.0.title": "DKD-R 5-8",
  "governance.source.0.edition":
    "10/2019, revisión 0 (PTB, DOI 10.7795/550.20190214EN)",
  "governance.source.1.section":
    "higrómetros calibrados en cámara climática o generador de humedad; higrómetro de condensación como referencia; evaluación de la distribución y la estabilidad de la cámara",
  "governance.source.1.title": "DOQ-CGCRE-009",
  "governance.source.1.edition": "revisión 07 (abr. 2020)",
  "governance.source.2.section":
    "presión de vapor de saturación sobre agua, coeficientes ITS-90 g0 a g7",
  "governance.source.2.title":
    "Hardy, ITS-90 formulations for vapor pressure, frostpoint temperature, dewpoint temperature, and enhancement factors in the range −100 to +100 °C",
  "governance.source.2.edition":
    "Third International Symposium on Humidity & Moisture, 1998",
  "governance.source.3.section": "Apéndice E (ec. E.1 + Tabla E.1)",
  "governance.source.3.title": "EA-4/02",
  "governance.source.3.edition": "M:2022",
  "governance.conformance.0.ref": "DKD-R 5-8, Apéndice A (modelo)",
  "governance.conformance.0.note":
    "La guía calcula en cuatro pasos, cada uno con su balance: la temperatura del gas en la cámara (Tabla 4), el punto de rocío en la cámara (Tabla 5), la HR de referencia calculada de ambos (Tabla 6) y el error de indicación del instrumento (Tabla 7). El método tiene un modelo de medida por paso, y los dos últimos leen los anteriores: el motor los evalúa juntos, con las covarianzas, de modo que la incertidumbre del error es la propagación de todas las contribuciones de base.",
  "governance.conformance.1.ref": "DKD-R 5-8 (cámara climática)",
  "governance.conformance.1.note":
    "La homogeneidad espacial y la estabilidad temporal de la cámara entran por separado para la temperatura y para el punto de rocío, cada una rectangular con la mayor diferencia respecto al punto de referencia en el volumen de calibración y la mayor variación en 30 min tras el régimen estacionario; la radiación entra por la diferencia entre termómetros de emisividades distintas. Son valores de la caracterización de la cámara, por punto.",
  "governance.conformance.2.ref": "DKD-R 5-8 (patrones)",
  "governance.conformance.2.note":
    "Termómetro patrón: media de las lecturas (tipo A), certificado (corrección y U/k), resolución, interpolación entre puntos de calibración, deriva, técnica de conexión, tensiones termoeléctricas, disipación de calor, autocalentamiento e histéresis. Higrómetro de punto de rocío: media, certificado, resolución, interpolación, deriva, repetibilidad, dependencia de la temperatura ambiente del cabezal y pérdida de presión en la línea de muestreo, corregida y con su incertidumbre.",
  "governance.conformance.3.ref":
    "DKD-R 5-8 y Hardy (1998) (ecuación de la HR)",
  "governance.conformance.3.note":
    "La HR de referencia es 100·e_w(T_d)/e_w(T), con la ecuación de Wexler para la presión de vapor de saturación sobre agua con los coeficientes ITS-90 de Hardy (1998). Con ella el ejemplo de la guía da 79,28 %rh, como imprime la Tabla 6; la fórmula de Magnus que usaba el método daba 79,31 %rh. El factor de mejora se cancela en el cociente cuando la presión es la misma (la guía lo desprecia por la misma razón). La incertidumbre de la ecuación y el redondeo de la HR calculada entran como un término rectangular, 0,1 %rh en el ejemplo de la guía. Las sensibilidades son las derivadas de la ecuación en el punto: 4,91 y 5,06 %rh/K a 19,94 °C, donde la guía imprime 4,92 %rh/K para la temperatura, tomada a 20 °C; las contribuciones (0,66 y 0,42 %rh) son las de la guía.",
  "governance.conformance.4.ref": "DKD-R 5-8 (temperaturas correlacionadas)",
  "governance.conformance.4.note":
    "En el método la temperatura del gas y el punto de rocío proceden de dos instrumentos independientes, como en la guía. Cuando un mismo termómetro, o una misma calibración, entra en ambas medidas, el término común es una magnitud que comparten los dos modelos (el editor de modelos permite declararla compartida), y la covarianza de las dos temperaturas entra en la HR de referencia.",
  "governance.conformance.5.ref": "DKD-R 5-8 (instrumento)",
  "governance.conformance.5.note":
    "Del instrumento entran la media de las lecturas (tipo A, con el número de lecturas), la resolución, la histéresis (semiamplitud igual a la mitad de la diferencia entre las indicaciones descendente y ascendente, cuando la secuencia la examina; cero en las secuencias que no la examinan), la disipación de calor y el autocalentamiento del sensor, estos dos propagados por la sensibilidad de la HR a la temperatura.",
  "governance.conformance.6.ref": "DKD-R 5-8 y EA-4/02 (factor de cobertura)",
  "governance.conformance.6.note":
    "La guía toma k = 2 con 60 lecturas de cada instrumento y dice que, con diez lecturas o menos, puede ser necesario un factor de la distribución t. Con las lecturas como datos, un k = 2 fijo deja de valer para pocas lecturas (EA-4/02); el método declara la probabilidad del 95,45 % y la regla truncada, y k sale de la distribución t en los grados de libertad efectivos: 2,00 en el ejemplo de la guía, mayor con tres lecturas.",
  "governance.conformance.7.ref":
    "EA-4/02 y NIT-DICLA-021 (grados de libertad de k)",
  "governance.conformance.7.note":
    "Regla declarada para los grados de libertad del factor de cobertura: truncada. El factor k de la distribución t se toma en los grados de libertad efectivos truncados al entero inmediatamente inferior, como prescriben la EA-4/02 y la NIT-DICLA-021 para la lectura de su tabla de factores de cobertura y como admite la GUM; el certificado imprime ese entero. Este método está escrito para laboratorios acreditados según las reglas de EA o de la Cgcre; fuera de ellas, la GUM también admite la regla fraccionaria, que el laboratorio puede declarar en el método.",
  "governance.verificar.0.ref": "DKD-R 5-8 (cámara climática)",
  "governance.verificar.0.item":
    "VALORES a introducir por punto: la inhomogeneidad espacial y la inestabilidad temporal de la temperatura y del punto de rocío y la influencia de la radiación, de la caracterización de la cámara en el volumen de calibración. No use los valores del ejemplo.",
  "governance.verificar.1.ref": "DKD-R 5-8 (patrones)",
  "governance.verificar.1.item":
    "Las correcciones y las incertidumbres expandidas de los patrones proceden de sus certificados en el punto; los términos de resolución, interpolación, deriva y demás influencias de los patrones proceden del historial y de la investigación del laboratorio.",
  "governance.verificar.2.ref": "DKD-R 5-8 (instrumento)",
  "governance.verificar.2.item":
    "Autocalentamiento y disipación de calor del sensor: determínelos como describe la guía (lecturas justo después de encender y tras 30 min, o con caudales distintos; retirada gradual del sensor). Con el sensor y 1 m de cable dentro de la cámara, la disipación puede ser cero.",
  "governance.verificar.3.ref": "DKD-R 5-8 (secuencias)",
  "governance.verificar.3.item":
    "Histéresis: introduzca la diferencia entre las indicaciones descendente y ascendente cuando la secuencia la examina; con la media de las dos direcciones como indicación, la mitad de esa diferencia entra como semiamplitud rectangular. En las secuencias sin retorno, introduzca 0 y declare la secuencia en el certificado.",
  "governance.verificar.4.ref": "Hardy (1998)",
  "governance.verificar.4.item":
    "Con el espejo entre −36 °C y 0 °C puede haber en él rocío (agua sobreenfriada) o escarcha (hielo): indique la capa (1 o 2), y la humedad relativa de referencia usa la ecuación de Hardy sobre agua o sobre hielo según ella, siempre relativa a la saturación sobre agua. Asegure la fase en el espejo (por ejemplo, enfriándolo por debajo de −36 °C y sin superar 0 °C después) o sume al presupuesto el error posible.",
  "governance.verificar.5.item":
    "El campo procedureCode usa un guion (—) como marcador de posición; defina el código del procedimiento del laboratorio en el contenido del certificado.",
  "governance.omitted.0.appliesWhen":
    "punto de rocío entre −36 °C y 0 °C sin procedimiento que asegure la fase",
  "governance.omitted.0.ref": "DKD-R 5-8 (rocío o escarcha)",
  "governance.omitted.0.component":
    "Error posible de la ecuación cuando no se puede asegurar la fase en el espejo",
  "governance.omitted.1.appliesWhen":
    "calibración fuera de cámara climática con termómetro e higrómetro de punto de rocío",
  "governance.omitted.1.ref": "DKD-R 5-8 (generador de humedad)",
  "governance.omitted.1.component":
    "Referencia por generador de dos presiones o de flujos mezclados, o por patrones de trabajo de HR, con los términos propios de cada uno (Apéndice A, segundo y tercer ejemplos)",
  "governance.omitted.2.appliesWhen":
    "presiones distintas en el espejo y en la cámara más allá de la pérdida de presión corregida",
  "governance.omitted.2.ref": "DKD-R 5-8 (presión absoluta)",
  "governance.omitted.2.component":
    "Presión absoluta en los factores de mejora, que la guía desprecia por sus sensibilidades muy pequeñas",
  "governance.omitted.3.appliesWhen":
    "instrumento leído por su salida analógica",
  "governance.omitted.3.ref": "DKD-R 5-8 (señales analógicas)",
  "governance.omitted.3.component":
    "Multímetro y escala de un instrumento con salida analógica (4 mA a 20 mA, 0 V a 10 V)",
  "governance.workedExample.source":
    "DKD-R 5-8 (10/2019), Apéndice A, calibración en cámara climática a 80 %rh y 20 °C, Tablas 4 a 7; los dígitos que imprime la guía (temperatura, punto de rocío, HR de referencia, sus incertidumbres, el error, u y U) se comprueban con la referencia independiente packages/method-templates/reference/independent-reference.py",
  "field.camada_espelho.label":
    "Capa en el espejo en los puntos por debajo de 0 °C (0 = no indicada; 1 = rocío, agua; 2 = escarcha, hielo)",
  "formula.geada_ponto.label":
    "Escarcha en el espejo en este punto (1 = escarcha, 0 = rocío)",
  "formula.orvalho_corrigido.label":
    "Punto de rocío corregido por el espejo y la pérdida de presión",
  "formula.temperatura_corrigida.label":
    "Temperatura del gas corregida por el certificado",
  "model.ur_camara.quantity.G.label": "Escarcha en el espejo (1) o rocío (0)",
  "model.erro_ur.quantity.G.label": "Escarcha en el espejo (1) o rocío (0)",
  "validation.camada_informada.message":
    "Hay un punto de rocío por debajo de 0 °C: indique si el espejo tenía rocío, agua (1), o escarcha, hielo (2). La presión de vapor de cada fase tiene su ecuación, y la equivocada desplaza la humedad relativa de referencia algunos por ciento.",
  "validation.camada_valida.message":
    "La capa en el espejo es 1 (rocío, agua) o 2 (escarcha, hielo).",
};
