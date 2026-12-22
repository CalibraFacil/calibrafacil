import type { TemplateTranslation } from "../../types";

export const it: TemplateTranslation = {
  name: "Taratura di tachimetri mediante l’errore di indicazione",
  description:
    "Taratura di tachimetri per confronto diretto della velocità di rotazione indicata con un riferimento (rpm). Errore di indicazione E = lettura media − valore di riferimento; incertezza estesa che combina in somma quadratica ripetibilità (categoria A), risoluzione dello strumento, il contributo del campione (U del certificato ÷ il k dello stesso certificato), deriva/invecchiamento del campione e risoluzione di lettura del campione (EA-4/02). Fattore di copertura k mediante Welch–Satterthwaite + t di Student al 95,45 % (EA-4/02 Appendice E). Non esiste una guida di settore dedicata a frequenza/velocità di rotazione: solo la EA-4/02 generica. Bozza in attesa di riesame metrologico.",
  "field.pontos_rotacao.label": "Punti di taratura in velocità di rotazione",
  "field.pontos_rotacao.column.valor_referencia.label":
    "Velocità di rotazione di riferimento (valore convenzionale)",
  "field.pontos_rotacao.column.incerteza_referencia.label":
    "Incertezza estesa del campione (U)",
  "field.pontos_rotacao.column.k_referencia.label":
    "Fattore k del certificato del campione",
  "field.pontos_rotacao.column.resolucao.label": "Risoluzione dello strumento",
  "field.pontos_rotacao.column.deriva_padrao.label":
    "Limite di deriva/invecchiamento del campione (± variazione massima)",
  "field.pontos_rotacao.column.u_resolucao_referencia.label":
    "Incertezza della risoluzione di lettura del campione",
  "field.pontos_rotacao.column.leitura_1.label": "Lettura 1",
  "field.pontos_rotacao.column.leitura_2.label": "Lettura 2",
  "field.pontos_rotacao.column.leitura_3.label": "Lettura 3",
  "model.erro_rotacao.label": "Errore di indicazione (E)",
  "model.erro_rotacao.quantity.n_i.label": "Indicazione media del tachimetro",
  "model.erro_rotacao.quantity.n_ref.label":
    "Velocità di rotazione di riferimento",
  "model.erro_rotacao.quantity.dn_res.label": "Risoluzione del tachimetro",
  "model.erro_rotacao.quantity.dn_deriva.label":
    "Deriva e invecchiamento del campione di riferimento",
  "model.erro_rotacao.quantity.dn_res_ref.label":
    "Risoluzione di lettura del campione di riferimento",
  "certificate.section.0.title": "METODO",
  "certificate.section.0.paragraph.0":
    "La taratura è eseguita per confronto diretto tra la velocità di rotazione di riferimento e l’indicazione del tachimetro. L’errore di indicazione è E = indicazione media − valore di riferimento.",
  "certificate.section.1.title": "CONVENZIONI",
  "certificate.section.1.item.0.term": "VC",
  "certificate.section.1.item.0.definition":
    "Valore convenzionale della velocità di rotazione di riferimento.",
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
    "L’incertezza tipo composta è stata determinata secondo EA-4/02 (§4.1), combinando in somma quadratica i contributi di ripetibilità (categoria A), risoluzione dello strumento, campione di riferimento, deriva/invecchiamento del campione e risoluzione di lettura del campione.",
  "certificate.section.2.paragraph.1":
    "L’incertezza estesa è U = k·u_c, con il fattore di copertura k determinato a partire dai gradi di libertà effettivi (Welch–Satterthwaite) e dalla distribuzione t di Student per una probabilità di copertura di circa il 95,45 % (EA-4/02 Appendice E). Poiché la prova usa 3 letture (meno di 10 osservazioni), un k = 2 fisso non è applicabile (EA-4/02 §5.3): k tende a 2 quando prevalgono i termini di categoria B e aumenta quando prevale la ripetibilità. Quando domina un contributo rettangolare (gli altri sommano al massimo 0,3 volte quello), k è il fattore della distribuzione rettangolare, 1,65 al 95 % (EA-4/02 §S9.14). Il metodo prende il fattore della distribuzione solo quando l’intervallo che esso dà copre la probabilità dichiarata entro 0,5 punti percentuali (per un contributo rettangolare al 95,45 %, quando gli altri sommano al massimo 0,114 di esso); altrimenti mantiene il fattore di Student, e il certificato dice che l’intervallo copre più della probabilità dichiarata.",
  "certificate.section.2.paragraph.2":
    "Riferibilità: la velocità di rotazione di riferimento è riferibile al SI (secondo / hertz) attraverso la catena di taratura del campione di riferimento dichiarata nel suo certificato; questo metodo non aggiunge un proprio campione di tempo/frequenza. Non esiste una guida di settore dedicata a velocità di rotazione/frequenza: si applica la EA-4/02 generica, che può richiedere un’integrazione specifica del settore (§1.1).",
  "certificate.section.2.paragraph.3":
    "I contributi di settore non modellati (riproducibilità tra montaggi/angoli, base dei tempi/tempo di gate, quantizzazione dello stroboscopio per rilevamento ottico vs. a contatto) sono inclusi dal laboratorio quando applicabili: vedi l’elenco “Componenti omessi” del metodo, che indica dove e quando si applica ciascuno.",
  "certificate.section.3.item.0":
    "I risultati si riferiscono esclusivamente allo strumento tarato, al momento della taratura.",
  "certificate.section.3.item.1":
    "Il presente certificato non ha validità ai fini della metrologia legale.",
  "scenario.ponto_1500rpm.label":
    "Punto da 1500 rpm, U_campione 1,0 rpm (k=2), risoluzione 1 rpm",
  "scenario.ponto_1500rpm_repeti_domina.label":
    "Punto da 1500 rpm con U_campione 0,02 rpm: prevale la ripetibilità",
  "governance.summary":
    "Taratura di tachimetri mediante l’errore di indicazione (rpm) per confronto diretto con una velocità di rotazione di riferimento. BOZZA in attesa di riesame metrologico: modella ripetibilità, risoluzione, campione di riferimento, deriva/invecchiamento del campione e risoluzione di lettura del campione; i contributi di settore (riproducibilità, base dei tempi, quantizzazione dello stroboscopio) sono situazionali (vedi Componenti omessi). Non esiste una guida di settore dedicata: solo la EA-4/02 generica.",
  "governance.measurand": "E = lettura media − valore di riferimento (rpm)",
  "governance.source.0.section": "Appendice E (eq. E.1 + Tabella E.1)",
  "governance.source.0.title": "EA-4/02",
  "governance.source.0.edition": "M:2022",
  "governance.conformance.0.ref": "EA-4/02 M:2022 (somma quadratica)",
  "governance.conformance.0.note":
    "I contributi sono sommati in quadratura (RSS) e l’incertezza estesa è U = k·u_c. Questo modello somma in questa forma ripetibilità, risoluzione, campione di riferimento, deriva/invecchiamento del campione e risoluzione di lettura del campione; k è calcolato, non fissato a 2.",
  "governance.conformance.1.ref": "EA-4/02 M:2022 (incertezza del campione)",
  "governance.conformance.1.note":
    "Il contributo del campione di riferimento adotta l’incertezza tipo COSÌ COME RISULTA dal certificato: l’incertezza estesa del certificato divisa per il fattore k DI QUEL certificato. Per questo u_referencia = incerteza_referencia / k_referencia (k è indicato, non presunto).",
  "governance.conformance.2.ref": "EA-4/02 M:2022 (risoluzione)",
  "governance.conformance.2.note":
    "La risoluzione dello strumento è trattata come distribuzione rettangolare di semiampiezza risoluzione/2, divisa per √3. Per questo u_resolucao = (resolucao/2)/√3.",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Appendice E",
  "governance.conformance.3.note":
    "Un k = 2 fisso richiede che nessun termine di categoria A derivi da meno di dieci osservazioni. Poiché la prova usa 3 letture (ν = n−1 = 2), k si ottiene da ν_eff di Welch–Satterthwaite (eq. E.1) e dalla t di Student al 95,45 % (Tabella E.1); i termini di categoria B hanno ν=∞.",
  "governance.conformance.4.ref": "EA-4/02 M:2022 (riferibilità)",
  "governance.conformance.4.note":
    "La velocità di rotazione di riferimento è riferibile al SI (secondo / hertz) attraverso la catena di taratura del campione, dichiarata nel certificato del campione; questo metodo non aggiunge un proprio campione di tempo/frequenza. Non esiste una guida di settore dedicata a velocità di rotazione/frequenza: si applica la EA-4/02 generica, che può richiedere un’integrazione specifica del settore.",
  "governance.conformance.5.ref":
    "EA-4/02 e NIT-DICLA-021 (gradi di libertà di k)",
  "governance.conformance.5.note":
    "Regola dichiarata per i gradi di libertà del fattore di copertura: troncata. Il fattore k della distribuzione t è preso ai gradi di libertà effettivi troncati all’intero immediatamente inferiore, come prescrivono la EA-4/02 e la NIT-DICLA-021 per la lettura della loro tabella dei fattori di copertura e come ammette la GUM; il certificato stampa quell’intero. Questo metodo è scritto per laboratori accreditati secondo le regole dell’EA o della Cgcre; al di fuori di esse, la GUM ammette anche la regola frazionaria, che il laboratorio può dichiarare nel metodo.",
  "governance.conformance.6.ref":
    "EA-4/02 e EURAMET cg-18 (contributo dominante)",
  "governance.conformance.6.note":
    "Scelta dichiarata quando domina un contributo rettangolare, triangolare o a U (gli altri sommano al massimo 0,3 volte quello): il fattore di quella distribuzione. L’uscita ha allora essenzialmente la distribuzione di quel contributo e il metodo dei gradi di libertà effettivi non è applicabile; k è il fattore della distribuzione per la probabilità dichiarata (1,65 per quella rettangolare al 95 %), e il certificato indica da quale distribuzione proviene. Il motore individua il contributo dominante; la schermata di revisione lo mostra. Il metodo prende il fattore della distribuzione solo quando l’intervallo che esso dà copre la probabilità dichiarata entro 0,5 punti percentuali (per un contributo rettangolare al 95,45 %, quando gli altri sommano al massimo 0,114 di esso); altrimenti mantiene il fattore di Student, e il certificato dice che l’intervallo copre più della probabilità dichiarata.",
  "governance.verificar.0.ref": "EA-4/02 M:2022 (campione di riferimento)",
  "governance.verificar.0.item":
    "Il valore convenzionale, l’incertezza estesa U e il fattore k del campione di riferimento sono compilati automaticamente dal campione di riferimento selezionato (modificabili); confrontali con il certificato del campione prima dell’emissione.",
  "governance.verificar.1.ref": "EA-4/02 M:2022 (deriva del campione)",
  "governance.verificar.1.item":
    "Il limite di deriva/invecchiamento del campione di riferimento (deriva_padrao), la massima variazione ± attesa tra due tarature, entra come rettangolare, u = limite/√3; è compilato automaticamente dal campione di riferimento selezionato quando il campione dichiara un limite di deriva (modificabile); 0 in mancanza di dati storici: confrontalo con il certificato.",
  "governance.verificar.2.ref":
    "EA-4/02 M:2022 (risoluzione di lettura del campione)",
  "governance.verificar.2.item":
    "VALORE da inserire: incertezza tipo della risoluzione di LETTURA del campione (u_resolucao_referencia), quando il riferimento viene LETTO (stroboscopio/contatore) invece di essere un valore convenzionale certificato. Usa 0 quando il riferimento è un set-point certificato; altrimenti inserisci la cifra decimale del tuo campione.",
  "governance.verificar.3.ref": "EA-4/02 M:2022 (ripetibilità)",
  "governance.verificar.3.item":
    "La ripetibilità (categoria A) usa l’incertezza tipo della MEDIA = s/√n (n=3). Se il risultato si applica a una lettura singola anziché alla media, si usa direttamente s: punto di decisione per il riesame.",
  "governance.verificar.4.ref": "EA-4/02 M:2022 (nessuna guida di settore)",
  "governance.verificar.4.item":
    "Non esiste una EURAMET cg specifica per velocità di rotazione/frequenza: solo la EA-4/02 generica. La procedura di taratura, il metodo di rilevamento (ottico vs. a contatto) e la riferibilità al SI (secondo/hertz) devono essere confermati dal metrologo; inserisci il codice effettivo della procedura del laboratorio.",
  "governance.verificar.5.ref": "EA-4/02 M:2022 (contributi di settore)",
  "governance.verificar.5.item":
    "I contributi di settore (riproducibilità tra montaggi/angoli, base dei tempi/tempo di gate, quantizzazione dello stroboscopio) NON sono nel modello; aggiungili quando l’uso rientra nel caso indicato in Componenti omessi.",
  "governance.omitted.0.appliesWhen":
    "uso con montaggio/angolo di lettura diversi da quelli della taratura; aggiungi la componente ripetendo le serie in posizioni diverse",
  "governance.omitted.0.ref": "EA-4/02 M:2022 (riproducibilità di montaggio)",
  "governance.omitted.0.component":
    "Riproducibilità tra montaggi/angoli di rilevamento: variazione nel riposizionare il sensore sull’albero tra una serie e l’altra",
  "governance.omitted.1.appliesWhen":
    "lettura per conteggio di impulsi con finestra temporale breve, in cui la quantizzazione della base dei tempi è rilevante rispetto alla risoluzione",
  "governance.omitted.1.ref": "EA-4/02 M:2022 (base dei tempi)",
  "governance.omitted.1.component":
    "Base dei tempi / tempo di gate: finestra di conteggio del frequenzimetro del campione o dello strumento",
  "governance.omitted.2.appliesWhen":
    "rilevamento ottico con stroboscopio (anziché sensore a contatto); aggiungi il passo di scansione come rettangolare",
  "governance.omitted.2.ref": "EA-4/02 M:2022 (stroboscopio)",
  "governance.omitted.2.component":
    "Quantizzazione dello stroboscopio: passo di scansione in frequenza nel rilevamento ottico con stroboscopio",
  "governance.workedExample.source":
    "Ricalcolato in modo indipendente: packages/method-templates/reference/independent-reference.py (frazioni esatte e mpmath, senza codice del prodotto) a partire dalle formule e dagli input dell’esempio; il test confronta con esso ogni numero dichiarato",
};
