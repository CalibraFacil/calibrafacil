import type { TemplateTranslation } from "../../types";

export const it: TemplateTranslation = {
  name: "Taratura di igrometro (UR) per confronto in camera climatica",
  description:
    "Taratura di igrometri e termoigrometri in umidità relativa per confronto in camera climatica, rispetto a un termometro campione e a un igrometro a punto di rugiada campione, come la guida DKD-R 5-8 (PTB/DKD, 2019) la descrive e la calcola nell’esempio di camera climatica della sua Appendice A. Quattro modelli collegati: la temperatura del gas nella camera, il punto di rugiada nella camera, l’UR di riferimento calcolata con l’equazione della tensione di vapore saturo sull’acqua nella scala ITS-90 (Hardy, 1998) e l’errore di indicazione E = UR indicata − UR di riferimento. Ciascuno conta il certificato, la risoluzione, l’interpolazione e la deriva del suo campione, l’omogeneità e la stabilità della camera e, per lo strumento, la risoluzione, l’isteresi, la dissipazione di calore e l’autoriscaldamento. Fattore di copertura k con Welch–Satterthwaite e t di Student al 95,45 %. Bozza in attesa di revisione metrologica.",
  "field.pontos_umidade.label": "Punti di taratura dell’umidità",
  "field.pontos_umidade.column.ur_nominal.label": "Punto di umidità relativa",
  "field.pontos_umidade.column.temperatura.label":
    "Temperatura media del termometro campione",
  "field.pontos_umidade.column.s_temperatura.label":
    "Scarto tipo delle letture del termometro campione",
  "field.pontos_umidade.column.n_temperatura.label":
    "Numero di letture del termometro campione",
  "field.pontos_umidade.column.correcao_termometro.label":
    "Correzione dal certificato del termometro campione",
  "field.pontos_umidade.column.incerteza_termometro.label":
    "Incertezza estesa dal certificato del termometro campione (U)",
  "field.pontos_umidade.column.k_termometro.label":
    "Fattore k dal certificato del termometro campione",
  "field.pontos_umidade.column.ponto_orvalho.label":
    "Punto di rugiada (o di brina) medio dell’igrometro a punto di rugiada campione",
  "field.pontos_umidade.column.s_orvalho.label":
    "Scarto tipo delle letture dell’igrometro a punto di rugiada",
  "field.pontos_umidade.column.n_orvalho.label":
    "Numero di letture dell’igrometro a punto di rugiada",
  "field.pontos_umidade.column.correcao_espelho.label":
    "Correzione dal certificato dell’igrometro a punto di rugiada",
  "field.pontos_umidade.column.incerteza_espelho.label":
    "Incertezza estesa dal certificato dell’igrometro a punto di rugiada (U)",
  "field.pontos_umidade.column.k_espelho.label":
    "Fattore k dal certificato dell’igrometro a punto di rugiada",
  "field.pontos_umidade.column.inomogeneidade_t.label":
    "Disomogeneità spaziale della temperatura nella camera (semiampiezza)",
  "field.pontos_umidade.column.instabilidade_t.label":
    "Instabilità temporale della temperatura nella camera (semiampiezza)",
  "field.pontos_umidade.column.radiacao.label":
    "Influenza della radiazione sulla temperatura (semiampiezza)",
  "field.pontos_umidade.column.inomogeneidade_td.label":
    "Disomogeneità spaziale del punto di rugiada nella camera (semiampiezza)",
  "field.pontos_umidade.column.instabilidade_td.label":
    "Instabilità temporale del punto di rugiada nella camera (semiampiezza)",
  "field.pontos_umidade.column.leitura_ur.label":
    "Umidità relativa media indicata",
  "field.pontos_umidade.column.s_ur.label":
    "Scarto tipo delle letture dello strumento",
  "field.pontos_umidade.column.n_ur.label": "Numero di letture dello strumento",
  "field.pontos_umidade.column.histerese_ur.label":
    "Differenza tra le indicazioni discendente e ascendente (0 senza sequenza di isteresi)",
  "field.resolucao_termometro.label": "Risoluzione del termometro campione",
  "field.interpolacao_termometro.label":
    "Interpolazione tra i punti di taratura del termometro campione (semiampiezza)",
  "field.deriva_termometro.label":
    "Deriva del termometro campione dalla taratura (semiampiezza)",
  "field.conexao_termometro.label":
    "Tecnica di collegamento del termometro campione (semiampiezza)",
  "field.termoeletrica_termometro.label":
    "Tensioni termoelettriche parassite del termometro campione (semiampiezza)",
  "field.dissipacao_termometro.label":
    "Dissipazione di calore del termometro campione (semiampiezza)",
  "field.autoaquecimento_termometro.label":
    "Autoriscaldamento del termometro campione (semiampiezza)",
  "field.histerese_termometro.label":
    "Isteresi del termometro campione (semiampiezza)",
  "field.resolucao_espelho.label":
    "Risoluzione dell’igrometro a punto di rugiada",
  "field.interpolacao_espelho.label":
    "Interpolazione tra i punti di taratura dell’igrometro a punto di rugiada (semiampiezza)",
  "field.deriva_espelho.label":
    "Deriva dell’igrometro a punto di rugiada dalla taratura (semiampiezza)",
  "field.repetibilidade_espelho.label":
    "Ripetibilità dell’igrometro a punto di rugiada (semiampiezza)",
  "field.coef_ambiente_espelho.label":
    "Dipendenza del punto di rugiada misurato dalla temperatura ambiente della testa di misura",
  "field.faixa_ambiente_espelho.label":
    "Campo di temperatura ambiente coperto dalla taratura della testa (semiampiezza)",
  "field.perda_pressao.label":
    "Perdita di pressione nella linea di campionamento dell’igrometro a punto di rugiada",
  "field.incerteza_perda_pressao.label":
    "Incertezza della perdita di pressione (semiampiezza)",
  "field.sensibilidade_pressao.label":
    "Sensibilità del punto di rugiada alla pressione allo specchio",
  "field.resolucao_ur.label":
    "Risoluzione dell’indicazione di umidità dello strumento",
  "field.dissipacao_item.label":
    "Dissipazione di calore del sensore dello strumento (semiampiezza)",
  "field.autoaquecimento_item.label":
    "Autoriscaldamento del sensore dello strumento (semiampiezza)",
  "field.aproximacao_formula.label":
    "Errore dell’equazione della tensione di vapore e arrotondamento dell’UR calcolata (semiampiezza)",
  "formula.ur_referencia.label": "UR di riferimento",
  "model.temperatura_gas.label": "Temperatura del gas nella camera (T_S)",
  "model.temperatura_gas.quantity.T_i.label":
    "Media delle letture del termometro campione",
  "model.temperatura_gas.quantity.dT_cal.label":
    "Taratura del termometro campione",
  "model.temperatura_gas.quantity.dT_res.label":
    "Risoluzione del termometro campione",
  "model.temperatura_gas.quantity.dT_int.label":
    "Interpolazione tra i punti di taratura",
  "model.temperatura_gas.quantity.dT_dri.label":
    "Deriva del termometro campione",
  "model.temperatura_gas.quantity.dT_con.label": "Tecnica di collegamento",
  "model.temperatura_gas.quantity.dT_thv.label":
    "Tensioni termoelettriche parassite",
  "model.temperatura_gas.quantity.dT_htd.label":
    "Dissipazione di calore del termometro campione",
  "model.temperatura_gas.quantity.dT_sht.label":
    "Autoriscaldamento del termometro campione",
  "model.temperatura_gas.quantity.dT_hys.label":
    "Isteresi del termometro campione",
  "model.temperatura_gas.quantity.dT_inho.label":
    "Disomogeneità spaziale della temperatura nella camera",
  "model.temperatura_gas.quantity.dT_rad.label": "Influenza della radiazione",
  "model.temperatura_gas.quantity.dT_insta.label":
    "Instabilità temporale della temperatura nella camera",
  "model.ponto_orvalho_camara.label": "Punto di rugiada nella camera (T_d,S)",
  "model.ponto_orvalho_camara.quantity.Td_i.label":
    "Media delle letture dell’igrometro a punto di rugiada",
  "model.ponto_orvalho_camara.quantity.dTd_cal.label":
    "Taratura dell’igrometro a punto di rugiada",
  "model.ponto_orvalho_camara.quantity.dTd_res.label":
    "Risoluzione dell’igrometro a punto di rugiada",
  "model.ponto_orvalho_camara.quantity.dTd_int.label":
    "Interpolazione tra i punti di taratura",
  "model.ponto_orvalho_camara.quantity.dTd_dri.label":
    "Deriva dell’igrometro a punto di rugiada",
  "model.ponto_orvalho_camara.quantity.dTd_rep.label":
    "Ripetibilità dell’igrometro a punto di rugiada",
  "model.ponto_orvalho_camara.quantity.c_amb.label":
    "Dipendenza dalla temperatura ambiente della testa di misura",
  "model.ponto_orvalho_camara.quantity.dT_amb.label":
    "Temperatura ambiente della testa di misura",
  "model.ponto_orvalho_camara.quantity.c_p.label":
    "Sensibilità del punto di rugiada alla pressione",
  "model.ponto_orvalho_camara.quantity.dp_linha.label":
    "Perdita di pressione nella linea di campionamento",
  "model.ponto_orvalho_camara.quantity.dTd_inho.label":
    "Disomogeneità spaziale del punto di rugiada nella camera",
  "model.ponto_orvalho_camara.quantity.dTd_inst.label":
    "Instabilità temporale del punto di rugiada nella camera",
  "model.ur_camara.label": "UR di riferimento nella camera (U_w,S)",
  "model.ur_camara.quantity.T_S.label": "Temperatura del gas nella camera",
  "model.ur_camara.quantity.Td_S.label": "Punto di rugiada nella camera",
  "model.ur_camara.quantity.dU_formula.label":
    "Equazione della tensione di vapore e arrotondamento",
  "model.erro_ur.label": "Errore di indicazione dell’UR (E)",
  "model.erro_ur.quantity.U_i.label": "Media delle indicazioni dello strumento",
  "model.erro_ur.quantity.dU_res.label":
    "Risoluzione dell’indicazione dello strumento",
  "model.erro_ur.quantity.dU_hys.label": "Isteresi dello strumento",
  "model.erro_ur.quantity.dT_htd_x.label":
    "Dissipazione di calore del sensore dello strumento",
  "model.erro_ur.quantity.dT_sht_x.label":
    "Autoriscaldamento del sensore dello strumento",
  "model.erro_ur.quantity.T_S.label": "Temperatura del gas nella camera",
  "model.erro_ur.quantity.Td_S.label": "Punto di rugiada nella camera",
  "model.erro_ur.quantity.dU_formula.label":
    "Equazione della tensione di vapore e arrotondamento",
  "certificate.section.0.title": "METODO",
  "certificate.section.0.paragraph.0":
    "Lo strumento è tarato per confronto in camera climatica, insieme a un termometro campione e a un igrometro a punto di rugiada campione, secondo la guida DKD-R 5-8. L’UR di riferimento è calcolata dalla temperatura del gas e dal punto di rugiada nella camera, corretti con i certificati dei campioni e, per il punto di rugiada, con la perdita di pressione nella linea di campionamento, con l’equazione della tensione di vapore saturo sull’acqua nella scala ITS-90 (Hardy, 1998): UR = 100 · e_w(T_d) / e_w(T). L’errore di indicazione è E = UR indicata − UR di riferimento. Sotto un punto di rugiada di 0 °C lo specchio può portare rugiada o brina; l’operatore indica quale, e la pressione di vapore del numeratore è quella di Hardy sull’acqua o sul ghiaccio, e_i(T_f), secondo quello strato (DKD-R 5-8, 5.3.3); l’umidità relativa si riferisce alla saturazione sull’acqua.",
  "certificate.section.1.title": "CONVENZIONI",
  "certificate.section.1.item.0.term": "e_w",
  "certificate.section.1.item.0.definition":
    "Tensione di vapore saturo sull’acqua (Hardy, 1998, scala ITS-90).",
  "certificate.section.1.item.1.term": "T",
  "certificate.section.1.item.1.definition":
    "Temperatura del gas nella camera.",
  "certificate.section.1.item.2.term": "T_d",
  "certificate.section.1.item.2.definition": "Punto di rugiada nella camera.",
  "certificate.section.1.item.3.term": "E",
  "certificate.section.1.item.3.definition":
    "Errore di indicazione dell’UR (indicata − riferimento).",
  "certificate.section.1.item.4.term": "U",
  "certificate.section.1.item.4.definition":
    "Incertezza estesa (U = k·u_c), con k indicato insieme al risultato.",
  "certificate.section.2.title": "INCERTEZZA DI MISURA",
  "certificate.section.2.paragraph.0":
    "L’incertezza tipo composta è stata determinata secondo la guida DKD-R 5-8 e la EA-4/02, propagando con l’equazione dell’UR le incertezze della temperatura del gas e del punto di rugiada nella camera (media delle letture dei campioni, certificati, risoluzione, interpolazione, deriva e altre influenze dei campioni, omogeneità spaziale e stabilità temporale della camera, radiazione, dipendenza ambientale e perdita di pressione dell’igrometro a punto di rugiada) e sommando l’incertezza dell’equazione della tensione di vapore e i contributi dello strumento (media delle letture, risoluzione, isteresi, dissipazione di calore e autoriscaldamento).",
  "certificate.section.2.paragraph.1":
    "L’incertezza estesa è U = k·u_c, con il fattore di copertura k determinato dai gradi di libertà effettivi (Welch–Satterthwaite) e dalla distribuzione t di Student per una probabilità di copertura di circa il 95,45 % (EA-4/02 Appendice E). Con molte letture k vale 2,00, il fattore che usa la DKD-R 5-8; con poche letture k aumenta, come la guida chiede per dieci letture o meno.",
  "certificate.section.2.paragraph.2":
    "L’isteresi dello strumento entra solo quando la sequenza di taratura la esamina (punti ascendenti e discendenti); la sequenza usata è quella indicata nel certificato.",
  "certificate.section.3.item.0":
    "I risultati si riferiscono esclusivamente allo strumento tarato, al momento della taratura.",
  "certificate.section.3.item.1":
    "Il presente certificato non ha validità ai fini della metrologia legale.",
  "scenario.camara_80ur_dkd_r_5_8.label":
    "DKD-R 5-8, Appendice A, camera climatica: 80 %rh a 20 °C, 60 letture di ciascuno strumento",
  "scenario.camara_80ur_tres_leituras.label":
    "Lo stesso punto con tre letture dello strumento e scarto tipo di 1,2 %rh: k deriva dalla distribuzione t",
  "governance.summary":
    "Taratura di igrometro in umidità relativa per confronto in camera climatica rispetto a termometro campione e igrometro a punto di rugiada campione, come la guida DKD-R 5-8 la descrive; il bilancio riproduce l’esempio di camera climatica della sua Appendice A. L’orientamento della Cgcre per temperatura e umidità (DOQ-CGCRE-009) chiede una camera climatica o un generatore di umidità e non riporta esempi di umidità. BOZZA in attesa di revisione metrologica.",
  "governance.measurand":
    "E = UR indicata − UR di riferimento; UR di riferimento = 100·e_w(T_d,S)/e_w(T_S), con T_S e T_d,S la temperatura del gas e il punto di rugiada nella camera (DKD-R 5-8)",
  "governance.source.0.section":
    "Appendice A, taratura in camera climatica (Tabelle da 4 a 7); dispositivo di taratura; strumenti elettronici; sequenze di taratura",
  "governance.source.0.title": "DKD-R 5-8",
  "governance.source.0.edition":
    "10/2019, revisione 0 (PTB, DOI 10.7795/550.20190214EN)",
  "governance.source.1.section":
    "igrometri tarati in camera climatica o generatore di umidità; igrometro a condensazione come riferimento; valutazione della distribuzione e della stabilità della camera",
  "governance.source.1.title": "DOQ-CGCRE-009",
  "governance.source.1.edition": "revisione 07 (apr. 2020)",
  "governance.source.2.section":
    "tensione di vapore saturo sull’acqua, coefficienti ITS-90 da g0 a g7",
  "governance.source.2.title":
    "Hardy, ITS-90 formulations for vapor pressure, frostpoint temperature, dewpoint temperature, and enhancement factors in the range −100 to +100 °C",
  "governance.source.2.edition":
    "Third International Symposium on Humidity & Moisture, 1998",
  "governance.source.3.section": "Appendice E (eq. E.1 + Tabella E.1)",
  "governance.source.3.title": "EA-4/02",
  "governance.source.3.edition": "M:2022",
  "governance.conformance.0.ref": "DKD-R 5-8, Appendice A (modello)",
  "governance.conformance.0.note":
    "La guida calcola in quattro passi, ciascuno con il suo bilancio: la temperatura del gas nella camera (Tabella 4), il punto di rugiada nella camera (Tabella 5), l’UR di riferimento calcolata dai due (Tabella 6) e l’errore di indicazione dello strumento (Tabella 7). Il metodo ha un modello di misura per passo, e gli ultimi due leggono i precedenti: il motore li valuta insieme, con le covarianze, così che l’incertezza dell’errore è la propagazione di tutti i contributi di base.",
  "governance.conformance.1.ref": "DKD-R 5-8 (camera climatica)",
  "governance.conformance.1.note":
    "L’omogeneità spaziale e la stabilità temporale della camera entrano separatamente per la temperatura e per il punto di rugiada, ciascuna rettangolare con la massima differenza dal punto di riferimento nel volume di taratura e la massima variazione su 30 min a regime; la radiazione entra con la differenza tra termometri di emissività diverse. Sono valori della caratterizzazione della camera, per punto.",
  "governance.conformance.2.ref": "DKD-R 5-8 (campioni)",
  "governance.conformance.2.note":
    "Termometro campione: media delle letture (tipo A), certificato (correzione e U/k), risoluzione, interpolazione tra punti di taratura, deriva, tecnica di collegamento, tensioni termoelettriche, dissipazione di calore, autoriscaldamento e isteresi. Igrometro a punto di rugiada: media, certificato, risoluzione, interpolazione, deriva, ripetibilità, dipendenza dalla temperatura ambiente della testa di misura e perdita di pressione nella linea di campionamento, corretta e con la sua incertezza.",
  "governance.conformance.3.ref":
    "DKD-R 5-8 e Hardy (1998) (equazione dell’UR)",
  "governance.conformance.3.note":
    "L’UR di riferimento è 100·e_w(T_d)/e_w(T), con l’equazione di Wexler per la tensione di vapore saturo sull’acqua e i coefficienti ITS-90 di Hardy (1998). Con essa l’esempio della guida dà 79,28 %rh, come riporta la Tabella 6; la formula di Magnus che il metodo usava dava 79,31 %rh. Il fattore di arricchimento si elide nel rapporto quando la pressione è la stessa (la guida lo trascura per lo stesso motivo). L’incertezza dell’equazione e l’arrotondamento dell’UR calcolata entrano come un termine rettangolare, 0,1 %rh nell’esempio della guida. Le sensibilità sono le derivate dell’equazione nel punto: 4,91 e 5,06 %rh/K a 19,94 °C, dove la guida riporta 4,92 %rh/K per la temperatura, presa a 20 °C; i contributi (0,66 e 0,42 %rh) sono quelli della guida.",
  "governance.conformance.4.ref": "DKD-R 5-8 (temperature correlate)",
  "governance.conformance.4.note":
    "Nel metodo la temperatura del gas e il punto di rugiada provengono da due strumenti indipendenti, come nella guida. Quando uno stesso termometro, o una stessa taratura, entra in entrambe le misure, il termine comune è una grandezza che i due modelli condividono (l’editor dei modelli permette di dichiararla condivisa), e la covarianza delle due temperature entra nell’UR di riferimento.",
  "governance.conformance.5.ref": "DKD-R 5-8 (strumento)",
  "governance.conformance.5.note":
    "Dallo strumento entrano la media delle letture (tipo A, con il numero di letture), la risoluzione, l’isteresi (semiampiezza pari a metà della differenza tra le indicazioni discendente e ascendente, quando la sequenza la esamina; zero nelle sequenze che non la esaminano), la dissipazione di calore e l’autoriscaldamento del sensore, questi due propagati con la sensibilità dell’UR alla temperatura.",
  "governance.conformance.6.ref": "DKD-R 5-8 e EA-4/02 (fattore di copertura)",
  "governance.conformance.6.note":
    "La guida prende k = 2 con 60 letture di ciascuno strumento e dice che, con dieci letture o meno, può servire un fattore della distribuzione t. Con le letture come dati, un k = 2 fisso non vale più per poche letture (EA-4/02); il metodo dichiara la probabilità del 95,45 % e la regola troncata, e k deriva dalla distribuzione t ai gradi di libertà effettivi: 2,00 nell’esempio della guida, maggiore con tre letture.",
  "governance.conformance.7.ref":
    "EA-4/02 e NIT-DICLA-021 (gradi di libertà di k)",
  "governance.conformance.7.note":
    "Regola dichiarata per i gradi di libertà del fattore di copertura: troncata. Il fattore k della distribuzione t è preso ai gradi di libertà effettivi troncati all’intero immediatamente inferiore, come prescrivono la EA-4/02 e la NIT-DICLA-021 per la lettura della loro tabella dei fattori di copertura e come ammette la GUM; il certificato stampa quell’intero. Questo metodo è scritto per laboratori accreditati secondo le regole dell’EA o della Cgcre; al di fuori di esse, la GUM ammette anche la regola frazionaria, che il laboratorio può dichiarare nel metodo.",
  "governance.verificar.0.ref": "DKD-R 5-8 (camera climatica)",
  "governance.verificar.0.item":
    "VALORI da inserire per punto: la disomogeneità spaziale e l’instabilità temporale della temperatura e del punto di rugiada e l’influenza della radiazione, dalla caratterizzazione della camera nel volume di taratura. Non usate i valori dell’esempio.",
  "governance.verificar.1.ref": "DKD-R 5-8 (campioni)",
  "governance.verificar.1.item":
    "Le correzioni e le incertezze estese dei campioni provengono dai loro certificati nel punto; i termini di risoluzione, interpolazione, deriva e le altre influenze dei campioni provengono dallo storico e dalle indagini del laboratorio.",
  "governance.verificar.2.ref": "DKD-R 5-8 (strumento)",
  "governance.verificar.2.item":
    "Autoriscaldamento e dissipazione di calore del sensore: determinateli come la guida descrive (letture subito dopo l’accensione e dopo 30 min, o con portate diverse; estrazione graduale del sensore). Con il sensore e 1 m di cavo dentro la camera, la dissipazione può essere zero.",
  "governance.verificar.3.ref": "DKD-R 5-8 (sequenze)",
  "governance.verificar.3.item":
    "Isteresi: inserite la differenza tra le indicazioni discendente e ascendente quando la sequenza la esamina; con la media delle due direzioni come indicazione, metà di tale differenza entra come semiampiezza rettangolare. Nelle sequenze senza ritorno inserite 0 e dichiarate la sequenza nel certificato.",
  "governance.verificar.4.ref": "Hardy (1998)",
  "governance.verificar.4.item":
    "Con lo specchio tra −36 °C e 0 °C può esserci rugiada (acqua sottoraffreddata) o brina (ghiaccio): indica lo strato (1 o 2), e l’umidità relativa di riferimento usa l’equazione di Hardy sull’acqua o sul ghiaccio di conseguenza, sempre riferita alla saturazione sull’acqua. Assicura la fase sullo specchio (per esempio raffreddandolo sotto −36 °C senza superare poi 0 °C) o aggiungi al bilancio l’errore possibile.",
  "governance.verificar.5.item":
    "Il campo procedureCode usa un trattino (—) come segnaposto; definisci il codice della procedura del laboratorio nel contenuto del certificato.",
  "governance.omitted.0.appliesWhen":
    "punto di rugiada tra −36 °C e 0 °C senza una procedura che assicuri la fase",
  "governance.omitted.0.ref": "DKD-R 5-8 (rugiada o brina)",
  "governance.omitted.0.component":
    "Errore possibile dell’equazione quando la fase sullo specchio non può essere assicurata",
  "governance.omitted.1.appliesWhen":
    "taratura fuori da una camera climatica con termometro e igrometro a punto di rugiada",
  "governance.omitted.1.ref": "DKD-R 5-8 (generatore di umidità)",
  "governance.omitted.1.component":
    "Riferimento con generatore a due pressioni o a flussi miscelati, o con campioni di lavoro di UR, con i termini propri di ciascuno (Appendice A, secondo e terzo esempio)",
  "governance.omitted.2.appliesWhen":
    "pressioni diverse allo specchio e nella camera oltre la perdita di pressione corretta",
  "governance.omitted.2.ref": "DKD-R 5-8 (pressione assoluta)",
  "governance.omitted.2.component":
    "Pressione assoluta nei fattori di arricchimento, che la guida trascura per le loro sensibilità molto piccole",
  "governance.omitted.3.appliesWhen":
    "strumento letto dalla sua uscita analogica",
  "governance.omitted.3.ref": "DKD-R 5-8 (segnali analogici)",
  "governance.omitted.3.component":
    "Multimetro e scala di uno strumento con uscita analogica (da 4 mA a 20 mA, da 0 V a 10 V)",
  "governance.workedExample.source":
    "DKD-R 5-8 (10/2019), Appendice A, taratura in camera climatica a 80 %rh e 20 °C, Tabelle da 4 a 7; le cifre che la guida riporta (temperatura, punto di rugiada, UR di riferimento, le loro incertezze, l’errore, u e U) sono verificate con il riferimento indipendente packages/method-templates/reference/independent-reference.py",
  "field.camada_espelho.label":
    "Strato sullo specchio nei punti sotto 0 °C (0 = non indicato; 1 = rugiada, acqua; 2 = brina, ghiaccio)",
  "formula.geada_ponto.label":
    "Brina sullo specchio in questo punto (1 = brina, 0 = rugiada)",
  "formula.orvalho_corrigido.label":
    "Punto di rugiada corretto per lo specchio e la perdita di pressione",
  "formula.temperatura_corrigida.label":
    "Temperatura del gas corretta dal certificato",
  "model.ur_camara.quantity.G.label": "Brina sullo specchio (1) o rugiada (0)",
  "model.erro_ur.quantity.G.label": "Brina sullo specchio (1) o rugiada (0)",
  "validation.camada_informada.message":
    "C’è un punto di rugiada sotto 0 °C: indica se lo specchio aveva rugiada, acqua (1), o brina, ghiaccio (2). La pressione di vapore di ciascuna fase ha la sua equazione, e quella sbagliata sposta l’umidità relativa di riferimento di qualche per cento.",
  "validation.camada_valida.message":
    "Lo strato sullo specchio è 1 (rugiada, acqua) o 2 (brina, ghiaccio).",
};
