import type { TemplateTranslation } from "../../types";

export const it: TemplateTranslation = {
  name: "Taratura di uno strumento di misura della forza in uso industriale per confronto diretto",
  description:
    "Taratura di uno strumento di misura della forza in uso industriale (dinamometro, cella di carico con indicatore, indicatore di forza di una macchina di prova) per confronto diretto, con forze crescenti, con una forza di riferimento (macchina di forza o strumento di trasferimento tarato), in tre serie, come l’EURAMET cg-4 v3.0 tratta la taratura delle macchine di prova secondo la ISO 7500-1 (Allegato B). Errore di indicazione E = media delle tre serie − forza di riferimento. Incertezza secondo l’equazione (30) della cg-4: ripetibilità (scarto tipo della media delle serie), risoluzione a zero e alla forza applicata, e i contributi del campione (taratura, temperatura, deriva e approssimazione all’equazione di interpolazione, equazione (32)). Non è la classificazione di uno strumento di trasferimento secondo la ISO 376, che questo metodo non esegue. Fattore di copertura k con Welch–Satterthwaite e t di Student al 95,45 %. Bozza in attesa di revisione metrologica.",
  "field.pontos_forca.label": "Punti di taratura in forza",
  "field.pontos_forca.column.valor_referencia.label": "Forza di riferimento",
  "field.pontos_forca.column.incerteza_referencia.label":
    "Incertezza estesa della forza di riferimento (U)",
  "field.pontos_forca.column.k_referencia.label":
    "Fattore k del certificato del campione",
  "field.pontos_forca.column.resolucao_zero.label":
    "Risoluzione dell’indicatore a zero",
  "field.pontos_forca.column.resolucao.label":
    "Risoluzione dell’indicatore alla forza applicata",
  "field.pontos_forca.column.u_aproximacao.label":
    "Incertezza tipo dell’approssimazione all’equazione di interpolazione del campione",
  "field.pontos_forca.column.leitura_1.label": "Indicazione nella serie 1",
  "field.pontos_forca.column.leitura_2.label": "Indicazione nella serie 2",
  "field.pontos_forca.column.leitura_3.label": "Indicazione nella serie 3",
  "field.deriva_padrao.label":
    "Massima variazione relativa della sensibilità del campione tra due tarature consecutive",
  "field.coef_temperatura_padrao.label":
    "Coefficiente di temperatura della sensibilità del campione",
  "field.diferenca_temperatura.label":
    "Differenza tra la temperatura di questa taratura e quella della taratura del campione",
  "model.erro_forca.label": "Errore di indicazione (E)",
  "model.erro_forca.quantity.F_i.label":
    "Media delle indicazioni nelle tre serie",
  "model.erro_forca.quantity.F_ref.label": "Forza di riferimento",
  "model.erro_forca.quantity.dF_res_zero.label":
    "Risoluzione dell’indicatore a zero",
  "model.erro_forca.quantity.dF_res_carga.label":
    "Risoluzione dell’indicatore alla forza applicata",
  "model.erro_forca.quantity.dF_temperatura.label": "Temperatura del campione",
  "model.erro_forca.quantity.dF_deriva.label":
    "Deriva della sensibilità del campione",
  "model.erro_forca.quantity.dF_aproximacao.label":
    "Approssimazione all’equazione di interpolazione del campione",
  "certificate.section.0.title": "METODO",
  "certificate.section.0.paragraph.0":
    "La taratura è eseguita per confronto diretto tra la forza di riferimento e l’indicazione dello strumento, con forze crescenti, in tre serie. L’errore di indicazione è E = media delle indicazioni nelle tre serie − forza di riferimento, come l’EURAMET cg-4 v3.0 tratta la taratura degli strumenti di forza in uso industriale (sezione 7.2 e Allegato B). Questa taratura non classifica lo strumento secondo la ISO 376.",
  "certificate.section.1.title": "CONVENZIONI",
  "certificate.section.1.item.0.term": "F_ref",
  "certificate.section.1.item.0.definition": "Forza di riferimento.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Errore di indicazione (media delle indicazioni − F_ref).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Incertezza estesa (U = k·u_c), con k indicato insieme al risultato.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Fattore di copertura ricavato dalla t di Student a ≈95,45 % (Welch–Satterthwaite); varia con i gradi di libertà effettivi.",
  "certificate.section.2.title": "INCERTEZZA DI MISURA",
  "certificate.section.2.paragraph.0":
    "L’incertezza tipo composta è stata determinata secondo l’EURAMET cg-4 v3.0, equazioni da (30) a (32), e la EA-4/02, combinando in quadratura la ripetibilità (scarto tipo della media delle tre serie), la risoluzione dell’indicatore a zero e alla forza applicata, l’incertezza della forza di riferimento (U/k dal certificato del campione), l’effetto della temperatura e la deriva della sensibilità del campione e l’approssimazione alla sua equazione di interpolazione.",
  "certificate.section.2.paragraph.1":
    "L’incertezza estesa è U = k·u_c, con il fattore di copertura k determinato dai gradi di libertà effettivi (Welch–Satterthwaite) e dalla distribuzione t di Student per una probabilità di copertura di circa il 95,45 % (EA-4/02 Appendice E). Poiché la ripetibilità deriva da tre serie (meno di dieci osservazioni), un k = 2 fisso non è applicabile (EA-4/02 §5.3): k tende a 2 quando prevalgono i termini di tipo B e aumenta quando prevale la ripetibilità. Quando domina un contributo rettangolare (gli altri sommati non superano 0,3 di esso), k è il fattore della distribuzione rettangolare, 1,65 per il 95 % (EA-4/02 §S9.14). Il metodo prende il fattore della distribuzione solo quando l’intervallo che esso dà copre la probabilità dichiarata entro 0,5 punti percentuali (per un contributo rettangolare al 95,45 %, quando gli altri sommano al massimo 0,114 di esso); altrimenti mantiene il fattore di Student, e il certificato dice che l’intervallo copre più della probabilità dichiarata.",
  "certificate.section.2.paragraph.2":
    "I risultati valgono per forze crescenti e per il modo di carico (trazione o compressione) della taratura. I contributi dell’uso successivo dello strumento (reversibilità a forze decrescenti, condizioni di introduzione della forza, componenti parassite, profilo tempo-carico, indicatore sostitutivo, forza dinamica, effetti elettromagnetici; EURAMET cg-4 sezione 7.1) non fanno parte di questa incertezza di taratura.",
  "certificate.section.3.item.0":
    "I risultati si riferiscono esclusivamente allo strumento tarato, al momento della taratura.",
  "certificate.section.3.item.1":
    "Il presente certificato non ha validità ai fini della metrologia legale.",
  "scenario.ponto_2kN_cg4_anexo_b.label":
    "Punto di 2 kN dell’Allegato B dell’EURAMET cg-4: gli errori delle tre serie della guida (0,43 %, 0,41 % e 0,49 %), errore medio dello 0,443 % (la guida riporta 0,44 %) e ripetibilità dello 0,024 %",
  "scenario.ponto_1kN_repeti_domina.label":
    "Punto di 1 kN con U del campione di 0,01 N e campione senza deriva né effetto della temperatura: domina la ripetibilità",
  "governance.summary":
    "Taratura di uno strumento di misura della forza in uso industriale per confronto diretto, con forze crescenti e tre serie, come l’EURAMET cg-4 v3.0 tratta la taratura secondo la ISO 7500-1 (equazioni da 30 a 32, Allegato B). Il bilancio riproduce quello dell’Allegato B della guida. Non copre la classificazione degli strumenti di trasferimento secondo la ISO 376. BOZZA in attesa di revisione metrologica.",
  "governance.measurand":
    "E = media delle indicazioni nelle tre serie − forza di riferimento (EURAMET cg-4 v3.0)",
  "governance.source.0.section": "equazioni da (30) a (32); Allegato B",
  "governance.source.0.title": "EURAMET cg-4",
  "governance.source.0.edition": "v3.0 (02/2022)",
  "governance.source.1.section": "Appendice E (eq. E.1 + Tabella E.1)",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "cg-4 v3.0, sezioni 6 e 7 (quale taratura)",
  "governance.conformance.0.note":
    "La cg-4 tratta due casi di taratura di strumenti. La taratura di uno strumento di trasferimento secondo la ISO 376 prevede sei serie con rotazioni di 120°, serie decrescenti, prova di scorrimento, errore di zero e l’equazione di interpolazione adattata, e la sua incertezza somma otto componenti (equazione 15), con k = 2 basato su almeno 32 deflessioni. La taratura di uno strumento in uso industriale rispetto a una forza di riferimento (ISO 7500-1, Allegato B) prevede tre serie crescenti e l’incertezza dell’equazione (30). Questo metodo è il secondo caso.",
  "governance.conformance.1.ref": "cg-4 v3.0 eq. (30) e (31)",
  "governance.conformance.1.note":
    "W = k·√(w_rep² + w_res² + w_std²). w_rep è lo scarto tipo della media dell’errore nelle tre serie (tipo A, ν = 2). w_res somma la risoluzione a zero e alla forza applicata, ciascuna divisa per √12 (rettangolare di semiampiezza r/2).",
  "governance.conformance.2.ref": "cg-4 v3.0 eq. (32)",
  "governance.conformance.2.note":
    "w_std = √(w_cal² + w_temp² + w_drift² + w_approx²): l’incertezza della forza di riferimento (U/k dal certificato del campione), l’effetto della temperatura (coefficiente di temperatura del campione per la differenza dalla temperatura della sua taratura, rettangolare), la deriva (la massima variazione della sensibilità del campione tra due tarature consecutive, rettangolare) e l’approssimazione all’equazione di interpolazione del campione (zero quando l’indicatore usa l’equazione di taratura del certificato).",
  "governance.conformance.3.ref": "cg-4 v3.0, Allegato B",
  "governance.conformance.3.note":
    "L’esempio del metodo è il punto di 2 kN dell’Allegato B della guida, con le indicazioni che danno gli errori delle tre serie che la guida riporta (0,43 %, 0,41 % e 0,49 % di 2000 N: 2008,6 N, 2008,2 N e 2009,8 N): l’errore medio è 0,443 % (la guida riporta 0,44 %) e la ripetibilità 0,024 %, e il bilancio riproduce w_res 0,204 %, w_cal 0,160 %, w_temp 0,003 %, w_drift 0,058 %, w_c 0,267 %, e W 0,534 % (11 N) con k = 2. Le forze di riferimento di ogni serie dell’Allegato B derivano dai coefficienti di taratura dello strumento di trasferimento, che la guida non riporta; per questo ogni serie prende la forza nominale come riferimento. I nove punti dell’allegato sono verificati in un test.",
  "governance.conformance.4.ref": "cg-4 v3.0 eq. (30) e EA-4/02",
  "governance.conformance.4.note":
    "L’Allegato B raddoppia w_c (k = 2). L’equazione (30) lascia k aperto, e la EA-4/02 ammette k = 2 solo quando nessun termine di tipo A deriva da meno di dieci osservazioni; con tre serie ν = 2, perciò questo metodo prende k dalla distribuzione t ai gradi di libertà effettivi (Welch–Satterthwaite). Nell’esempio dell’Allegato B la ripetibilità è piccola e k = 2,00; quando domina, k arriva a 4,5.",
  "governance.conformance.5.ref": "cg-4 v3.0 (ripetibilità aggregata)",
  "governance.conformance.5.note":
    "La ripetibilità deriva dalle tre serie di ogni punto, come nell’Allegato B; la guida non la ricava dallo storico dello strumento, e il metodo non dichiara una ripetibilità aggregata.",
  "governance.conformance.6.ref":
    "EA-4/02 e NIT-DICLA-021 (gradi di libertà di k)",
  "governance.conformance.6.note":
    "Regola dichiarata per i gradi di libertà del fattore di copertura: troncata. Il fattore k della distribuzione t è preso ai gradi di libertà effettivi troncati all’intero immediatamente inferiore, come prescrivono la EA-4/02 e la NIT-DICLA-021 per la lettura della loro tabella dei fattori di copertura e come ammette la GUM; il certificato stampa quell’intero. Questo metodo è scritto per laboratori accreditati secondo le regole dell’EA o della Cgcre; al di fuori di esse, la GUM ammette anche la regola frazionaria, che il laboratorio può dichiarare nel metodo.",
  "governance.conformance.7.ref":
    "EA-4/02 e EURAMET cg-18 (contributo dominante)",
  "governance.conformance.7.note":
    "Scelta dichiarata quando domina un contributo rettangolare, triangolare o a U (gli altri sommano al massimo 0,3 volte quello): il fattore di quella distribuzione. L’uscita ha allora essenzialmente la distribuzione di quel contributo e il metodo dei gradi di libertà effettivi non è applicabile; k è il fattore della distribuzione per la probabilità dichiarata (1,65 per quella rettangolare al 95 %), e il certificato indica da quale distribuzione proviene. Il motore individua il contributo dominante; la schermata di revisione lo mostra. Il metodo prende il fattore della distribuzione solo quando l’intervallo che esso dà copre la probabilità dichiarata entro 0,5 punti percentuali (per un contributo rettangolare al 95,45 %, quando gli altri sommano al massimo 0,114 di esso); altrimenti mantiene il fattore di Student, e il certificato dice che l’intervallo copre più della probabilità dichiarata.",
  "governance.verificar.0.ref": "cg-4 v3.0 eq. (32) (w_cal)",
  "governance.verificar.0.item":
    "La forza di riferimento, l’incertezza estesa U e il fattore k del campione sono compilati dal campione selezionato (modificabili). Per uno strumento di trasferimento, U è l’incertezza della forza calcolata con la sua equazione di interpolazione alla forza del punto (quella del suo certificato); verificatela sul certificato prima dell’emissione.",
  "governance.verificar.1.ref": "cg-4 v3.0 (w_drift)",
  "governance.verificar.1.item":
    "VALORE da inserire: la massima variazione relativa della sensibilità del campione tra due tarature consecutive, in %, presa come semiampiezza rettangolare. Senza storico, la cg-4 suggerisce di stimarla dal comportamento di campioni simili; usate 0 solo per una macchina a pesi diretti.",
  "governance.verificar.2.ref": "cg-4 v3.0 eq. (29) (w_temp)",
  "governance.verificar.2.item":
    "VALORE da inserire: il coefficiente di temperatura della sensibilità del campione (%/K, dalla specifica del costruttore; l’eq. 29 lo dà per 10 K) e la differenza tra la temperatura di questa taratura e quella della taratura del campione.",
  "governance.verificar.3.ref": "cg-4 v3.0 (risoluzione)",
  "governance.verificar.3.item":
    "La risoluzione a zero e alla forza applicata è quella dell’indicatore; se la lettura fluttua più della risoluzione, usate metà dell’ampiezza della fluttuazione.",
  "governance.verificar.4.ref": "cg-4 v3.0 (approssimazione all’equazione)",
  "governance.verificar.4.item":
    "u_aproximacao è zero quando l’indicatore del campione usa l’equazione di taratura del suo certificato; quando interpola linearmente tra punti, inserite l’incertezza tipo di tale approssimazione.",
  "governance.omitted.0.appliesWhen":
    "taratura di uno strumento di trasferimento per la classificazione secondo la ISO 376",
  "governance.omitted.0.ref": "cg-4 v3.0 (ISO 376)",
  "governance.omitted.0.component":
    "Classificazione di uno strumento di trasferimento secondo la ISO 376: riproducibilità in serie ruotate di 120° (w₂), ripetibilità in un orientamento (w₃), scorrimento (w₅), deriva dello zero (w₆) e interpolazione (w₈), con l’equazione di interpolazione adattata e la curva di w_c adattata sul campo. Il metodo valuta ogni punto separatamente e non adatta né un’equazione di interpolazione né una curva d’incertezza: il motore fornisce un risultato scalare per punto.",
  "governance.omitted.1.appliesWhen":
    "quando il cliente chiede forze decrescenti; il metodo tara solo forze crescenti",
  "governance.omitted.1.ref": "cg-4 v3.0 eq. (27)",
  "governance.omitted.1.component":
    "Reversibilità — w_rev = v/(100 %·√3), da una serie decrescente",
  "governance.omitted.2.appliesWhen":
    "campione letto con una risoluzione non trascurabile rispetto alla sua incertezza; sommatela in u_aproximacao o nell’incertezza del campione",
  "governance.omitted.2.ref": "cg-4 v3.0 (risoluzione del campione)",
  "governance.omitted.2.component":
    "Risoluzione dell’indicatore dello strumento di trasferimento, che l’Allegato B non conta (trascurabile con lettura a 10⁻⁵ mV/V)",
  "governance.omitted.3.appliesWhen":
    "incertezza d’uso, che il cliente calcola con le condizioni d’uso; non è un risultato di questa taratura",
  "governance.omitted.3.ref": "cg-4 v3.0 (uso successivo)",
  "governance.omitted.3.component":
    "Condizioni di introduzione della forza, componenti parassite, profilo tempo-carico, indicatore sostitutivo, forza dinamica ed effetti elettromagnetici nell’uso successivo dello strumento",
  "governance.workedExample.source":
    "EURAMET cg-4 v3.0, Allegato B, forza nominale di 2 kN, con gli errori delle tre serie che la guida riporta; i contributi, w_c e W riportati (con il fattore 2 della guida) e gli altri numeri dichiarati sono verificati con il riferimento indipendente packages/method-templates/reference/independent-reference.py",
};
