import type { TemplateTranslation } from "../../types";

export const it: TemplateTranslation = {
  name: "Taratura di strumenti di misura della forza mediante l’errore di indicazione",
  description:
    "Taratura di strumenti di misura della forza (dinamometri/celle di carico) per confronto diretto con una forza di riferimento. Errore di indicazione E = lettura media − valore di riferimento; incertezza estesa che combina in somma quadratica ripetibilità (categoria A), risoluzione (contata due volte → triangolare r/√6), il contributo del campione (W_cal/2 con il k del certificato), deriva di sensibilità e temperatura (EURAMET cg-04 eq. 26). Fattore di copertura k mediante Welch–Satterthwaite + t di Student al 95,45 % (EA-4/02 Appendice E). Bozza in attesa di riesame metrologico.",
  "field.pontos_forca.label": "Punti di taratura in forza",
  "field.pontos_forca.column.valor_referencia.label":
    "Forza di riferimento (valore convenzionale)",
  "field.pontos_forca.column.incerteza_referencia.label":
    "Incertezza estesa del campione (U)",
  "field.pontos_forca.column.k_referencia.label":
    "Fattore k del certificato del campione",
  "field.pontos_forca.column.resolucao.label": "Risoluzione dello strumento",
  "field.pontos_forca.column.u_deriva.label":
    "Incertezza della deriva di sensibilità (u_drift)",
  "field.pontos_forca.column.u_temperatura.label":
    "Incertezza dovuta all’effetto della temperatura (u_TCS)",
  "field.pontos_forca.column.leitura_1.label": "Lettura 1",
  "field.pontos_forca.column.leitura_2.label": "Lettura 2",
  "field.pontos_forca.column.leitura_3.label": "Lettura 3",
  "model.erro_forca.label": "Errore di indicazione (E)",
  "model.erro_forca.quantity.F_i.label": "Indicazione media dello strumento",
  "model.erro_forca.quantity.F_ref.label": "Forza di riferimento",
  "model.erro_forca.quantity.dF_res_zero.label":
    "Risoluzione della lettura dello zero",
  "model.erro_forca.quantity.dF_res_carga.label":
    "Risoluzione della lettura sotto carico",
  "model.erro_forca.quantity.dF_deriva.label": "Deriva della sensibilità",
  "model.erro_forca.quantity.dF_temperatura.label": "Effetto della temperatura",
  "certificate.section.0.title": "METODO",
  "certificate.section.0.paragraph.0":
    "La taratura è eseguita per confronto diretto tra la forza di riferimento applicata e l’indicazione dello strumento. L’errore di indicazione è E = indicazione media − valore di riferimento (EURAMET cg-04 §6 / ISO 376).",
  "certificate.section.1.title": "CONVENZIONI",
  "certificate.section.1.item.0.term": "VC",
  "certificate.section.1.item.0.definition":
    "Valore convenzionale della forza di riferimento.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Errore di indicazione (indicazione − VC).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Incertezza estesa (U = k·u_c), con k indicato insieme al risultato.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Fattore di copertura ricavato dalla t di Student a ≈95,45 % (Welch–Satterthwaite); varia con i gradi di libertà effettivi.",
  "certificate.section.2.title": "INCERTEZZA DI MISURA",
  "certificate.section.2.paragraph.0":
    "L’incertezza tipo composta è stata determinata secondo EURAMET cg-04 §7.1 (eq. 26) ed EA-4/02, combinando in somma quadratica i contributi di ripetibilità (categoria A), risoluzione (contata a zero e sotto carico), campione di riferimento, deriva di sensibilità ed effetto della temperatura.",
  "certificate.section.2.paragraph.1":
    "L’incertezza estesa è U = k·u_c, con il fattore di copertura k determinato a partire dai gradi di libertà effettivi (Welch–Satterthwaite) e dalla distribuzione t di Student per una probabilità di copertura di circa il 95,45 % (EA-4/02 Appendice E). Poiché la prova usa 3 letture (meno di 10 osservazioni), un k = 2 fisso non è applicabile (EA-4/02 §5.3): k tende a 2 quando prevalgono i termini di categoria B e aumenta quando prevale la ripetibilità. Quando domina un contributo rettangolare (gli altri sommano al massimo 0,3 volte quello), k è il fattore della distribuzione rettangolare, 1,65 al 95 % (EA-4/02 §S9.14).",
  "certificate.section.2.paragraph.2":
    "I contributi situazionali di EURAMET cg-04 §7.1 (reversibilità/isteresi, condizioni di carico alle estremità, componenti parassite/riproducibilità, profilo tempo-carico, approssimazioni dell’equazione di interpolazione, indicatore sostitutivo, forza dinamica ed effetti elettromagnetici) sono inclusi dal laboratorio quando applicabili: vedi l’elenco “Componenti omessi” del metodo, che indica dove e quando si applica ciascuno.",
  "certificate.section.3.item.0":
    "I risultati si riferiscono esclusivamente allo strumento tarato, al momento della taratura.",
  "certificate.section.3.item.1":
    "Il presente certificato non ha validità ai fini della metrologia legale.",
  "scenario.ponto_1kN.label":
    "Punto da 1 kN, U_campione 0,5 N (k=2), risoluzione 0,1 N",
  "scenario.ponto_1kN_repeti_domina.label":
    "Punto da 1 kN con U_campione 0,01 N: prevale la ripetibilità",
  "governance.summary":
    "Taratura in forza mediante l’errore di indicazione (dinamometro / cella di carico) per confronto diretto con una forza di riferimento. BOZZA in attesa di riesame metrologico: modella ripetibilità, risoluzione (a zero e sotto carico), campione di riferimento, deriva e temperatura; gli altri contributi della cg-04 sono situazionali (vedi Componenti omessi).",
  "governance.measurand": "E = lettura media − forza di riferimento",
  "governance.source.0.section": "eq. (26) + Allegato A eq. (19) + Allegato B",
  "governance.source.0.title": "EURAMET cg-04",
  "governance.source.0.edition": "v3.0 (02/2022)",
  "governance.source.1.section": "Appendice E (eq. E.1 + Tabella E.1)",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "cg-04 v3.0 eq. (26)",
  "governance.conformance.0.note":
    "I contributi sono sommati in quadratura (RSS) e l’incertezza estesa è W = k·w_c. Questo modello somma in questa forma ripetibilità, risoluzione, campione di riferimento, deriva di sensibilità e temperatura; k è calcolato, non fissato a 2.",
  "governance.conformance.1.ref": "cg-04 v3.0 (“Calibration uncertainty”)",
  "governance.conformance.1.note":
    "Il contributo del campione di riferimento è W_cal/2: metà dell’incertezza estesa della Sezione 6, cioè l’incertezza estesa del certificato divisa per il fattore k DI QUEL certificato. Per questo u_referencia = incerteza_referencia / k_referencia (k è indicato, non presunto).",
  "governance.conformance.2.ref":
    "cg-04 v3.0 Allegato A eq. (19) + Allegato B (w_res)",
  "governance.conformance.2.note":
    "La risoluzione dell’indicatore è contata DUE volte (lettura a zero E sotto carico), ciascuna componente rettangolare r/(2√3), in quadratura: equivale a una distribuzione triangolare r/√6. Per questo u_resolucao = resolucao/√6 (non resolucao/√12).",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Appendice E",
  "governance.conformance.3.note":
    "Un k = 2 fisso richiede che nessun termine di categoria A derivi da meno di dieci osservazioni. Poiché la prova usa 3 letture (ν = n−1 = 2), k si ottiene da ν_eff di Welch–Satterthwaite (eq. E.1) e dalla t di Student al 95,45 % (Tabella E.1); i termini di categoria B hanno ν=∞.",
  "governance.conformance.4.ref": "cg-04 v3.0 / ISO 376",
  "governance.conformance.4.note":
    "Il modello dell’errore di indicazione E = indicazione media − valore di riferimento segue la taratura degli strumenti di misura della forza (ISO 376) descritta nella Sezione 6.",
  "governance.conformance.5.ref":
    "EA-4/02 e NIT-DICLA-021 (gradi di libertà di k)",
  "governance.conformance.5.note":
    "Regola dichiarata per i gradi di libertà del fattore di copertura: troncata. Il fattore k della distribuzione t è preso ai gradi di libertà effettivi troncati all’intero immediatamente inferiore, come prescrivono la EA-4/02 e la NIT-DICLA-021 per la lettura della loro tabella dei fattori di copertura e come ammette la GUM; il certificato stampa quell’intero. Questo metodo è scritto per laboratori accreditati secondo le regole dell’EA o della Cgcre; al di fuori di esse, la GUM ammette anche la regola frazionaria, che il laboratorio può dichiarare nel metodo.",
  "governance.conformance.6.ref":
    "EA-4/02 e EURAMET cg-18 (contributo dominante)",
  "governance.conformance.6.note":
    "Scelta dichiarata quando domina un contributo rettangolare, triangolare o a U (gli altri sommano al massimo 0,3 volte quello): il fattore di quella distribuzione. L’uscita ha allora essenzialmente la distribuzione di quel contributo e il metodo dei gradi di libertà effettivi non è applicabile; k è il fattore della distribuzione per la probabilità dichiarata (1,65 per quella rettangolare al 95 %), e il certificato indica da quale distribuzione proviene. Il motore individua il contributo dominante; la schermata di revisione lo mostra.",
  "governance.verificar.0.ref": "cg-04 v3.0 (w_drift)",
  "governance.verificar.0.item":
    "VALORE da inserire: incertezza tipo della deriva di sensibilità (u_deriva). Rettangolare, ± la variazione massima tra tarature consecutive divisa per √3. Usa 0 solo se non esistono dati storici di deriva; altrimenti inserisci il valore del tuo strumento.",
  "governance.verificar.1.ref": "cg-04 v3.0 eq. (29) (w_TCS)",
  "governance.verificar.1.item":
    "VALORE da inserire: incertezza tipo dovuta all’effetto della temperatura sulla sensibilità (u_temperatura), eq. 29, rettangolare. Usa 0 quando lo strumento è usato alla temperatura di taratura; altrimenti inserisci il valore ricavato dal coefficiente TCS del tuo sensore.",
  "governance.verificar.2.ref":
    "cg-04 v3.0 (“Calibration uncertainty” = W_cal/2)",
  "governance.verificar.2.item":
    "Il valore convenzionale, l’incertezza estesa U e il fattore k del campione di riferimento sono compilati automaticamente dal campione di riferimento selezionato (modificabili); confrontali con il certificato del campione prima dell’emissione.",
  "governance.verificar.3.ref": "cg-04 v3.0 / ISO 376",
  "governance.verificar.3.item":
    "La ripetibilità (categoria A) usa l’incertezza tipo della MEDIA = s/√n (n=3). Se il risultato si applica a una lettura singola anziché alla media, si usa direttamente s: punto di decisione per il riesame.",
  "governance.verificar.4.ref": "cg-04 v3.0 (contributi situazionali)",
  "governance.verificar.4.item":
    "I contributi situazionali della cg-04 (reversibilità, carico alle estremità, componenti parassite/riproducibilità, profilo tempo-carico, approssimazioni dell’interpolazione, indicatore sostitutivo, forza dinamica, effetti elettromagnetici) NON sono nel modello; aggiungili quando l’uso rientra nel caso indicato in Componenti omessi.",
  "governance.omitted.0.appliesWhen":
    "uso in misure con forza decrescente, senza correzione con i dati di taratura",
  "governance.omitted.0.ref": "cg-04 v3.0 eq. (27)",
  "governance.omitted.0.component":
    "Reversibilità / isteresi: w_rev = v/(100%·√3) (rettangolare), v = errore relativo di reversibilità (ISO 376)",
  "governance.omitted.1.appliesWhen":
    "uso in compressione al di fuori delle condizioni della prova di carico della ISO 376, o uso in trazione",
  "governance.omitted.1.ref": "cg-04 v3.0 (carico alle estremità)",
  "governance.omitted.1.component":
    "Condizioni di carico alle estremità (end-loading): prova con bearing pad della ISO 376",
  "governance.omitted.2.appliesWhen":
    "uso soggetto a forze parassite maggiori di quelle della taratura; aggiungi la componente ruotando lo strumento attorno al proprio asse tra una serie e l’altra",
  "governance.omitted.2.ref":
    "cg-04 v3.0 (componenti parassite / riproducibilità)",
  "governance.omitted.2.component":
    "Componenti parassite / riproducibilità (rotazione/riposizionamento): la riproducibilità vale solo per la media di 3 serie sulla macchina di taratura",
  "governance.omitted.3.appliesWhen":
    "strumento sensibile al tempo di carico; aggiungila quando creep/deriva non coprono l’effetto",
  "governance.omitted.3.ref": "cg-04 v3.0 (profilo tempo-carico)",
  "governance.omitted.3.component":
    "Profilo tempo-carico: differenza tra l’attesa di 30 s della ISO 376 e l’uso successivo (p. es. ISO 7500-1)",
  "governance.omitted.4.appliesWhen":
    "uso dell’interpolazione lineare tra i punti sull’indicatore invece dell’equazione di taratura del certificato",
  "governance.omitted.4.ref": "cg-04 v3.0 (approssimazioni dell’equazione)",
  "governance.omitted.4.component":
    "Approssimazioni lineari dell’equazione di interpolazione / equazione di taratura",
  "governance.omitted.5.appliesWhen":
    "trasduttore usato con un indicatore diverso da quello della taratura",
  "governance.omitted.5.ref": "cg-04 v3.0 (indicatore sostitutivo)",
  "governance.omitted.5.component":
    "Effetto dell’indicatore sostitutivo: scostamento tra l’indicatore della taratura e quello d’uso",
  "governance.omitted.6.appliesWhen":
    "uso in condizioni dinamiche (risposta in frequenza)",
  "governance.omitted.6.ref": "cg-04 v3.0 (forza dinamica)",
  "governance.omitted.6.component":
    "Natura dinamica della forza misurata: richiede un’analisi di misura dinamica (non trattata in dettaglio nella cg-04)",
  "governance.omitted.7.appliesWhen":
    "uso in un ambiente soggetto a interferenze elettromagnetiche rilevanti",
  "governance.omitted.7.ref": "cg-04 v3.0 (effetti elettromagnetici)",
  "governance.omitted.7.component":
    "Effetti elettromagnetici (EMC): possono influire in modo significativo sulla misura",
  "governance.workedExample.source":
    "Ricalcolato in modo indipendente: packages/method-templates/reference/independent-reference.py (frazioni esatte e mpmath, senza codice del prodotto) a partire dalle formule e dagli input dell’esempio; il test confronta con esso ogni numero dichiarato",
};
