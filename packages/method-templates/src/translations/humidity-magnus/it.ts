import type { TemplateTranslation } from "../../types";

export const it: TemplateTranslation = {
  name: "Taratura di termoigrometri (UR) mediante l’errore di indicazione",
  description:
    "Taratura di termoigrometri in umidità relativa per confronto con un riferimento di temperatura di rugiada. L’UR di riferimento è calcolata come UR = 100·e_w(t_d)/e_w(t) con la formula di Magnus (WMO CIMO Allegato 4.B, sull’acqua, valida da −45 a 60 °C); l’errore di indicazione è E = UR indicata − UR di riferimento. L’incertezza tipo composta è propagata dal motore GUM attraverso i termini exp() (EA-4/02) e include un termine di approssimazione della formula di Magnus stessa (limite di scostamento rettangolare). Il fattore di copertura è k = 2: poiché tutti i dati di ingresso sono di categoria B, ν_eff = ∞ (EA-4/02 Appendice E) e la Tabella E.1 dà k = 2,00. Bozza in attesa di riesame metrologico.",
  "field.pontos_umidade.label": "Punti di taratura in umidità",
  "field.pontos_umidade.column.temperatura.label": "Temperatura dell’aria (t)",
  "field.pontos_umidade.column.ponto_orvalho.label":
    "Temperatura di rugiada di riferimento (t_d)",
  "field.pontos_umidade.column.leitura_ur.label": "Umidità relativa indicata",
  "formula.es_t.label":
    "Pressione di vapore saturo alla temperatura dell’aria (e_w(t))",
  "formula.es_td.label":
    "Pressione di vapore alla temperatura di rugiada (e_w(t_d))",
  "formula.ur_referencia.label": "UR di riferimento",
  "model.erro_ur.label": "Errore di indicazione di UR (E)",
  "certificate.section.0.title": "METODO",
  "certificate.section.0.paragraph.0":
    "L’UR di riferimento è calcolata dalla temperatura di rugiada e dalla temperatura dell’aria con la formula di Magnus (WMO CIMO Allegato 4.B): UR = 100·e_w(t_d)/e_w(t), con e_w(T) = 6,112·exp(17,62·T/(243,12+T)) hPa. L’errore di indicazione è E = UR indicata − UR di riferimento. La formula sull’acqua è valida da −45 a 60 °C (WMO Allegato 4.B); al di sotto di 0 °C si applica il set di coefficienti sul ghiaccio, fuori dal campo di applicazione di questo metodo.",
  "certificate.section.1.title": "CONVENZIONI",
  "certificate.section.1.item.0.term": "e_w",
  "certificate.section.1.item.0.definition":
    "Pressione di vapore saturo sull’acqua (Magnus, WMO Allegato 4.B, valida da −45 a 60 °C).",
  "certificate.section.1.item.1.term": "t_d",
  "certificate.section.1.item.1.definition":
    "Temperatura di rugiada di riferimento.",
  "certificate.section.1.item.2.term": "E",
  "certificate.section.1.item.2.definition":
    "Errore di indicazione di UR (indicata − riferimento).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Incertezza estesa (U = k·u_c, k = 2).",
  "certificate.section.1.item.4.term": "k",
  "certificate.section.1.item.4.definition":
    "Fattore di copertura pari a 2 (tutti i dati di ingresso sono di categoria B, ν_eff = ∞; EA-4/02 §5.1, Appendice E, Tabella E.1).",
  "certificate.section.2.title": "INCERTEZZA DI MISURA",
  "certificate.section.2.paragraph.0":
    "L’incertezza tipo composta è propagata secondo EA-4/02 a partire dalle incertezze dei dati di ingresso (UR indicata, temperatura, temperatura di rugiada) attraverso i termini exp() della formula di Magnus, sommata all’incertezza di approssimazione della formula stessa (limite di scostamento modellato come distribuzione rettangolare).",
  "certificate.section.2.paragraph.1":
    "L’incertezza estesa è U = k·u_c con k = 2. Poiché tutte le grandezze d’ingresso sono di categoria B, i gradi di libertà effettivi sono infiniti (EA-4/02 Appendice E) e la Tabella E.1 fornisce k = 2,00, condizione compatibile con il §5.1 (distribuzione normale e incertezza affidabile).",
  "certificate.section.3.item.0":
    "I risultati si riferiscono esclusivamente allo strumento tarato, al momento della taratura.",
  "certificate.section.3.item.1":
    "Il presente certificato non ha validità ai fini della metrologia legale.",
  "scenario.ponto_23C_orvalho12C.label":
    "Punto: aria 23 °C, rugiada 12 °C, indicato 50,5 %RH (nel dominio, −45…60 °C)",
  "scenario.envelope_90C.label":
    "Caso limite (FUORI DOMINIO −45…60 °C): aria 90 °C, rugiada 85 °C, solo prova numerica del motore",
  "governance.summary":
    "Taratura di termoigrometri (umidità relativa) mediante l’errore di indicazione rispetto a un riferimento di temperatura di rugiada, con la formula di Magnus per la pressione di vapore saturo (valida da −45 a 60 °C sull’acqua). L’incertezza tipo è propagata attraverso i termini exp() del motore GUM (senza coefficienti di sensibilità ricavati a mano) e include un termine di approssimazione della formula stessa. Il fattore k = 2 è DECISO: tutti i dati di ingresso sono di categoria B, quindi ν_eff = ∞ e la Tabella E.1 di EA-4/02 dà k = 2,00. BOZZA in attesa di riesame metrologico.",
  "governance.measurand":
    "E = UR indicata − UR di riferimento; UR_ref = 100·e_w(t_d)/e_w(t) con Magnus (WMO CIMO Allegato 4.B, sull’acqua, da −45 a 60 °C)",
  "governance.source.0.section":
    "Allegato 4.B — pressione di saturazione sull’acqua e_w(t) = 6.112·exp(17.62·t/(243.12 + t)) hPa, valida da −45 a 60 °C; RH = 100·e'_w(p,t_d)/e'_w(p,t)",
  "governance.source.0.title": "WMO No. 8 (Guida CIMO)",
  "governance.source.0.edition": "ed. 2018 (Vol. I)",
  "governance.source.1.section":
    "pagina ufficiale della guida (accesso a volumi/capitoli)",
  "governance.source.1.title": "WMO No. 8 (Guida CIMO) — pagina del programma",
  "governance.source.1.edition": "OMM/CIMO",
  "governance.source.2.section":
    "errore relativo massimo dello 0,597 % del set 6.112/17.62/243.12 sull’acqua (da −40 a 50 °C): fonte del termine di approssimazione, NON della WMO",
  "governance.source.2.title":
    "Alduchov & Eskridge (1996), J. Appl. Meteor. 35:601",
  "governance.source.2.edition": "Tabella III (set SA90)",
  "governance.source.3.section":
    "k=2 per distribuzione normale e affidabile + Appendice E (categoria B ⇒ ν=∞) + Tabella E.1 (ν=∞ ⇒ k=2,00)",
  "governance.source.3.title": "EA-4/02",
  "governance.source.3.edition": "M:2022",
  "governance.conformance.0.ref": "WMO No. 8 Allegato 4.B",
  "governance.conformance.0.note":
    "Modello: UR_ref = 100·e_w(t_d)/e_w(t) (pressione di vapore effettiva alla temperatura di rugiada di riferimento t_d rapportata alla pressione di saturazione alla temperatura dell’aria t); E = UR_ind − UR_ref. Il moltiplicatore 6,112 hPa e il fattore di incremento f(p) si elidono nel rapporto.",
  "governance.conformance.1.ref": "WMO No. 8 Allegato 4.B",
  "governance.conformance.1.note":
    "Dominio di validità: la formula sull’acqua vale da −45 a 60 °C (fase pura). Al di sotto di 0 °C esiste un set distinto sul ghiaccio (6,112·exp(22,46·t/(272,62 + t)), da −65 a 0 °C), non modellato qui.",
  "governance.conformance.2.ref": "Alduchov & Eskridge (1996) Tabella III",
  "governance.conformance.2.note":
    "Il set 6,112/17,62/243,12 è quello di Sonntag-1990 (SA90); il suo errore relativo massimo è 0,597 % tra −40 e 50 °C (caso peggiore vicino a −35 °C). È un LIMITE di scostamento, modellato come semiampiezza rettangolare a = 0,597 % ⇒ u = a/√3 (ν = ∞) sulla UR di riferimento. Questo valore NON compare nell’allegato della WMO.",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Appendice E + Tabella E.1",
  "governance.conformance.3.note":
    "Fattore di copertura DECISO: poiché nessun dato di ingresso è di categoria A con poche osservazioni, EA-4/02 considera la stima sufficientemente affidabile; essendo tutti di categoria B, ν_eff = ∞ (Appendice E) e la Tabella E.1 dà k = 2,00, compatibile con il k = 2 che EA-4/02 ammette per una distribuzione normale e affidabile. Per questo k è fissato a 2 nel modello.",
  "governance.conformance.4.ref": "EA-4/02 M:2022",
  "governance.conformance.4.note":
    "L’incertezza tipo è propagata dai dati di ingresso (UR indicata, temperatura, temperatura di rugiada) attraverso i termini exp() della formula di Magnus, sommata al termine di approssimazione; l’incertezza estesa è U = k·u_c (sensibilità simboliche, senza coefficienti ricavati a mano).",
  "governance.verificar.0.ref": "Alduchov & Eskridge (1996) Tabella III",
  "governance.verificar.0.item":
    "VALORE da confermare: la semiampiezza del termine di approssimazione di Magnus (c_aprox). Predefinito 0,597 % (limite massimo da −40 a 50 °C, set SA90), rettangolare ⇒ u = a/√3, ν = ∞. Nei punti d’uso tipici lo scostamento è inferiore a questo caso peggiore: il metrologo può giustificare un valore minore. Attribuito ad Alduchov & Eskridge, NON alla WMO.",
  "governance.verificar.1.ref": "WMO No. 8 Allegato 4.B",
  "governance.verificar.1.item":
    "I coefficienti di Magnus (6,112 hPa, 17,62, 243,12 °C) coincidono ESATTAMENTE con il set sull’acqua dell’Allegato 4.B: non vanno modificati.",
  "governance.verificar.2.ref": "WMO No. 8 Allegato 4.B",
  "governance.verificar.2.item":
    "Dominio di validità: questo metodo copre solo la fase sull’acqua, da −45 a 60 °C. Al di sotto di 0 °C si usa il set sul ghiaccio (fuori dal campo di applicazione). Mantieni i punti di taratura tra −45 e 60 °C.",
  "governance.verificar.3.item":
    "Le incertezze tipo dei dati di ingresso sono valori rappresentativi provvisori (definiscile a partire dai certificati dell’igrometro a condensazione / del termometro / dalla risoluzione dello strumento).",
  "governance.verificar.4.ref": "EA-4/02 M:2022 Appendice E",
  "governance.verificar.4.item":
    "k = 2 è deciso (tutti i dati di ingresso di categoria B ⇒ ν_eff = ∞ ⇒ la Tabella E.1 dà 2,00), non presunto. Se in futuro entrasse un termine di categoria A con poche osservazioni (p. es. una colonna di letture ripetute), rimuovi il coverageFactor fisso perché il motore ricavi k dalla t di Student (ν_eff).",
  "governance.verificar.5.item":
    "Ipotesi t_d ≈ t_acqua; nessun termine di gradiente di temperatura tra il sensore e il riferimento.",
  "governance.verificar.6.item":
    "Risoluzione e instabilità a breve termine della lettura dello strumento.",
  "governance.verificar.7.item":
    "Incertezza tipo del termometro di riferimento.",
  "governance.verificar.8.item":
    "Incertezza tipo dell’igrometro a condensazione di riferimento.",
  "governance.verificar.9.item":
    "Il campo procedureCode usa un trattino (—) come segnaposto; definisci il codice della procedura del laboratorio nel contenuto del certificato.",
  "governance.omitted.0.appliesWhen": "temperatura inferiore a 0 °C",
  "governance.omitted.0.ref": "WMO No. 8 Allegato 4.B",
  "governance.omitted.0.component":
    "Coefficienti di Magnus sul ghiaccio (set di coefficienti diverso)",
  "governance.omitted.1.appliesWhen":
    "gradiente termico rilevante tra il sensore e il riferimento",
  "governance.omitted.1.ref": "WMO No. 8 Allegato 4.B",
  "governance.omitted.1.component":
    "Termine di gradiente di temperatura (ipotesi t_d ≈ t_acqua)",
  "governance.workedExample.source":
    "Ricalcolato in modo indipendente: packages/method-templates/reference/independent-reference.py (frazioni esatte e mpmath, senza codice del prodotto) a partire dalle formule e dagli input dell’esempio; il test confronta con esso ogni numero dichiarato",
};
