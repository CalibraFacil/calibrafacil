import type { TemplateTranslation } from "../../types";

export const pl: TemplateTranslation = {
  name: "Wzorcowanie higrometru (RH) przez porównanie w komorze klimatycznej",
  description:
    "Wzorcowanie higrometrów i termohigrometrów w zakresie wilgotności względnej przez porównanie w komorze klimatycznej z termometrem wzorcowym i wzorcowym higrometrem punktu rosy, tak jak wytyczne DKD-R 5-8 (PTB/DKD, 2019) je opisują i obliczają w przykładzie komory klimatycznej z Załącznika A. Cztery powiązane modele: temperatura gazu w komorze, punkt rosy w komorze, RH odniesienia obliczona z równania prężności pary nasyconej nad wodą w skali ITS-90 (Hardy, 1998) oraz błąd wskazania E = wskazana RH − RH odniesienia. Każdy uwzględnia świadectwo, rozdzielczość, interpolację i dryf swojego wzorca, jednorodność i stabilność komory, a dla przyrządu rozdzielczość, histerezę, odprowadzanie ciepła i samonagrzewanie. Współczynnik rozszerzenia k według Welcha–Satterthwaite’a i rozkładu t-Studenta przy 95,45 %. Projekt oczekujący na przegląd metrologiczny.",
  "field.pontos_umidade.label": "Punkty wzorcowania wilgotności",
  "field.pontos_umidade.column.ur_nominal.label": "Punkt wilgotności względnej",
  "field.pontos_umidade.column.temperatura.label":
    "Średnia temperatura termometru wzorcowego",
  "field.pontos_umidade.column.s_temperatura.label":
    "Odchylenie standardowe odczytów termometru wzorcowego",
  "field.pontos_umidade.column.n_temperatura.label":
    "Liczba odczytów termometru wzorcowego",
  "field.pontos_umidade.column.correcao_termometro.label":
    "Poprawka ze świadectwa termometru wzorcowego",
  "field.pontos_umidade.column.incerteza_termometro.label":
    "Niepewność rozszerzona ze świadectwa termometru wzorcowego (U)",
  "field.pontos_umidade.column.k_termometro.label":
    "Współczynnik k ze świadectwa termometru wzorcowego",
  "field.pontos_umidade.column.ponto_orvalho.label":
    "Średni punkt rosy (lub szronu) wzorcowego higrometru punktu rosy",
  "field.pontos_umidade.column.s_orvalho.label":
    "Odchylenie standardowe odczytów higrometru punktu rosy",
  "field.pontos_umidade.column.n_orvalho.label":
    "Liczba odczytów higrometru punktu rosy",
  "field.pontos_umidade.column.correcao_espelho.label":
    "Poprawka ze świadectwa higrometru punktu rosy",
  "field.pontos_umidade.column.incerteza_espelho.label":
    "Niepewność rozszerzona ze świadectwa higrometru punktu rosy (U)",
  "field.pontos_umidade.column.k_espelho.label":
    "Współczynnik k ze świadectwa higrometru punktu rosy",
  "field.pontos_umidade.column.inomogeneidade_t.label":
    "Przestrzenna niejednorodność temperatury w komorze (półszerokość)",
  "field.pontos_umidade.column.instabilidade_t.label":
    "Czasowa niestabilność temperatury w komorze (półszerokość)",
  "field.pontos_umidade.column.radiacao.label":
    "Wpływ promieniowania na temperaturę (półszerokość)",
  "field.pontos_umidade.column.inomogeneidade_td.label":
    "Przestrzenna niejednorodność punktu rosy w komorze (półszerokość)",
  "field.pontos_umidade.column.instabilidade_td.label":
    "Czasowa niestabilność punktu rosy w komorze (półszerokość)",
  "field.pontos_umidade.column.leitura_ur.label":
    "Średnia wskazana wilgotność względna",
  "field.pontos_umidade.column.s_ur.label":
    "Odchylenie standardowe odczytów przyrządu",
  "field.pontos_umidade.column.n_ur.label": "Liczba odczytów przyrządu",
  "field.pontos_umidade.column.histerese_ur.label":
    "Różnica między wskazaniem malejącym i rosnącym (0 bez sekwencji histerezy)",
  "field.resolucao_termometro.label": "Rozdzielczość termometru wzorcowego",
  "field.interpolacao_termometro.label":
    "Interpolacja między punktami wzorcowania termometru wzorcowego (półszerokość)",
  "field.deriva_termometro.label":
    "Dryf termometru wzorcowego od wzorcowania (półszerokość)",
  "field.conexao_termometro.label":
    "Technika podłączenia termometru wzorcowego (półszerokość)",
  "field.termoeletrica_termometro.label":
    "Pasożytnicze napięcia termoelektryczne termometru wzorcowego (półszerokość)",
  "field.dissipacao_termometro.label":
    "Odprowadzanie ciepła termometru wzorcowego (półszerokość)",
  "field.autoaquecimento_termometro.label":
    "Samonagrzewanie termometru wzorcowego (półszerokość)",
  "field.histerese_termometro.label":
    "Histereza termometru wzorcowego (półszerokość)",
  "field.resolucao_espelho.label": "Rozdzielczość higrometru punktu rosy",
  "field.interpolacao_espelho.label":
    "Interpolacja między punktami wzorcowania higrometru punktu rosy (półszerokość)",
  "field.deriva_espelho.label":
    "Dryf higrometru punktu rosy od wzorcowania (półszerokość)",
  "field.repetibilidade_espelho.label":
    "Powtarzalność higrometru punktu rosy (półszerokość)",
  "field.coef_ambiente_espelho.label":
    "Zależność mierzonego punktu rosy od temperatury otoczenia głowicy pomiarowej",
  "field.faixa_ambiente_espelho.label":
    "Zakres temperatury otoczenia objęty wzorcowaniem głowicy (półszerokość)",
  "field.perda_pressao.label":
    "Spadek ciśnienia w linii próbkującej higrometru punktu rosy",
  "field.incerteza_perda_pressao.label":
    "Niepewność spadku ciśnienia (półszerokość)",
  "field.sensibilidade_pressao.label":
    "Czułość punktu rosy na ciśnienie przy lustrze",
  "field.resolucao_ur.label": "Rozdzielczość wskazania wilgotności przyrządu",
  "field.dissipacao_item.label":
    "Odprowadzanie ciepła czujnika przyrządu (półszerokość)",
  "field.autoaquecimento_item.label":
    "Samonagrzewanie czujnika przyrządu (półszerokość)",
  "field.aproximacao_formula.label":
    "Błąd równania prężności pary i zaokrąglenie obliczonej RH (półszerokość)",
  "formula.ur_referencia.label": "RH odniesienia",
  "model.temperatura_gas.label": "Temperatura gazu w komorze (T_S)",
  "model.temperatura_gas.quantity.T_i.label":
    "Średnia odczytów termometru wzorcowego",
  "model.temperatura_gas.quantity.dT_cal.label":
    "Wzorcowanie termometru wzorcowego",
  "model.temperatura_gas.quantity.dT_res.label":
    "Rozdzielczość termometru wzorcowego",
  "model.temperatura_gas.quantity.dT_int.label":
    "Interpolacja między punktami wzorcowania",
  "model.temperatura_gas.quantity.dT_dri.label": "Dryf termometru wzorcowego",
  "model.temperatura_gas.quantity.dT_con.label": "Technika podłączenia",
  "model.temperatura_gas.quantity.dT_thv.label":
    "Pasożytnicze napięcia termoelektryczne",
  "model.temperatura_gas.quantity.dT_htd.label":
    "Odprowadzanie ciepła termometru wzorcowego",
  "model.temperatura_gas.quantity.dT_sht.label":
    "Samonagrzewanie termometru wzorcowego",
  "model.temperatura_gas.quantity.dT_hys.label":
    "Histereza termometru wzorcowego",
  "model.temperatura_gas.quantity.dT_inho.label":
    "Przestrzenna niejednorodność temperatury w komorze",
  "model.temperatura_gas.quantity.dT_rad.label": "Wpływ promieniowania",
  "model.temperatura_gas.quantity.dT_insta.label":
    "Czasowa niestabilność temperatury w komorze",
  "model.ponto_orvalho_camara.label": "Punkt rosy w komorze (T_d,S)",
  "model.ponto_orvalho_camara.quantity.Td_i.label":
    "Średnia odczytów higrometru punktu rosy",
  "model.ponto_orvalho_camara.quantity.dTd_cal.label":
    "Wzorcowanie higrometru punktu rosy",
  "model.ponto_orvalho_camara.quantity.dTd_res.label":
    "Rozdzielczość higrometru punktu rosy",
  "model.ponto_orvalho_camara.quantity.dTd_int.label":
    "Interpolacja między punktami wzorcowania",
  "model.ponto_orvalho_camara.quantity.dTd_dri.label":
    "Dryf higrometru punktu rosy",
  "model.ponto_orvalho_camara.quantity.dTd_rep.label":
    "Powtarzalność higrometru punktu rosy",
  "model.ponto_orvalho_camara.quantity.c_amb.label":
    "Zależność od temperatury otoczenia głowicy",
  "model.ponto_orvalho_camara.quantity.dT_amb.label":
    "Temperatura otoczenia głowicy",
  "model.ponto_orvalho_camara.quantity.c_p.label":
    "Czułość punktu rosy na ciśnienie",
  "model.ponto_orvalho_camara.quantity.dp_linha.label":
    "Spadek ciśnienia w linii próbkującej",
  "model.ponto_orvalho_camara.quantity.dTd_inho.label":
    "Przestrzenna niejednorodność punktu rosy w komorze",
  "model.ponto_orvalho_camara.quantity.dTd_inst.label":
    "Czasowa niestabilność punktu rosy w komorze",
  "model.ur_camara.label": "RH odniesienia w komorze (U_w,S)",
  "model.ur_camara.quantity.T_S.label": "Temperatura gazu w komorze",
  "model.ur_camara.quantity.Td_S.label": "Punkt rosy w komorze",
  "model.ur_camara.quantity.dU_formula.label":
    "Równanie prężności pary i zaokrąglenie",
  "model.erro_ur.label": "Błąd wskazania RH (E)",
  "model.erro_ur.quantity.U_i.label": "Średnia wskazań przyrządu",
  "model.erro_ur.quantity.dU_res.label": "Rozdzielczość wskazania przyrządu",
  "model.erro_ur.quantity.dU_hys.label": "Histereza przyrządu",
  "model.erro_ur.quantity.dT_htd_x.label":
    "Odprowadzanie ciepła czujnika przyrządu",
  "model.erro_ur.quantity.dT_sht_x.label": "Samonagrzewanie czujnika przyrządu",
  "model.erro_ur.quantity.T_S.label": "Temperatura gazu w komorze",
  "model.erro_ur.quantity.Td_S.label": "Punkt rosy w komorze",
  "model.erro_ur.quantity.dU_formula.label":
    "Równanie prężności pary i zaokrąglenie",
  "certificate.section.0.title": "METODA",
  "certificate.section.0.paragraph.0":
    "Przyrząd wzorcuje się przez porównanie w komorze klimatycznej razem z termometrem wzorcowym i wzorcowym higrometrem punktu rosy, według wytycznych DKD-R 5-8. RH odniesienia oblicza się z temperatury gazu i punktu rosy w komorze, skorygowanych według świadectw wzorców, a dla punktu rosy także o spadek ciśnienia w linii próbkującej, z równania prężności pary nasyconej nad wodą w skali ITS-90 (Hardy, 1998): RH = 100 · e_w(T_d) / e_w(T). Błąd wskazania wynosi E = wskazana RH − RH odniesienia. Poniżej punktu rosy 0 °C na lustrze może być rosa lub szron; operator podaje, które, a ciśnienie pary w liczniku to ciśnienie według Hardy’ego nad wodą lub nad lodem, e_i(T_f), zależnie od tej warstwy (DKD-R 5-8, 5.3.3); wilgotność względna odnosi się do nasycenia nad wodą.",
  "certificate.section.1.title": "OZNACZENIA",
  "certificate.section.1.item.0.term": "e_w",
  "certificate.section.1.item.0.definition":
    "Prężność pary nasyconej nad wodą (Hardy, 1998, skala ITS-90).",
  "certificate.section.1.item.1.term": "T",
  "certificate.section.1.item.1.definition": "Temperatura gazu w komorze.",
  "certificate.section.1.item.2.term": "T_d",
  "certificate.section.1.item.2.definition": "Punkt rosy w komorze.",
  "certificate.section.1.item.3.term": "E",
  "certificate.section.1.item.3.definition":
    "Błąd wskazania RH (wskazana − odniesienia).",
  "certificate.section.1.item.4.term": "U",
  "certificate.section.1.item.4.definition":
    "Niepewność rozszerzona (U = k·u_c), z k podanym wraz z wynikiem.",
  "certificate.section.2.title": "NIEPEWNOŚĆ POMIARU",
  "certificate.section.2.paragraph.0":
    "Złożoną niepewność standardową wyznaczono zgodnie z wytycznymi DKD-R 5-8 i EA-4/02, propagując przez równanie RH niepewności temperatury gazu i punktu rosy w komorze (średnia odczytów wzorców, świadectwa, rozdzielczość, interpolacja, dryf i inne wpływy wzorców, przestrzenna jednorodność i czasowa stabilność komory, promieniowanie, zależność od otoczenia i spadek ciśnienia higrometru punktu rosy) oraz dodając niepewność równania prężności pary i udziały przyrządu (średnia odczytów, rozdzielczość, histereza, odprowadzanie ciepła i samonagrzewanie).",
  "certificate.section.2.paragraph.1":
    "Niepewność rozszerzona wynosi U = k·u_c, przy czym współczynnik rozszerzenia k wyznaczono na podstawie efektywnej liczby stopni swobody (Welch–Satterthwaite) i rozkładu t-Studenta dla prawdopodobieństwa rozszerzenia wynoszącego około 95,45 % (EA-4/02 Załącznik E). Przy wielu odczytach k wynosi 2,00, czyli współczynnik stosowany w DKD-R 5-8; przy niewielu odczytach k rośnie, jak wytyczne zalecają dla dziesięciu lub mniej odczytów.",
  "certificate.section.2.paragraph.2":
    "Histereza przyrządu jest uwzględniana tylko wtedy, gdy sekwencja wzorcowania ją bada (punkty rosnące i malejące); zastosowana sekwencja jest podana w świadectwie.",
  "certificate.section.3.item.0":
    "Wyniki odnoszą się wyłącznie do wzorcowanego przyrządu w chwili wzorcowania.",
  "certificate.section.3.item.1":
    "Niniejsze świadectwo nie ma zastosowania do celów metrologii prawnej.",
  "scenario.camara_80ur_dkd_r_5_8.label":
    "DKD-R 5-8, Załącznik A, komora klimatyczna: 80 %rh przy 20 °C, 60 odczytów każdego przyrządu",
  "scenario.camara_80ur_tres_leituras.label":
    "Ten sam punkt z trzema odczytami przyrządu i odchyleniem standardowym 1,2 %rh: k pochodzi z rozkładu t",
  "governance.summary":
    "Wzorcowanie higrometru w zakresie wilgotności względnej przez porównanie w komorze klimatycznej z termometrem wzorcowym i wzorcowym higrometrem punktu rosy, tak jak opisują je wytyczne DKD-R 5-8; budżet odtwarza przykład komory klimatycznej z ich Załącznika A. Wytyczne Cgcre dla temperatury i wilgotności (DOQ-CGCRE-009) wymagają komory klimatycznej lub generatora wilgotności i nie podają przykładu dla wilgotności. PROJEKT oczekujący na przegląd metrologiczny.",
  "governance.measurand":
    "E = wskazana RH − RH odniesienia; RH odniesienia = 100·e_w(T_d,S)/e_w(T_S), gdzie T_S i T_d,S to temperatura gazu i punkt rosy w komorze (DKD-R 5-8)",
  "governance.source.0.section":
    "Załącznik A, wzorcowanie w komorze klimatycznej (Tabele 4–7); urządzenie do wzorcowania; elektroniczne obiekty wzorcowania; sekwencje wzorcowania",
  "governance.source.0.title": "DKD-R 5-8",
  "governance.source.0.edition":
    "10/2019, rewizja 0 (PTB, DOI 10.7795/550.20190214EN)",
  "governance.source.1.section":
    "higrometry wzorcowane w komorze klimatycznej lub generatorze wilgotności; higrometr kondensacyjny jako odniesienie; ocena rozkładu i stabilności komory",
  "governance.source.1.title": "DOQ-CGCRE-009",
  "governance.source.1.edition": "rewizja 07 (kwiecień 2020)",
  "governance.source.2.section":
    "prężność pary nasyconej nad wodą, współczynniki ITS-90 g0–g7",
  "governance.source.2.title":
    "Hardy, ITS-90 formulations for vapor pressure, frostpoint temperature, dewpoint temperature, and enhancement factors in the range −100 to +100 °C",
  "governance.source.2.edition":
    "Third International Symposium on Humidity & Moisture, 1998",
  "governance.source.3.section": "Załącznik E (równ. E.1 + Tabela E.1)",
  "governance.source.3.title": "EA-4/02",
  "governance.source.3.edition": "M:2022",
  "governance.conformance.0.ref": "DKD-R 5-8, Załącznik A (model)",
  "governance.conformance.0.note":
    "Wytyczne liczą w czterech krokach, każdy z własnym budżetem: temperatura gazu w komorze (Tabela 4), punkt rosy w komorze (Tabela 5), RH odniesienia obliczona z obu (Tabela 6) i błąd wskazania przyrządu (Tabela 7). Metoda ma jeden model pomiaru na krok, a dwa ostatnie odczytują wcześniejsze: silnik ocenia je razem, z kowariancjami, tak że niepewność błędu jest propagacją wszystkich udziałów podstawowych.",
  "governance.conformance.1.ref": "DKD-R 5-8 (komora klimatyczna)",
  "governance.conformance.1.note":
    "Przestrzenna jednorodność i czasowa stabilność komory wchodzą osobno dla temperatury i dla punktu rosy, każda o rozkładzie prostokątnym z największą różnicą względem punktu odniesienia w objętości wzorcowania i największą zmianą w ciągu 30 min po ustaleniu się stanu; promieniowanie wchodzi przez różnicę między termometrami o różnej emisyjności. Są to wartości z charakteryzacji komory, dla każdego punktu.",
  "governance.conformance.2.ref": "DKD-R 5-8 (wzorce)",
  "governance.conformance.2.note":
    "Termometr wzorcowy: średnia odczytów (typ A), świadectwo (poprawka i U/k), rozdzielczość, interpolacja między punktami wzorcowania, dryf, technika podłączenia, napięcia termoelektryczne, odprowadzanie ciepła, samonagrzewanie i histereza. Higrometr punktu rosy: średnia, świadectwo, rozdzielczość, interpolacja, dryf, powtarzalność, zależność od temperatury otoczenia głowicy i spadek ciśnienia w linii próbkującej, skorygowany i z jego niepewnością.",
  "governance.conformance.3.ref": "DKD-R 5-8 i Hardy (1998) (równanie RH)",
  "governance.conformance.3.note":
    "RH odniesienia wynosi 100·e_w(T_d)/e_w(T), z równaniem Wexlera dla prężności pary nasyconej nad wodą i współczynnikami ITS-90 według Hardy’ego (1998). Z nim przykład z wytycznych daje 79,28 %rh, jak podaje Tabela 6; wzór Magnusa, którego używała metoda, dawał 79,31 %rh. Współczynnik wzmocnienia skraca się w stosunku przy tym samym ciśnieniu (wytyczne pomijają go z tego samego powodu). Niepewność równania i zaokrąglenie obliczonej RH wchodzą jako jeden składnik o rozkładzie prostokątnym, 0,1 %rh w przykładzie z wytycznych. Czułości są pochodnymi równania w punkcie: 4,91 i 5,06 %rh/K przy 19,94 °C, gdzie wytyczne podają dla temperatury 4,92 %rh/K, wyznaczone przy 20 °C; udziały (0,66 i 0,42 %rh) są takie jak w wytycznych.",
  "governance.conformance.4.ref": "DKD-R 5-8 (temperatury skorelowane)",
  "governance.conformance.4.note":
    "W metodzie temperatura gazu i punkt rosy pochodzą z dwóch niezależnych przyrządów, jak w wytycznych. Gdy ten sam termometr lub to samo wzorcowanie wchodzi do obu pomiarów, wspólny składnik jest wielkością, którą oba modele współdzielą (edytor modeli pozwala zadeklarować ją jako współdzieloną), a kowariancja obu temperatur wchodzi do RH odniesienia.",
  "governance.conformance.5.ref": "DKD-R 5-8 (przyrząd)",
  "governance.conformance.5.note":
    "Z przyrządu wchodzą: średnia odczytów (typ A, z liczbą odczytów), rozdzielczość, histereza (półszerokość równa połowie różnicy między wskazaniem malejącym i rosnącym, gdy sekwencja ją bada; zero w sekwencjach, które jej nie badają), odprowadzanie ciepła i samonagrzewanie czujnika, oba propagowane przez czułość RH na temperaturę.",
  "governance.conformance.6.ref":
    "DKD-R 5-8 i EA-4/02 (współczynnik rozszerzenia)",
  "governance.conformance.6.note":
    "Wytyczne przyjmują k = 2 przy 60 odczytach każdego przyrządu i mówią, że przy dziesięciu lub mniej odczytach może być potrzebny współczynnik z rozkładu t. Gdy odczyty są danymi, stałe k = 2 przestaje obowiązywać przy niewielu odczytach (EA-4/02); metoda deklaruje prawdopodobieństwo 95,45 % i regułę obciętą, a k pochodzi z rozkładu t przy efektywnej liczbie stopni swobody: 2,00 w przykładzie z wytycznych, więcej przy trzech odczytach.",
  "governance.conformance.7.ref": "EA-4/02 i NIT-DICLA-021 (stopnie swobody k)",
  "governance.conformance.7.note":
    "Zadeklarowana reguła dla stopni swobody współczynnika rozszerzenia: obcięta. Współczynnik k rozkładu t przyjmuje się przy efektywnych stopniach swobody obciętych do najbliższej mniejszej liczby całkowitej, jak przepisują EA-4/02 i NIT-DICLA-021 przy odczycie ich tablicy współczynników rozszerzenia i jak dopuszcza GUM; świadectwo drukuje tę liczbę całkowitą. Ta metoda jest napisana dla laboratoriów akredytowanych według zasad EA lub Cgcre; poza nimi GUM dopuszcza też regułę ułamkową, którą laboratorium może zadeklarować w metodzie.",
  "governance.verificar.0.ref": "DKD-R 5-8 (komora klimatyczna)",
  "governance.verificar.0.item":
    "WARTOŚCI do podania dla każdego punktu: przestrzenna niejednorodność i czasowa niestabilność temperatury i punktu rosy oraz wpływ promieniowania, z charakteryzacji komory w objętości wzorcowania. Nie używaj wartości z przykładu.",
  "governance.verificar.1.ref": "DKD-R 5-8 (wzorce)",
  "governance.verificar.1.item":
    "Poprawki i niepewności rozszerzone wzorców pochodzą z ich świadectw w danym punkcie; składniki rozdzielczości, interpolacji, dryfu i inne wpływy wzorców pochodzą z historii i badań laboratorium.",
  "governance.verificar.2.ref": "DKD-R 5-8 (przyrząd)",
  "governance.verificar.2.item":
    "Samonagrzewanie i odprowadzanie ciepła czujnika: wyznacz je tak, jak opisują wytyczne (odczyty zaraz po włączeniu i po 30 min lub przy różnych prędkościach przepływu; stopniowe wysuwanie czujnika). Gdy czujnik i 1 m kabla są wewnątrz komory, odprowadzanie ciepła może wynosić zero.",
  "governance.verificar.3.ref": "DKD-R 5-8 (sekwencje)",
  "governance.verificar.3.item":
    "Histereza: podaj różnicę między wskazaniem malejącym i rosnącym, gdy sekwencja ją bada; gdy wskazaniem jest średnia z obu kierunków, połowa tej różnicy wchodzi jako półszerokość rozkładu prostokątnego. W sekwencjach bez powrotu podaj 0 i zadeklaruj sekwencję w świadectwie.",
  "governance.verificar.4.ref": "Hardy (1998)",
  "governance.verificar.4.item":
    "Gdy lustro ma od −36 °C do 0 °C, może na nim być rosa (przechłodzona woda) lub szron (lód): podaj warstwę (1 lub 2), a wilgotność odniesienia używa odpowiednio równania Hardy’ego nad wodą lub nad lodem, zawsze w odniesieniu do nasycenia nad wodą. Zapewnij fazę na lustrze (na przykład schładzając je poniżej −36 °C i nie dopuszczając potem do przekroczenia 0 °C) lub dodaj do budżetu możliwy błąd.",
  "governance.verificar.5.item":
    "Pole procedureCode zawiera kreskę (—) jako symbol zastępczy; zdefiniuj kod procedury laboratorium w treści świadectwa.",
  "governance.omitted.0.appliesWhen":
    "punkt rosy między −36 °C a 0 °C bez procedury zapewniającej fazę",
  "governance.omitted.0.ref": "DKD-R 5-8 (rosa lub szron)",
  "governance.omitted.0.component":
    "Możliwy błąd równania, gdy nie można zapewnić fazy na lustrze",
  "governance.omitted.1.appliesWhen":
    "wzorcowanie poza komorą klimatyczną z termometrem i higrometrem punktu rosy",
  "governance.omitted.1.ref": "DKD-R 5-8 (generator wilgotności)",
  "governance.omitted.1.component":
    "Odniesienie z generatora dwuciśnieniowego lub mieszania strumieni albo z roboczych wzorców RH, z własnymi składnikami każdego z nich (Załącznik A, drugi i trzeci przykład)",
  "governance.omitted.2.appliesWhen":
    "różne ciśnienia przy lustrze i w komorze poza skorygowanym spadkiem ciśnienia",
  "governance.omitted.2.ref": "DKD-R 5-8 (ciśnienie bezwzględne)",
  "governance.omitted.2.component":
    "Ciśnienie bezwzględne we współczynnikach wzmocnienia, które wytyczne pomijają ze względu na bardzo małe czułości",
  "governance.omitted.3.appliesWhen":
    "przyrząd odczytywany przez wyjście analogowe",
  "governance.omitted.3.ref": "DKD-R 5-8 (sygnały analogowe)",
  "governance.omitted.3.component":
    "Multimetr i skalowanie przyrządu z wyjściem analogowym (4 mA do 20 mA, 0 V do 10 V)",
  "governance.workedExample.source":
    "DKD-R 5-8 (10/2019), Załącznik A, wzorcowanie w komorze klimatycznej przy 80 %rh i 20 °C, Tabele 4–7; cyfry podane w wytycznych (temperatura, punkt rosy, RH odniesienia, ich niepewności, błąd, u i U) sprawdza się z niezależnym odniesieniem packages/method-templates/reference/independent-reference.py",
  "field.camada_espelho.label":
    "Warstwa na lustrze w punktach poniżej 0 °C (0 = niepodana; 1 = rosa, woda; 2 = szron, lód)",
  "formula.geada_ponto.label":
    "Szron na lustrze w tym punkcie (1 = szron, 0 = rosa)",
  "formula.orvalho_corrigido.label":
    "Punkt rosy skorygowany o lustro i spadek ciśnienia",
  "formula.temperatura_corrigida.label":
    "Temperatura gazu skorygowana według świadectwa",
  "model.ur_camara.quantity.G.label": "Szron na lustrze (1) lub rosa (0)",
  "model.erro_ur.quantity.G.label": "Szron na lustrze (1) lub rosa (0)",
  "validation.camada_informada.message":
    "Jest punkt rosy poniżej 0 °C: podaj, czy na lustrze była rosa, woda (1), czy szron, lód (2). Każda faza ma własne równanie ciśnienia pary, a niewłaściwe przesuwa wilgotność odniesienia o kilka procent.",
  "validation.camada_valida.message":
    "Warstwa na lustrze to 1 (rosa, woda) lub 2 (szron, lód).",
};
