import type { TemplateTranslation } from "../../types";

export const it: TemplateTranslation = {
  name: "Taratura di multimetri (tensione continua) mediante l’errore di indicazione",
  description:
    "Taratura di multimetri digitali in tensione continua (DC) per confronto diretto dell’indicazione con una sorgente/un calibratore di riferimento. Errore di indicazione E = lettura media − valore applicato (EA-4/02, eq. S9.1); incertezza come somma quadratica di ripetibilità/instabilità a breve termine (categoria A), risoluzione (rettangolare, ½·risoluzione/√3, EA-4/02) e campione (U estesa del certificato divisa per il k dello stesso certificato, EA-4/02). Per un DMM a bassa risoluzione il bilancio è dominato dalla risoluzione (essenzialmente rettangolare): il metodo dei gradi di libertà effettivi dell’Allegato E NON si applica (EA-4/02) e si adotta il fattore k=2 raccomandato dalla cg-15. Solo DC; AC rinviata. Bozza in attesa di riesame metrologico.",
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
  "formula.media.label": "Indicazione media",
  "formula.erro.label": "Errore di indicazione (E)",
  "formula.desvio_padrao.label": "Scarto tipo sperimentale",
  "formula.u_repetibilidade.label": "Incertezza di ripetibilità (categoria A)",
  "formula.u_resolucao.label": "Incertezza della risoluzione",
  "formula.u_referencia.label": "Incertezza del campione di riferimento",
  "formula.u_combinada.label": "Incertezza tipo composta",
  "formula.u_expandida.label": "Incertezza estesa (U)",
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
    "Incertezza estesa (U = k·u_c), con k = 2.",
  "certificate.section.2.title": "INCERTEZZA DI MISURA",
  "certificate.section.2.paragraph.0":
    "L’incertezza tipo composta è stata determinata secondo EA-4/02, come somma quadratica dei contributi di ripetibilità/instabilità a breve termine, risoluzione (componente rettangolare di semiampiezza ½·risoluzione, EA-4/02 §S9.7) e campione di riferimento (EA-4/02 §S9.6); i tre contributi riportati seguono la cg-15 §5.1.5.1.",
  "certificate.section.2.paragraph.1":
    "Per un multimetro a bassa risoluzione il bilancio è dominato dalla risoluzione e la distribuzione risultante è essenzialmente rettangolare. In questo caso il metodo dei gradi di libertà effettivi dell’Allegato E di EA-4/02 non si applica (EA-4/02 §S9.11). L’incertezza estesa è dichiarata come l’incertezza tipo moltiplicata per un fattore di copertura k = 2, corrispondente a una probabilità di copertura di almeno il 95 %: il fattore raccomandato in generale dalla cg-15 §5.1.5.4, che colloca k tra 1,65 (quando prevale la componente rettangolare) e 2 (quando prevale la componente normale) e indica che non esiste una formula chiusa per k.",
  "certificate.section.2.paragraph.2":
    "Nota: per l’esempio specifico a 100 V di EA-4/02 §S9.12, dominato dalla risoluzione, la guida riporta k = 1,65 (distribuzione rettangolare). Questo metodo adotta k = 2 secondo la raccomandazione generale della cg-15 §5.1.5.4: punto che il metrologo deve confermare per ciascun campo di utilizzo.",
  "certificate.section.2.paragraph.3":
    "Si applica solo alla tensione continua; AC rinviata. I contributi situazionali (deriva, offset/non linearità/guadagno, temperatura ambiente e tensione di rete del calibratore: EA-4/02 §S9.8; f.e.m. termica: cg-15 §3.4.6.1) sono inclusi dal laboratorio quando applicabili (vedi l’elenco “Componenti omessi” del metodo).",
  "certificate.section.3.item.0":
    "I risultati si riferiscono esclusivamente allo strumento tarato, al momento della taratura (cg-15 §5.1.6.1).",
  "certificate.section.3.item.1":
    "Il presente certificato non ha validità ai fini della metrologia legale.",
  "scenario.ponto_10V.label":
    "Punto da 10 V DC, U_campione 5 mV (k=2), risoluzione 1 mV",
  "governance.summary":
    "Taratura di multimetri digitali in tensione continua mediante l’errore di indicazione. BOZZA in attesa di riesame metrologico: somma in quadratura (RSS) di ripetibilità/instabilità (categoria A), risoluzione (rettangolare ½·risoluzione/√3, EA-4/02) e campione (U del certificato ÷ il k dello stesso certificato, EA-4/02). Poiché il bilancio è dominato dalla risoluzione (essenzialmente rettangolare), l’Allegato E di EA-4/02 non si applica e si adotta il fattore k=2 raccomandato dalla cg-15.",
  "governance.measurand":
    "E = lettura media − valore applicato (EA-4/02, eq. S9.1)",
  "governance.source.0.section":
    "NOTA sul fattore k per DMM a bassa risoluzione",
  "governance.source.0.title": "EURAMET cg-15",
  "governance.source.0.edition": "v2.0 (03/2011)",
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
    "Per un DMM a bassa risoluzione il bilancio è dominato dalla risoluzione: la distribuzione risultante è essenzialmente rettangolare, quindi il metodo dei gradi di libertà effettivi dell’Allegato E NON si applica (EA-4/02). La cg-15 colloca il fattore per il 95 % tra 1,65 (prevale la componente rettangolare) e 2 (prevale la componente normale), afferma che non esiste una formula chiusa per k e RACCOMANDA k=2 in generale. Da qui U = 2·u_c: decisione citata, non il percorso dell’Appendice E usato per forza/frequenza/pesatura.",
  "governance.conformance.5.ref": "cg-15 (dichiarazione dell’incertezza)",
  "governance.conformance.5.note":
    "Formula standard di dichiarazione dell’incertezza estesa: U è l’incertezza tipo moltiplicata per k = 2 (≈95 %).",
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
    "DECISIONE citata (non un punto aperto): per un DMM a bassa risoluzione il bilancio è dominato dalla risoluzione (essenzialmente rettangolare); l’Allegato E di EA-4/02 non si applica e la cg-15 raccomanda k=2 in generale. Per l’esempio a 100 V EA-4/02 riporta k=1,65 (puramente rettangolare); conferma per ciascun campo di utilizzo che la componente di risoluzione prevalga davvero prima di fissare k=2.",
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
