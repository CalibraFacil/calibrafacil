import type { TemplateTranslation } from "../../types";

export const it: TemplateTranslation = {
  name: "Taratura di multimetri (tensione continua) mediante l’errore di indicazione",
  description:
    "Taratura di multimetri digitali in tensione continua (DC) per confronto diretto dell’indicazione con una sorgente/un calibratore di riferimento. Errore di indicazione E = lettura media − valore applicato (EA-4/02, eq. S9.1); incertezza come somma quadratica di ripetibilità/instabilità a breve termine (categoria A), risoluzione (rettangolare, ½·risoluzione/√3, EA-4/02) e campione (U estesa del certificato divisa per il k dello stesso certificato, EA-4/02). Il fattore di copertura k deriva dalla distribuzione t di Student con i gradi di libertà effettivi (Welch–Satterthwaite) per circa il 95,45 %, come raccomanda la cg-15 v3.0: con 3 letture la ripetibilità è una valutazione di categoria A basata su meno di dieci osservazioni, e un k = 2 fisso può dare una probabilità di copertura inferiore al 95 % (EA-4/02). Solo DC; AC rinviata. Bozza in attesa di riesame metrologico.",
  "field.pontos_tensao.label": "Punti di taratura in tensione continua",
  "field.pontos_tensao.column.valor_referencia.label":
    "Tensione di riferimento applicata (valore convenzionale)",
  "field.pontos_tensao.column.incerteza_referencia.label":
    "Incertezza estesa del campione (U)",
  "field.pontos_tensao.column.k_referencia.label":
    "Fattore k del certificato del campione",
  "field.pontos_tensao.column.resolucao.label": "Risoluzione dello strumento",
  "field.pontos_tensao.column.leitura_1.label": "Lettura 1",
  "field.pontos_tensao.column.leitura_2.label": "Lettura 2",
  "field.pontos_tensao.column.leitura_3.label": "Lettura 3",
  "model.erro_tensao.label": "Errore di indicazione (E)",
  "model.erro_tensao.quantity.V_i.label": "Indicazione media del multimetro",
  "model.erro_tensao.quantity.V_S.label": "Tensione applicata dal campione",
  "model.erro_tensao.quantity.dV_res.label": "Risoluzione del multimetro",
  "certificate.section.0.title": "METODO",
  "certificate.section.0.paragraph.0":
    "La taratura è eseguita per confronto diretto tra la tensione continua di riferimento applicata (sorgente/calibratore) e l’indicazione del multimetro. L’errore di indicazione è E = lettura media − valore applicato (EA-4/02 §S9.3, eq. S9.1).",
  "certificate.section.1.title": "CONVENZIONI",
  "certificate.section.1.item.0.term": "VC",
  "certificate.section.1.item.0.definition":
    "Valore convenzionale della tensione di riferimento applicata.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Errore di indicazione (indicazione − VC).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Incertezza estesa (U = k·u_c), con k indicato insieme al risultato.",
  "certificate.section.2.title": "INCERTEZZA DI MISURA",
  "certificate.section.2.paragraph.0":
    "L’incertezza tipo composta è stata determinata secondo EA-4/02, come somma quadratica dei contributi di ripetibilità/instabilità a breve termine, risoluzione (componente rettangolare di semiampiezza ½·risoluzione, EA-4/02 §S9.7) e campione di riferimento (EA-4/02 §S9.6); i tre contributi riportati seguono la cg-15 v3.0 §5.2.3.1.",
  "certificate.section.2.paragraph.1":
    "Il fattore di copertura k è quello della distribuzione t di Student con i gradi di libertà effettivi ν(eff) dell’incertezza tipo composta (formula di Welch–Satterthwaite, EA-4/02 Allegato E), per una probabilità di copertura di circa il 95 %, come raccomanda la cg-15 v3.0 §5.2.3.4 (Nota). Con 3 letture, la ripetibilità è una valutazione di categoria A basata su meno di dieci osservazioni, e il criterio di affidabilità della EA-4/02 §5.3 per k = 2 non è soddisfatto: quando la ripetibilità pesa nel bilancio, k = 2 darebbe una probabilità di copertura inferiore al 95 % (EA-4/02 §5.4).",
  "certificate.section.2.paragraph.2":
    "Quando domina la risoluzione (gli altri contributi sommano al massimo 0,3 volte quello), la distribuzione risultante è essenzialmente rettangolare e il metodo dei gradi di libertà effettivi non è applicabile (EA-4/02 §S9.11 e §S9.14): k è allora quello della distribuzione rettangolare, 1,65 al 95 % (EA-4/02 §S9.12), e la dichiarazione d’incertezza indica che proviene da quella distribuzione. Il metodo prende il fattore della distribuzione solo quando l’intervallo che esso dà copre la probabilità dichiarata entro 0,5 punti percentuali (per un contributo rettangolare al 95,45 %, quando gli altri sommano al massimo 0,114 di esso); altrimenti mantiene il fattore di Student, e il certificato dice che l’intervallo copre più della probabilità dichiarata.",
  "certificate.section.2.paragraph.3":
    "Si applica solo alla tensione continua; AC rinviata. I contributi situazionali (deriva, offset/non linearità/guadagno, temperatura ambiente e tensione di rete del calibratore: EA-4/02 §S9.8; f.e.m. termica: cg-15 v3.0 §3.4.2.1) sono inclusi dal laboratorio quando applicabili (vedi l’elenco “Componenti omessi” del metodo).",
  "certificate.section.3.item.0":
    "I risultati si riferiscono esclusivamente allo strumento tarato, al momento della taratura (cg-15 v3.0 §5.2.4.1).",
  "certificate.section.3.item.1":
    "Il presente certificato non ha validità ai fini della metrologia legale.",
  "scenario.ponto_10V.label":
    "Punto da 10 V DC, U_campione 5 mV (k=2), risoluzione 1 mV",
  "scenario.ponto_10V_repeti_domina.label":
    "Punto da 10 V DC con la ripetibilità dominante: U_campione 0,2 mV (k=2), risoluzione 0,01 mV",
  "governance.summary":
    "Taratura di un multimetro digitale in tensione continua per errore di indicazione. BOZZA in attesa di riesame metrologico: somma quadratica (RSS) di ripetibilità/instabilità (categoria A), risoluzione (rettangolare ½·risoluzione/√3, EA-4/02) e campione (U del certificato ÷ il k dello stesso certificato, EA-4/02). Il fattore k deriva dalla distribuzione t con i gradi di libertà effettivi (Welch–Satterthwaite), come raccomanda la cg-15 v3.0: con 3 letture, un k = 2 fisso può sottostimare U quando la ripetibilità pesa.",
  "governance.measurand":
    "E = lettura media − valore applicato (EA-4/02, eq. S9.1)",
  "governance.source.0.section":
    "NOTA sulla risoluzione del DMM e sul fattore di copertura",
  "governance.source.0.title": "EURAMET cg-15",
  "governance.source.0.edition": "v3.0 (02/2015)",
  "governance.source.1.section": "Supplemento 2",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "EA-4/02 M:2022 eq. (S9.1)",
  "governance.conformance.0.note":
    "Il modello dell’errore di indicazione E = lettura − valore applicato segue l’eq. (S9.1): E_X = Vi_X − V_S (+ correzioni). La cg-15 riporta solo le intestazioni delle colonne del certificato, non il modello.",
  "governance.conformance.1.ref": "cg-15 (componenti dell’incertezza)",
  "governance.conformance.1.note":
    "L’incertezza riportata tiene conto della risoluzione e dell’instabilità a breve termine dello strumento, in somma quadratica con la componente del campione (taratura). Sono le tre componenti modellate qui.",
  "governance.conformance.2.ref": "EA-4/02 M:2022 (risoluzione)",
  "governance.conformance.2.note":
    "La correzione per la risoluzione ha limiti di ½ della cifra meno significativa (½·risoluzione) ⇒ componente RETTANGOLARE u = (risoluzione/2)/√3. (La NOTA della cg-15 riguarda il fattore di copertura, non il divisore della risoluzione.)",
  "governance.conformance.3.ref": "EA-4/02 M:2022 (incertezza del calibratore)",
  "governance.conformance.3.note":
    "Il certificato del calibratore dichiara il PROPRIO fattore di copertura (k=2 nell’esempio di EA-4/02). Per questo u_referencia = incerteza_referencia / k_referencia: k è indicato, non fissato a 2.",
  "governance.conformance.4.ref": "cg-15 + EA-4/02 (fattore k)",
  "governance.conformance.4.note":
    "La cg-15 v3.0 colloca il fattore al 95 % tra 1,65 (domina la componente rettangolare) e 2 (domina la componente normale), afferma che non esiste una formula chiusa per k e RACCOMANDA di scegliere k dalla distribuzione t con i gradi di libertà effettivi ν_eff. La EA-4/02 ammette un k = 2 fisso solo quando nessun contributo deriva da una valutazione di categoria A basata su meno di dieci osservazioni; qui le letture sono 3. Da qui k = t(ν_eff) con Welch–Satterthwaite, la stessa strada di forza/frequenza/pesatura.",
  "governance.conformance.5.ref": "cg-15 (dichiarazione dell’incertezza)",
  "governance.conformance.5.note":
    "Dichiarazione standard dell’incertezza estesa: U è l’incertezza tipo moltiplicata per il fattore di copertura k, in modo che la probabilità di copertura corrisponda a circa il 95 %.",
  "governance.conformance.6.ref":
    "EA-4/02 e NIT-DICLA-021 (gradi di libertà di k)",
  "governance.conformance.6.note":
    "Regola dichiarata per i gradi di libertà del fattore di copertura: troncata. Il fattore k della distribuzione t è preso ai gradi di libertà effettivi troncati all’intero immediatamente inferiore, come prescrivono la EA-4/02 e la NIT-DICLA-021 per la lettura della loro tabella dei fattori di copertura e come ammette la GUM; il certificato stampa quell’intero. Questo metodo è scritto per laboratori accreditati secondo le regole dell’EA o della Cgcre; al di fuori di esse, la GUM ammette anche la regola frazionaria, che il laboratorio può dichiarare nel metodo.",
  "governance.conformance.7.ref":
    "EA-4/02 e EURAMET cg-18 (contributo dominante)",
  "governance.conformance.7.note":
    "Scelta dichiarata quando domina un contributo rettangolare, triangolare o a U (gli altri sommano al massimo 0,3 volte quello): il fattore di quella distribuzione. L’uscita ha allora essenzialmente la distribuzione di quel contributo e il metodo dei gradi di libertà effettivi non è applicabile; k è il fattore della distribuzione per la probabilità dichiarata (1,65 per quella rettangolare al 95 %), e il certificato indica da quale distribuzione proviene. Il motore individua il contributo dominante; la schermata di revisione lo mostra. Il metodo prende il fattore della distribuzione solo quando l’intervallo che esso dà copre la probabilità dichiarata entro 0,5 punti percentuali (per un contributo rettangolare al 95,45 %, quando gli altri sommano al massimo 0,114 di esso); altrimenti mantiene il fattore di Student, e il certificato dice che l’intervallo copre più della probabilità dichiarata.",
  "governance.verificar.0.ref": "cg-15 Tabelle 1–2",
  "governance.verificar.0.item":
    "CAMPO DI APPLICAZIONE: solo tensione continua (la cg-15 copre anche corrente continua, resistenza e tensione/corrente alternata: Tabelle 1–2). AC RINVIATA alla v1. Corrente continua e resistenza usano lo stesso modello di errore di indicazione + RSS con le proprie unità (modelli separati, da aggiungere dopo il riesame).",
  "governance.verificar.1.ref": "EA-4/02 M:2022 (incertezza del calibratore)",
  "governance.verificar.1.item":
    "L’incertezza ESTESA U del certificato del calibratore (incerteza_referencia) è compilata automaticamente dal campione di riferimento selezionato (modificabile) e ricondotta più sotto a incertezza tipo con il k dello stesso certificato; confrontala con il certificato.",
  "governance.verificar.2.ref": "cg-15 (instabilità a breve termine)",
  "governance.verificar.2.item":
    "3 letture ripetute; media aritmetica. La cg-15 tratta l’instabilità a breve termine della lettura come componente del bilancio.",
  "governance.verificar.3.item":
    "n=3 fisso per corrispondere alle 3 colonne di lettura.",
  "governance.verificar.4.item":
    "Incertezza tipo della MEDIA = s/√n (n=3). Se il risultato riportato si riferisce a una lettura singola, EA-4/02 userebbe direttamente s.",
  "governance.verificar.5.ref": "EA-4/02 M:2022 (campione di riferimento)",
  "governance.verificar.5.item":
    "Il valore convenzionale, l’incertezza estesa U e il fattore k del calibratore/campione di riferimento sono compilati automaticamente dal campione di riferimento selezionato (modificabili); confrontali con il certificato del calibratore prima dell’emissione.",
  "governance.verificar.6.ref":
    "EA-4/02 M:2022 + cg-15 (contributi situazionali)",
  "governance.verificar.6.item":
    "Aggiungi le componenti situazionali quando la configurazione di misura lo richiede: le correzioni del calibratore di EA-4/02 (deriva dall’ultima taratura, offset/non linearità/guadagno, temperatura ambiente, tensione di rete, effetto di carico dell’ingresso) e la f.e.m. termica (zero non annullato, cg-15). Non modellate: vedi Componenti omessi.",
  "governance.verificar.7.ref": "cg-15 + EA-4/02 (fattore k)",
  "governance.verificar.7.item":
    "DECISIONE motivata (non un punto aperto): k deriva dalla distribuzione t con ν_eff, come raccomanda la cg-15 v3.0, tranne quando domina la risoluzione (gli altri contributi sommano al massimo 0,3 volte quello): l’uscita è allora essenzialmente rettangolare, il metodo dei gradi di libertà effettivi non è applicabile e k è quello della distribuzione rettangolare, 1,65 al 95 %, come fa la EA-4/02 nell’esempio a 100 V. Il motore individua quel caso e la schermata di revisione lo mostra. Il metodo prende il fattore della distribuzione solo quando l’intervallo che esso dà copre la probabilità dichiarata entro 0,5 punti percentuali (per un contributo rettangolare al 95,45 %, quando gli altri sommano al massimo 0,114 di esso); altrimenti mantiene il fattore di Student, e il certificato dice che l’intervallo copre più della probabilità dichiarata.",
  "governance.omitted.0.appliesWhen":
    "calibratore fuori dall’intervallo di taratura o con uno storico di deriva rilevante",
  "governance.omitted.0.ref": "EA-4/02 M:2022 (deriva del calibratore)",
  "governance.omitted.0.component":
    "Deriva del calibratore dall’ultima taratura: componente rettangolare della correzione δV_S (non modellata; il valore è un dato di ingresso del laboratorio).",
  "governance.omitted.1.appliesWhen":
    "uso al di fuori delle condizioni della specifica di accuratezza del calibratore, o punto lontano dai punti di regolazione",
  "governance.omitted.1.ref":
    "EA-4/02 M:2022 (offset, non linearità e guadagno)",
  "governance.omitted.1.component":
    "Effetto di offset, non linearità e differenze di guadagno del calibratore: componente rettangolare della correzione δV_S.",
  "governance.omitted.2.appliesWhen":
    "temperatura ambiente fuori dall’intervallo della specifica del calibratore (p. es. da 18 °C a 23 °C)",
  "governance.omitted.2.ref": "EA-4/02 M:2022 (temperatura ambiente)",
  "governance.omitted.2.component":
    "Scostamento della temperatura ambiente fuori dall’intervallo specificato del calibratore: componente rettangolare della correzione δV_S.",
  "governance.omitted.3.appliesWhen":
    "tensione di rete fuori dall’intervallo della specifica del calibratore (p. es. da 210 V a 250 V)",
  "governance.omitted.3.ref": "EA-4/02 M:2022 (tensione di rete)",
  "governance.omitted.3.component":
    "Scostamento della tensione di rete che alimenta il calibratore fuori dall’intervallo specificato: componente rettangolare della correzione δV_S.",
  "governance.omitted.4.appliesWhen":
    "resistenza di carico ai morsetti del calibratore inferiore al minimo specificato (p. es. < 100 kΩ)",
  "governance.omitted.4.ref":
    "EA-4/02 M:2022 (effetto di carico dell’ingresso)",
  "governance.omitted.4.component":
    "Effetto di carico dovuto alla resistenza d’ingresso finita del DMM: componente della correzione δV_S.",
  "governance.omitted.5.appliesWhen": "zero non annullato secondo la cg-15",
  "governance.omitted.5.ref": "cg-15 (f.e.m. termica)",
  "governance.omitted.5.component":
    "Forza elettromotrice (f.e.m.) termica: zero non annullato.",
  "governance.omitted.6.appliesWhen":
    "taratura in corrente/tensione alternata (AC)",
  "governance.omitted.6.ref": "cg-15 Tabelle 1–2",
  "governance.omitted.6.component":
    "Tensione/corrente alternata, reattanza e fase: metodo solo DC; AC rinviata alla v1.",
  "governance.workedExample.source":
    "Ricalcolato in modo indipendente: packages/method-templates/reference/independent-reference.py (frazioni esatte e mpmath, senza codice del prodotto) a partire dalle formule e dagli input dell’esempio; il test confronta con esso ogni numero dichiarato",
};
