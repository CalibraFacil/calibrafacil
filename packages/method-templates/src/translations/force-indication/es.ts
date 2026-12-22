import type { TemplateTranslation } from "../../types";

export const es: TemplateTranslation = {
  name: "Calibración de un instrumento de medida de fuerza en uso industrial por comparación directa",
  description:
    "Calibración de un instrumento de medida de fuerza en uso industrial (dinamómetro, célula de carga con indicador, indicador de fuerza de una máquina de ensayo) por comparación directa con fuerzas crecientes frente a una fuerza de referencia (máquina de fuerza o instrumento de transferencia calibrado), en tres series, como EURAMET cg-4 v3.0 trata la calibración de máquinas de ensayo según ISO 7500-1 (Anexo B). Error de indicación E = media de las tres series − fuerza de referencia. Incertidumbre según la ecuación (30) de la cg-4: repetibilidad (desviación típica de la media de las series), resolución en cero y en la fuerza aplicada, y las contribuciones del patrón (calibración, temperatura, deriva y aproximación a la ecuación de interpolación, ecuación (32)). No es la clasificación de un instrumento de transferencia según ISO 376, que este método no realiza. Factor de cobertura k por Welch–Satterthwaite y t de Student al 95,45 %. Borrador pendiente de revisión metrológica.",
  "field.pontos_forca.label": "Puntos de calibración de fuerza",
  "field.pontos_forca.column.valor_referencia.label": "Fuerza de referencia",
  "field.pontos_forca.column.incerteza_referencia.label":
    "Incertidumbre expandida de la fuerza de referencia (U)",
  "field.pontos_forca.column.k_referencia.label":
    "Factor k del certificado del patrón",
  "field.pontos_forca.column.resolucao_zero.label":
    "Resolución del indicador en cero",
  "field.pontos_forca.column.resolucao.label":
    "Resolución del indicador en la fuerza aplicada",
  "field.pontos_forca.column.u_aproximacao.label":
    "Incertidumbre típica de la aproximación a la ecuación de interpolación del patrón",
  "field.pontos_forca.column.leitura_1.label": "Indicación en la serie 1",
  "field.pontos_forca.column.leitura_2.label": "Indicación en la serie 2",
  "field.pontos_forca.column.leitura_3.label": "Indicación en la serie 3",
  "field.deriva_padrao.label":
    "Mayor variación relativa de la sensibilidad del patrón entre dos calibraciones consecutivas",
  "field.coef_temperatura_padrao.label":
    "Coeficiente de temperatura de la sensibilidad del patrón",
  "field.diferenca_temperatura.label":
    "Diferencia entre la temperatura de esta calibración y la de la calibración del patrón",
  "model.erro_forca.label": "Error de indicación (E)",
  "model.erro_forca.quantity.F_i.label":
    "Media de las indicaciones en las tres series",
  "model.erro_forca.quantity.F_ref.label": "Fuerza de referencia",
  "model.erro_forca.quantity.dF_res_zero.label":
    "Resolución del indicador en cero",
  "model.erro_forca.quantity.dF_res_carga.label":
    "Resolución del indicador en la fuerza aplicada",
  "model.erro_forca.quantity.dF_temperatura.label": "Temperatura del patrón",
  "model.erro_forca.quantity.dF_deriva.label":
    "Deriva de la sensibilidad del patrón",
  "model.erro_forca.quantity.dF_aproximacao.label":
    "Aproximación a la ecuación de interpolación del patrón",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "La calibración se realiza por comparación directa entre la fuerza de referencia y la indicación del instrumento, con fuerzas crecientes, en tres series. El error de indicación es E = media de las indicaciones en las tres series − fuerza de referencia, como EURAMET cg-4 v3.0 trata la calibración de instrumentos de fuerza en uso industrial (sección 7.2 y Anexo B). Esta calibración no clasifica el instrumento según ISO 376.",
  "certificate.section.1.title": "CONVENCIONES",
  "certificate.section.1.item.0.term": "F_ref",
  "certificate.section.1.item.0.definition": "Fuerza de referencia.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Error de indicación (media de las indicaciones − F_ref).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Incertidumbre expandida (U = k·u_c), con k declarado junto con el resultado.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Factor de cobertura por t de Student a ≈95.45 % (Welch–Satterthwaite); varía con los grados de libertad efectivos.",
  "certificate.section.2.title": "INCERTIDUMBRE DE MEDIDA",
  "certificate.section.2.paragraph.0":
    "La incertidumbre típica combinada se determinó según EURAMET cg-4 v3.0, ecuaciones (30) a (32), y EA-4/02, combinando en cuadratura la repetibilidad (desviación típica de la media de las tres series), la resolución del indicador en cero y en la fuerza aplicada, la incertidumbre de la fuerza de referencia (U/k del certificado del patrón), el efecto de la temperatura y la deriva de la sensibilidad del patrón y la aproximación a su ecuación de interpolación.",
  "certificate.section.2.paragraph.1":
    "La incertidumbre expandida es U = k·u_c, con el factor de cobertura k determinado a partir de los grados de libertad efectivos (Welch–Satterthwaite) y de la distribución t de Student para una probabilidad de cobertura de aproximadamente el 95,45 % (EA-4/02 Apéndice E). Como la repetibilidad procede de tres series (menos de diez observaciones), no se aplica un k = 2 fijo (EA-4/02 §5.3): k tiende a 2 cuando predominan los términos de tipo B y aumenta cuando predomina la repetibilidad. Cuando domina una contribución rectangular (las demás suman como máximo 0,3 de ella), k es el factor de la distribución rectangular, 1,65 para el 95 % (EA-4/02 §S9.14). El método solo toma el factor de la distribución cuando el intervalo que da cubre la probabilidad declarada con una diferencia de a lo sumo 0,5 puntos porcentuales (para una rectangular al 95,45 %, cuando las demás suman como máximo 0,114 de ella); fuera de eso mantiene el factor de Student, y el certificado dice que el intervalo cubre más que la probabilidad declarada.",
  "certificate.section.2.paragraph.2":
    "Los resultados valen para fuerzas crecientes y para el modo de carga (tracción o compresión) de la calibración. Las contribuciones del uso posterior del instrumento (reversibilidad en fuerzas decrecientes, condiciones de introducción de la fuerza, componentes parásitas, perfil tiempo-carga, indicador sustituto, fuerza dinámica, efectos electromagnéticos; EURAMET cg-4 sección 7.1) no forman parte de esta incertidumbre de calibración.",
  "certificate.section.3.item.0":
    "Los resultados se refieren exclusivamente al instrumento calibrado, en el momento de la calibración.",
  "certificate.section.3.item.1":
    "Este certificado no tiene validez para fines de metrología legal.",
  "scenario.ponto_2kN_cg4_anexo_b.label":
    "Punto de 2 kN del Anexo B de EURAMET cg-4: los errores de las tres series de la guía (0,43 %, 0,41 % y 0,49 %), error medio del 0,443 % (la guía imprime 0,44 %) y repetibilidad del 0,024 %",
  "scenario.ponto_1kN_repeti_domina.label":
    "Punto de 1 kN con U del patrón de 0,01 N y patrón sin deriva ni efecto de temperatura: domina la repetibilidad",
  "governance.summary":
    "Calibración de un instrumento de medida de fuerza en uso industrial por comparación directa, con fuerzas crecientes y tres series, como EURAMET cg-4 v3.0 trata la calibración según ISO 7500-1 (ecuaciones 30 a 32, Anexo B). El balance reproduce el del Anexo B de la guía. No cubre la clasificación de instrumentos de transferencia según ISO 376. BORRADOR pendiente de revisión metrológica.",
  "governance.measurand":
    "E = media de las indicaciones en las tres series − fuerza de referencia (EURAMET cg-4 v3.0)",
  "governance.source.0.section": "ecuaciones (30) a (32); Anexo B",
  "governance.source.0.title": "EURAMET cg-4",
  "governance.source.0.edition": "v3.0 (02/2022)",
  "governance.source.1.section": "Apéndice E (ec. E.1 + Tabla E.1)",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref":
    "cg-4 v3.0, secciones 6 y 7 (qué calibración)",
  "governance.conformance.0.note":
    "La cg-4 trata dos casos de calibración de instrumentos. La calibración de un instrumento de transferencia según ISO 376 tiene seis series con rotaciones de 120°, series decrecientes, ensayo de fluencia, error de cero y la ecuación de interpolación ajustada, y su incertidumbre suma ocho componentes (ecuación 15), con k = 2 apoyado en al menos 32 deflexiones. La calibración de un instrumento en uso industrial frente a una fuerza de referencia (ISO 7500-1, Anexo B) tiene tres series crecientes y la incertidumbre de la ecuación (30). Este método es el segundo caso.",
  "governance.conformance.1.ref": "cg-4 v3.0 ec. (30) y (31)",
  "governance.conformance.1.note":
    "W = k·√(w_rep² + w_res² + w_std²). w_rep es la desviación típica de la media del error en las tres series (tipo A, ν = 2). w_res suma la resolución en cero y en la fuerza aplicada, cada una dividida por √12 (rectangular de semiamplitud r/2).",
  "governance.conformance.2.ref": "cg-4 v3.0 ec. (32)",
  "governance.conformance.2.note":
    "w_std = √(w_cal² + w_temp² + w_drift² + w_approx²): la incertidumbre de la fuerza de referencia (U/k del certificado del patrón), el efecto de la temperatura (coeficiente de temperatura del patrón por la diferencia con la temperatura de su calibración, rectangular), la deriva (la mayor variación de la sensibilidad del patrón entre dos calibraciones consecutivas, rectangular) y la aproximación a la ecuación de interpolación del patrón (cero cuando el indicador usa la ecuación de calibración del certificado).",
  "governance.conformance.3.ref": "cg-4 v3.0, Anexo B",
  "governance.conformance.3.note":
    "El ejemplo del método es el punto de 2 kN del Anexo B de la guía, con las indicaciones que dan los errores de las tres series que la guía imprime (0,43 %, 0,41 % y 0,49 % de 2000 N: 2008,6 N, 2008,2 N y 2009,8 N): el error medio es 0,443 % (la guía imprime 0,44 %) y la repetibilidad 0,024 %, y el balance reproduce w_res 0,204 %, w_cal 0,160 %, w_temp 0,003 %, w_drift 0,058 %, w_c 0,267 %, y W 0,534 % (11 N) con k = 2. Las fuerzas de referencia de cada serie del Anexo B proceden de los coeficientes de calibración del instrumento de transferencia, que la guía no imprime; por eso cada serie toma la fuerza nominal como referencia. Los nueve puntos del anexo se comprueban en un test.",
  "governance.conformance.4.ref": "cg-4 v3.0 ec. (30) y EA-4/02",
  "governance.conformance.4.note":
    "El Anexo B duplica w_c (k = 2). La ecuación (30) deja k abierto, y la EA-4/02 solo admite k = 2 cuando ningún término de tipo A procede de menos de diez observaciones; con tres series ν = 2, por lo que este método toma k de la distribución t en los grados de libertad efectivos (Welch–Satterthwaite). En el ejemplo del Anexo B la repetibilidad es pequeña y k = 2,00; cuando domina, k llega a 4,5.",
  "governance.conformance.5.ref": "cg-4 v3.0 (repetibilidad agrupada)",
  "governance.conformance.5.note":
    "La repetibilidad procede de las tres series de cada punto, como en el Anexo B; la guía no la toma del historial del instrumento, y el método no declara repetibilidad agrupada.",
  "governance.conformance.6.ref":
    "EA-4/02 y NIT-DICLA-021 (grados de libertad de k)",
  "governance.conformance.6.note":
    "Regla declarada para los grados de libertad del factor de cobertura: truncada. El factor k de la distribución t se toma en los grados de libertad efectivos truncados al entero inmediatamente inferior, como prescriben la EA-4/02 y la NIT-DICLA-021 para la lectura de su tabla de factores de cobertura y como admite la GUM; el certificado imprime ese entero. Este método está escrito para laboratorios acreditados según las reglas de EA o de la Cgcre; fuera de ellas, la GUM también admite la regla fraccionaria, que el laboratorio puede declarar en el método.",
  "governance.conformance.7.ref":
    "EA-4/02 y EURAMET cg-18 (contribución dominante)",
  "governance.conformance.7.note":
    "Elección declarada cuando domina una contribución rectangular, triangular o en U (las demás suman como máximo 0,3 de ella): el factor de esa distribución. La salida tiene entonces esencialmente la distribución de esa contribución y el método de los grados de libertad efectivos no es aplicable; k es el factor de la distribución para la probabilidad declarada (1,65 para la rectangular al 95 %), y el certificado indica de qué distribución procede. El motor identifica la contribución dominante; la pantalla de revisión la muestra. El método solo toma el factor de la distribución cuando el intervalo que da cubre la probabilidad declarada con una diferencia de a lo sumo 0,5 puntos porcentuales (para una rectangular al 95,45 %, cuando las demás suman como máximo 0,114 de ella); fuera de eso mantiene el factor de Student, y el certificado dice que el intervalo cubre más que la probabilidad declarada.",
  "governance.verificar.0.ref": "cg-4 v3.0 ec. (32) (w_cal)",
  "governance.verificar.0.item":
    "La fuerza de referencia, la incertidumbre expandida U y el factor k del patrón se rellenan a partir del patrón seleccionado (editable). Para un instrumento de transferencia, U es la incertidumbre de la fuerza calculada por su ecuación de interpolación en la fuerza del punto (la de su certificado); compruébela con el certificado antes de emitir.",
  "governance.verificar.1.ref": "cg-4 v3.0 (w_drift)",
  "governance.verificar.1.item":
    "VALOR a introducir: la mayor variación relativa de la sensibilidad del patrón entre dos calibraciones consecutivas, en %, tomada como semiamplitud rectangular. Sin historial, la cg-4 sugiere estimarla por el comportamiento de patrones similares; use 0 solo para una máquina de peso muerto.",
  "governance.verificar.2.ref": "cg-4 v3.0 ec. (29) (w_temp)",
  "governance.verificar.2.item":
    "VALOR a introducir: el coeficiente de temperatura de la sensibilidad del patrón (%/K, de la especificación del fabricante; la ec. 29 lo da por 10 K) y la diferencia entre la temperatura de esta calibración y la de la calibración del patrón.",
  "governance.verificar.3.ref": "cg-4 v3.0 (resolución)",
  "governance.verificar.3.item":
    "La resolución en cero y en la fuerza aplicada es la del indicador; si la lectura fluctúa más que la resolución, use la mitad de la amplitud de la fluctuación.",
  "governance.verificar.4.ref": "cg-4 v3.0 (aproximación a la ecuación)",
  "governance.verificar.4.item":
    "u_aproximacao es cero cuando el indicador del patrón usa la ecuación de calibración de su certificado; cuando interpola linealmente entre puntos, introduzca la incertidumbre típica de esa aproximación.",
  "governance.omitted.0.appliesWhen":
    "calibración de un instrumento de transferencia para su clasificación según ISO 376",
  "governance.omitted.0.ref": "cg-4 v3.0 (ISO 376)",
  "governance.omitted.0.component":
    "Clasificación de un instrumento de transferencia según ISO 376: reproducibilidad en series giradas 120° (w₂), repetibilidad en una orientación (w₃), fluencia (w₅), deriva de cero (w₆) e interpolación (w₈), con la ecuación de interpolación ajustada y la curva de w_c ajustada sobre el intervalo. El método evalúa cada punto por separado y no ajusta una ecuación de interpolación ni una curva de incertidumbre: el motor da un resultado escalar por punto.",
  "governance.omitted.1.appliesWhen":
    "cuando el cliente pide fuerzas decrecientes; el método calibra solo fuerzas crecientes",
  "governance.omitted.1.ref": "cg-4 v3.0 ec. (27)",
  "governance.omitted.1.component":
    "Reversibilidad — w_rev = v/(100 %·√3), de una serie decreciente",
  "governance.omitted.2.appliesWhen":
    "patrón leído con una resolución no despreciable frente a su incertidumbre; súmela en u_aproximacao o en la incertidumbre del patrón",
  "governance.omitted.2.ref": "cg-4 v3.0 (resolución del patrón)",
  "governance.omitted.2.component":
    "Resolución del indicador del instrumento de transferencia, que el Anexo B no cuenta (despreciable con lectura a 10⁻⁵ mV/V)",
  "governance.omitted.3.appliesWhen":
    "incertidumbre de uso, que el cliente calcula con las condiciones de uso; no es un resultado de esta calibración",
  "governance.omitted.3.ref": "cg-4 v3.0 (uso posterior)",
  "governance.omitted.3.component":
    "Condiciones de introducción de la fuerza, componentes parásitas, perfil tiempo-carga, indicador sustituto, fuerza dinámica y efectos electromagnéticos en el uso posterior del instrumento",
  "governance.workedExample.source":
    "EURAMET cg-4 v3.0, Anexo B, fuerza nominal de 2 kN, con los errores de las tres series que la guía imprime; las contribuciones, w_c y W impresos (con el factor 2 de la guía) y los demás números declarados se comprueban con la referencia independiente packages/method-templates/reference/independent-reference.py",
};
