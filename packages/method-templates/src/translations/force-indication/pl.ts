import type { TemplateTranslation } from "../../types";

export const pl: TemplateTranslation = {
  name: "Wzorcowanie przyrządu do pomiaru siły w zastosowaniach przemysłowych przez bezpośrednie porównanie",
  description:
    "Wzorcowanie przyrządu do pomiaru siły w zastosowaniach przemysłowych (siłomierz, przetwornik siły ze wskaźnikiem, wskaźnik siły maszyny wytrzymałościowej) przez bezpośrednie porównanie przy rosnących siłach z siłą odniesienia (maszyna siłowa lub wywzorcowany przyrząd pośredniczący), w trzech seriach, tak jak EURAMET cg-4 v3.0 traktuje wzorcowanie maszyn wytrzymałościowych według ISO 7500-1 (Załącznik B). Błąd wskazania E = średnia z trzech serii − siła odniesienia. Niepewność według równania (30) cg-4: powtarzalność (odchylenie standardowe średniej z serii), rozdzielczość przy zerze i przy przyłożonej sile oraz udziały wzorca (wzorcowanie, temperatura, dryf i przybliżenie równania interpolacyjnego, równanie (32)). Nie jest to klasyfikacja przyrządu pośredniczącego według ISO 376, której ta metoda nie wykonuje. Współczynnik rozszerzenia k według Welcha–Satterthwaite’a i rozkładu t-Studenta przy 95,45 %. Projekt oczekujący na przegląd metrologiczny.",
  "field.pontos_forca.label": "Punkty wzorcowania siły",
  "field.pontos_forca.column.valor_referencia.label": "Siła odniesienia",
  "field.pontos_forca.column.incerteza_referencia.label":
    "Niepewność rozszerzona siły odniesienia (U)",
  "field.pontos_forca.column.k_referencia.label":
    "Współczynnik k ze świadectwa wzorca",
  "field.pontos_forca.column.resolucao_zero.label":
    "Rozdzielczość wskaźnika przy zerze",
  "field.pontos_forca.column.resolucao.label":
    "Rozdzielczość wskaźnika przy przyłożonej sile",
  "field.pontos_forca.column.u_aproximacao.label":
    "Niepewność standardowa przybliżenia równania interpolacyjnego wzorca",
  "field.pontos_forca.column.leitura_1.label": "Wskazanie w serii 1",
  "field.pontos_forca.column.leitura_2.label": "Wskazanie w serii 2",
  "field.pontos_forca.column.leitura_3.label": "Wskazanie w serii 3",
  "field.deriva_padrao.label":
    "Największa względna zmiana czułości wzorca między dwoma kolejnymi wzorcowaniami",
  "field.coef_temperatura_padrao.label":
    "Współczynnik temperaturowy czułości wzorca",
  "field.diferenca_temperatura.label":
    "Różnica między temperaturą tego wzorcowania a temperaturą wzorcowania wzorca",
  "model.erro_forca.label": "Błąd wskazania (E)",
  "model.erro_forca.quantity.F_i.label": "Średnia wskazań w trzech seriach",
  "model.erro_forca.quantity.F_ref.label": "Siła odniesienia",
  "model.erro_forca.quantity.dF_res_zero.label":
    "Rozdzielczość wskaźnika przy zerze",
  "model.erro_forca.quantity.dF_res_carga.label":
    "Rozdzielczość wskaźnika przy przyłożonej sile",
  "model.erro_forca.quantity.dF_temperatura.label": "Temperatura wzorca",
  "model.erro_forca.quantity.dF_deriva.label": "Dryf czułości wzorca",
  "model.erro_forca.quantity.dF_aproximacao.label":
    "Przybliżenie równania interpolacyjnego wzorca",
  "certificate.section.0.title": "METODA",
  "certificate.section.0.paragraph.0":
    "Wzorcowanie wykonuje się przez bezpośrednie porównanie siły odniesienia ze wskazaniem przyrządu, przy rosnących siłach, w trzech seriach. Błąd wskazania wynosi E = średnia wskazań w trzech seriach − siła odniesienia, tak jak EURAMET cg-4 v3.0 traktuje wzorcowanie przyrządów do pomiaru siły w zastosowaniach przemysłowych (rozdział 7.2 i Załącznik B). To wzorcowanie nie klasyfikuje przyrządu według ISO 376.",
  "certificate.section.1.title": "OZNACZENIA",
  "certificate.section.1.item.0.term": "F_ref",
  "certificate.section.1.item.0.definition": "Siła odniesienia.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Błąd wskazania (średnia wskazań − F_ref).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Niepewność rozszerzona (U = k·u_c), z k podanym wraz z wynikiem.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Współczynnik rozszerzenia z rozkładu t-Studenta dla ≈95,45% (Welch–Satterthwaite); zmienia się wraz z efektywną liczbą stopni swobody.",
  "certificate.section.2.title": "NIEPEWNOŚĆ POMIARU",
  "certificate.section.2.paragraph.0":
    "Złożoną niepewność standardową wyznaczono zgodnie z EURAMET cg-4 v3.0, równania (30)–(32), oraz EA-4/02, łącząc metodą pierwiastka z sumy kwadratów powtarzalność (odchylenie standardowe średniej z trzech serii), rozdzielczość wskaźnika przy zerze i przy przyłożonej sile, niepewność siły odniesienia (U/k ze świadectwa wzorca), wpływ temperatury i dryf czułości wzorca oraz przybliżenie jego równania interpolacyjnego.",
  "certificate.section.2.paragraph.1":
    "Niepewność rozszerzona wynosi U = k·u_c, przy czym współczynnik rozszerzenia k wyznaczono na podstawie efektywnej liczby stopni swobody (Welch–Satterthwaite) i rozkładu t-Studenta dla prawdopodobieństwa rozszerzenia wynoszącego około 95,45 % (EA-4/02 Załącznik E). Ponieważ powtarzalność pochodzi z trzech serii (mniej niż dziesięć obserwacji), stały współczynnik k = 2 nie ma zastosowania (EA-4/02 §5.3): k dąży do 2, gdy przeważają składniki typu B, i rośnie, gdy przeważa powtarzalność. Gdy dominuje udział o rozkładzie prostokątnym (pozostałe łącznie nie przekraczają 0,3 jego wartości), k jest współczynnikiem rozkładu prostokątnego, 1,65 dla 95 % (EA-4/02 §S9.14). Metoda przyjmuje współczynnik rozkładu tylko wtedy, gdy przedział, który on daje, pokrywa deklarowane prawdopodobieństwo z dokładnością do 0,5 punktu procentowego (dla składowej prostokątnej przy 95,45 %, gdy pozostałe razem wynoszą co najwyżej 0,114 jej wartości); w przeciwnym razie zachowuje współczynnik Studenta, a świadectwo podaje, że przedział pokrywa więcej niż deklarowane prawdopodobieństwo.",
  "certificate.section.2.paragraph.2":
    "Wyniki dotyczą rosnących sił i sposobu obciążania (rozciąganie lub ściskanie) zastosowanego przy wzorcowaniu. Udziały wynikające z późniejszego użytkowania przyrządu (odwracalność przy malejących siłach, warunki wprowadzania siły, składowe pasożytnicze, profil czas–obciążenie, wskaźnik zastępczy, siła dynamiczna, wpływy elektromagnetyczne; EURAMET cg-4 rozdział 7.1) nie są częścią tej niepewności wzorcowania.",
  "certificate.section.3.item.0":
    "Wyniki odnoszą się wyłącznie do wzorcowanego przyrządu w chwili wzorcowania.",
  "certificate.section.3.item.1":
    "Niniejsze świadectwo nie ma zastosowania do celów metrologii prawnej.",
  "scenario.ponto_2kN_cg4_anexo_b.label":
    "Punkt 2 kN z Załącznika B EURAMET cg-4: błędy trzech serii z przewodnika (0,43 %, 0,41 % i 0,49 %), średni błąd 0,443 % (przewodnik podaje 0,44 %) i powtarzalność 0,024 %",
  "scenario.ponto_1kN_repeti_domina.label":
    "Punkt 1 kN z U wzorca 0,01 N i wzorcem bez dryfu i wpływu temperatury: dominuje powtarzalność",
  "governance.summary":
    "Wzorcowanie przyrządu do pomiaru siły w zastosowaniach przemysłowych przez bezpośrednie porównanie, przy rosnących siłach i w trzech seriach, tak jak EURAMET cg-4 v3.0 traktuje wzorcowanie według ISO 7500-1 (równania 30–32, Załącznik B). Budżet odtwarza budżet z Załącznika B przewodnika. Nie obejmuje klasyfikacji przyrządów pośredniczących według ISO 376. PROJEKT oczekujący na przegląd metrologiczny.",
  "governance.measurand":
    "E = średnia wskazań w trzech seriach − siła odniesienia (EURAMET cg-4 v3.0)",
  "governance.source.0.section": "równania (30)–(32); Załącznik B",
  "governance.source.0.title": "EURAMET cg-4",
  "governance.source.0.edition": "v3.0 (02/2022)",
  "governance.source.1.section": "Załącznik E (równ. E.1 + Tabela E.1)",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref":
    "cg-4 v3.0, rozdziały 6 i 7 (które wzorcowanie)",
  "governance.conformance.0.note":
    "cg-4 omawia dwa przypadki wzorcowania przyrządów. Wzorcowanie przyrządu pośredniczącego według ISO 376 obejmuje sześć serii z obrotami o 120°, serie malejące, próbę pełzania, błąd zera i dopasowane równanie interpolacyjne, a jego niepewność sumuje osiem składowych (równanie 15), przy k = 2 opartym na co najmniej 32 ugięciach. Wzorcowanie przyrządu w zastosowaniach przemysłowych względem siły odniesienia (ISO 7500-1, Załącznik B) obejmuje trzy serie rosnące i niepewność z równania (30). Ta metoda to drugi przypadek.",
  "governance.conformance.1.ref": "cg-4 v3.0 równ. (30) i (31)",
  "governance.conformance.1.note":
    "W = k·√(w_rep² + w_res² + w_std²). w_rep to odchylenie standardowe średniej błędu w trzech seriach (typ A, ν = 2). w_res sumuje rozdzielczość przy zerze i przy przyłożonej sile, każdą podzieloną przez √12 (rozkład prostokątny o półszerokości r/2).",
  "governance.conformance.2.ref": "cg-4 v3.0 równ. (32)",
  "governance.conformance.2.note":
    "w_std = √(w_cal² + w_temp² + w_drift² + w_approx²): niepewność siły odniesienia (U/k ze świadectwa wzorca), wpływ temperatury (współczynnik temperaturowy wzorca razy różnica względem temperatury jego wzorcowania, rozkład prostokątny), dryf (największa zmiana czułości wzorca między dwoma kolejnymi wzorcowaniami, rozkład prostokątny) i przybliżenie równania interpolacyjnego wzorca (zero, gdy wskaźnik stosuje równanie wzorcowania ze świadectwa).",
  "governance.conformance.3.ref": "cg-4 v3.0, Załącznik B",
  "governance.conformance.3.note":
    "Przykładem metody jest punkt 2 kN z Załącznika B przewodnika, ze wskazaniami, które dają błędy trzech serii podane w przewodniku (0,43 %, 0,41 % i 0,49 % z 2000 N: 2008,6 N, 2008,2 N i 2009,8 N): średni błąd wynosi 0,443 % (przewodnik podaje 0,44 %), a powtarzalność 0,024 %, i budżet odtwarza w_res 0,204 %, w_cal 0,160 %, w_temp 0,003 %, w_drift 0,058 %, w_c 0,267 % i W 0,534 % (11 N) przy k = 2. Siły odniesienia każdej serii w Załączniku B pochodzą ze współczynników wzorcowania przyrządu pośredniczącego, których przewodnik nie podaje; dlatego każda seria przyjmuje siłę nominalną jako odniesienie. Dziewięć punktów załącznika sprawdza się w teście.",
  "governance.conformance.4.ref": "cg-4 v3.0 równ. (30) i EA-4/02",
  "governance.conformance.4.note":
    "Załącznik B podwaja w_c (k = 2). Równanie (30) pozostawia k otwarte, a EA-4/02 dopuszcza k = 2 tylko wtedy, gdy żaden składnik typu A nie pochodzi z mniej niż dziesięciu obserwacji; przy trzech seriach ν = 2, dlatego ta metoda przyjmuje k z rozkładu t przy efektywnej liczbie stopni swobody (Welch–Satterthwaite). W przykładzie z Załącznika B powtarzalność jest mała i k = 2,00; gdy dominuje, k sięga 4,5.",
  "governance.conformance.5.ref": "cg-4 v3.0 (powtarzalność łączona)",
  "governance.conformance.5.note":
    "Powtarzalność pochodzi z trzech serii każdego punktu, jak w Załączniku B; przewodnik nie bierze jej z historii przyrządu, a metoda nie deklaruje powtarzalności łączonej.",
  "governance.conformance.6.ref": "EA-4/02 i NIT-DICLA-021 (stopnie swobody k)",
  "governance.conformance.6.note":
    "Zadeklarowana reguła dla stopni swobody współczynnika rozszerzenia: obcięta. Współczynnik k rozkładu t przyjmuje się przy efektywnych stopniach swobody obciętych do najbliższej mniejszej liczby całkowitej, jak przepisują EA-4/02 i NIT-DICLA-021 przy odczycie ich tablicy współczynników rozszerzenia i jak dopuszcza GUM; świadectwo drukuje tę liczbę całkowitą. Ta metoda jest napisana dla laboratoriów akredytowanych według zasad EA lub Cgcre; poza nimi GUM dopuszcza też regułę ułamkową, którą laboratorium może zadeklarować w metodzie.",
  "governance.conformance.7.ref": "EA-4/02 i EURAMET cg-18 (dominujący udział)",
  "governance.conformance.7.note":
    "Zadeklarowany wybór, gdy dominuje jeden udział o rozkładzie prostokątnym, trójkątnym lub w kształcie litery U (pozostałe łącznie nie przekraczają 0,3 jego wartości): współczynnik tego rozkładu. Wynik ma wtedy zasadniczo rozkład tego udziału i metoda efektywnych stopni swobody nie ma zastosowania; k jest współczynnikiem rozkładu dla zadeklarowanego prawdopodobieństwa (1,65 dla prostokątnego przy 95 %), a świadectwo podaje, z którego rozkładu pochodzi. Silnik wskazuje dominujący udział; ekran przeglądu go pokazuje. Metoda przyjmuje współczynnik rozkładu tylko wtedy, gdy przedział, który on daje, pokrywa deklarowane prawdopodobieństwo z dokładnością do 0,5 punktu procentowego (dla składowej prostokątnej przy 95,45 %, gdy pozostałe razem wynoszą co najwyżej 0,114 jej wartości); w przeciwnym razie zachowuje współczynnik Studenta, a świadectwo podaje, że przedział pokrywa więcej niż deklarowane prawdopodobieństwo.",
  "governance.verificar.0.ref": "cg-4 v3.0 równ. (32) (w_cal)",
  "governance.verificar.0.item":
    "Siła odniesienia, niepewność rozszerzona U i współczynnik k wzorca są wypełniane na podstawie wybranego wzorca (edytowalne). Dla przyrządu pośredniczącego U to niepewność siły obliczonej jego równaniem interpolacyjnym przy sile punktu (podana w jego świadectwie); sprawdź ją ze świadectwem przed wystawieniem.",
  "governance.verificar.1.ref": "cg-4 v3.0 (w_drift)",
  "governance.verificar.1.item":
    "WARTOŚĆ do podania: największa względna zmiana czułości wzorca między dwoma kolejnymi wzorcowaniami, w %, przyjęta jako półszerokość rozkładu prostokątnego. Bez historii cg-4 zaleca oszacować ją na podstawie zachowania podobnych wzorców; wpisz 0 tylko dla maszyny obciążników bezpośrednich.",
  "governance.verificar.2.ref": "cg-4 v3.0 równ. (29) (w_temp)",
  "governance.verificar.2.item":
    "WARTOŚĆ do podania: współczynnik temperaturowy czułości wzorca (%/K, ze specyfikacji producenta; równ. 29 podaje go na 10 K) oraz różnica między temperaturą tego wzorcowania a temperaturą wzorcowania wzorca.",
  "governance.verificar.3.ref": "cg-4 v3.0 (rozdzielczość)",
  "governance.verificar.3.item":
    "Rozdzielczość przy zerze i przy przyłożonej sile to rozdzielczość wskaźnika; jeśli odczyt waha się bardziej niż rozdzielczość, użyj połowy zakresu wahań.",
  "governance.verificar.4.ref": "cg-4 v3.0 (przybliżenie równania)",
  "governance.verificar.4.item":
    "u_aproximacao wynosi zero, gdy wskaźnik wzorca stosuje równanie wzorcowania ze swojego świadectwa; gdy interpoluje liniowo między punktami, podaj niepewność standardową tego przybliżenia.",
  "governance.omitted.0.appliesWhen":
    "wzorcowanie przyrządu pośredniczącego do klasyfikacji według ISO 376",
  "governance.omitted.0.ref": "cg-4 v3.0 (ISO 376)",
  "governance.omitted.0.component":
    "Klasyfikacja przyrządu pośredniczącego według ISO 376: odtwarzalność w seriach obróconych o 120° (w₂), powtarzalność w jednym położeniu (w₃), pełzanie (w₅), dryf zera (w₆) i interpolacja (w₈), z dopasowanym równaniem interpolacyjnym i krzywą w_c dopasowaną w zakresie. Metoda ocenia każdy punkt osobno i nie dopasowuje ani równania interpolacyjnego, ani krzywej niepewności: silnik daje jeden wynik skalarny na punkt.",
  "governance.omitted.1.appliesWhen":
    "gdy klient prosi o malejące siły; metoda wzorcuje tylko siły rosnące",
  "governance.omitted.1.ref": "cg-4 v3.0 równ. (27)",
  "governance.omitted.1.component":
    "Odwracalność — w_rev = v/(100 %·√3), z serii malejącej",
  "governance.omitted.2.appliesWhen":
    "wzorzec odczytywany z rozdzielczością niepomijalną względem jego niepewności; dodaj ją w u_aproximacao lub w niepewności wzorca",
  "governance.omitted.2.ref": "cg-4 v3.0 (rozdzielczość wzorca)",
  "governance.omitted.2.component":
    "Rozdzielczość wskaźnika przyrządu pośredniczącego, której Załącznik B nie uwzględnia (pomijalna przy odczycie do 10⁻⁵ mV/V)",
  "governance.omitted.3.appliesWhen":
    "niepewność użytkowa, którą klient oblicza dla warunków użytkowania; nie jest wynikiem tego wzorcowania",
  "governance.omitted.3.ref": "cg-4 v3.0 (późniejsze użytkowanie)",
  "governance.omitted.3.component":
    "Warunki wprowadzania siły, składowe pasożytnicze, profil czas–obciążenie, wskaźnik zastępczy, siła dynamiczna i wpływy elektromagnetyczne przy późniejszym użytkowaniu przyrządu",
  "governance.workedExample.source":
    "EURAMET cg-4 v3.0, Załącznik B, siła nominalna 2 kN, z błędami trzech serii podanymi w przewodniku; udziały, w_c i W tak jak podano (ze współczynnikiem 2 z przewodnika) oraz pozostałe deklarowane liczby sprawdza się z niezależnym odniesieniem packages/method-templates/reference/independent-reference.py",
};
