import type { TemplateTranslation } from "../../types";

export const pl: TemplateTranslation = {
  name: "Wzorcowanie przyrządów do pomiaru siły metodą błędu wskazania",
  description:
    "Wzorcowanie przyrządów do pomiaru siły (siłomierzy/przetworników siły) przez bezpośrednie porównanie z siłą odniesienia. Błąd wskazania E = średni odczyt − wartość odniesienia; niepewność rozszerzona łączy metodą pierwiastka z sumy kwadratów powtarzalność (typ A), rozdzielczość (uwzględnianą dwukrotnie → rozkład trójkątny r/√6), udział wzorca (W_cal/2 z k ze świadectwa), dryf czułości i temperaturę (EURAMET cg-04 równ. 26). Współczynnik rozszerzenia k ze wzoru Welch–Satterthwaite’a + rozkład t-Studenta dla 95,45% (EA-4/02 Załącznik E). Wersja robocza do przeglądu metrologicznego.",
  "field.pontos_forca.label": "Punkty wzorcowania siły",
  "field.pontos_forca.column.valor_referencia.label":
    "Siła odniesienia (wartość umowna)",
  "field.pontos_forca.column.incerteza_referencia.label":
    "Niepewność rozszerzona wzorca (U)",
  "field.pontos_forca.column.k_referencia.label":
    "Współczynnik k ze świadectwa wzorca",
  "field.pontos_forca.column.resolucao.label": "Rozdzielczość przyrządu",
  "field.pontos_forca.column.u_deriva.label":
    "Niepewność dryfu czułości (u_drift)",
  "field.pontos_forca.column.u_temperatura.label":
    "Niepewność od wpływu temperatury (u_TCS)",
  "field.pontos_forca.column.leitura_1.label": "Odczyt 1",
  "field.pontos_forca.column.leitura_2.label": "Odczyt 2",
  "field.pontos_forca.column.leitura_3.label": "Odczyt 3",
  "model.erro_forca.label": "Błąd wskazania (E)",
  "model.erro_forca.quantity.F_i.label": "Średnie wskazanie przyrządu",
  "model.erro_forca.quantity.F_ref.label": "Siła odniesienia",
  "model.erro_forca.quantity.dF_res_zero.label": "Rozdzielczość odczytu zera",
  "model.erro_forca.quantity.dF_res_carga.label":
    "Rozdzielczość odczytu pod obciążeniem",
  "model.erro_forca.quantity.dF_deriva.label": "Dryft czułości",
  "model.erro_forca.quantity.dF_temperatura.label": "Wpływ temperatury",
  "certificate.section.0.title": "METODA",
  "certificate.section.0.paragraph.0":
    "Wzorcowanie wykonuje się przez bezpośrednie porównanie przyłożonej siły odniesienia ze wskazaniem przyrządu. Błąd wskazania wynosi E = średnie wskazanie − wartość odniesienia (EURAMET cg-04 §6 / ISO 376).",
  "certificate.section.1.title": "OZNACZENIA",
  "certificate.section.1.item.0.term": "WU",
  "certificate.section.1.item.0.definition": "Wartość umowna siły odniesienia.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition": "Błąd wskazania (wskazanie − WU).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Niepewność rozszerzona (U = k·u_c), z k podanym wraz z wynikiem.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Współczynnik rozszerzenia z rozkładu t-Studenta dla ≈95,45% (Welch–Satterthwaite); zmienia się wraz z efektywną liczbą stopni swobody.",
  "certificate.section.2.title": "NIEPEWNOŚĆ POMIARU",
  "certificate.section.2.paragraph.0":
    "Niepewność standardową złożoną wyznaczono zgodnie z EURAMET cg-04 §7.1 (równ. 26) i EA-4/02, łącząc metodą pierwiastka z sumy kwadratów udziały powtarzalności (typ A), rozdzielczości (uwzględnianej przy zerze i przy obciążeniu), wzorca odniesienia, dryfu czułości i wpływu temperatury.",
  "certificate.section.2.paragraph.1":
    "Niepewność rozszerzona wynosi U = k·u_c, przy czym współczynnik rozszerzenia k wyznaczono na podstawie efektywnej liczby stopni swobody (Welch–Satterthwaite) i rozkładu t-Studenta dla prawdopodobieństwa rozszerzenia wynoszącego około 95,45% (EA-4/02 Załącznik E). Ponieważ badanie obejmuje 3 odczyty (mniej niż 10 obserwacji), stały współczynnik k = 2 nie ma zastosowania (EA-4/02 §5.3): k dąży do 2, gdy przeważają składniki typu B, i rośnie, gdy przeważa powtarzalność. Gdy dominuje udział prostokątny (pozostałe łącznie nie przekraczają 0,3 jego wartości), k jest współczynnikiem rozkładu prostokątnego, 1,65 dla 95 % (EA-4/02 §S9.14).",
  "certificate.section.2.paragraph.2":
    "Udziały zależne od sytuacji według EURAMET cg-04 §7.1 (odwracalność/histereza, obciążenie końcówek, składowe pasożytnicze/odtwarzalność, profil czas–obciążenie, przybliżenia równania interpolacyjnego, zamienny wskaźnik, siła dynamiczna i oddziaływania elektromagnetyczne) laboratorium uwzględnia, gdy mają zastosowanie — patrz lista „Pominięte składniki” metody, która wskazuje, gdzie i kiedy każdy z nich ma zastosowanie.",
  "certificate.section.3.item.0":
    "Wyniki odnoszą się wyłącznie do wzorcowanego przyrządu w chwili wzorcowania.",
  "certificate.section.3.item.1":
    "Niniejsze świadectwo nie ma zastosowania do celów metrologii prawnej.",
  "scenario.ponto_1kN.label":
    "Punkt 1 kN, U_wzorca 0,5 N (k=2), rozdzielczość 0,1 N",
  "scenario.ponto_1kN_repeti_domina.label":
    "Punkt 1 kN z U_wzorca 0,01 N — dominuje powtarzalność",
  "governance.summary":
    "Wzorcowanie przyrządów do pomiaru siły metodą błędu wskazania (siłomierz / przetwornik siły) przez bezpośrednie porównanie z siłą odniesienia. WERSJA ROBOCZA do przeglądu metrologicznego: modeluje powtarzalność, rozdzielczość (przy zerze i przy obciążeniu), wzorzec odniesienia, dryf i temperaturę; pozostałe udziały z cg-04 zależą od sytuacji (patrz Pominięte składniki).",
  "governance.measurand": "E = średni odczyt − siła odniesienia",
  "governance.source.0.section":
    "równ. (26) + Załącznik A równ. (19) + Załącznik B",
  "governance.source.0.title": "EURAMET cg-04",
  "governance.source.0.edition": "v3.0 (02/2022)",
  "governance.source.1.section": "Załącznik E (równ. E.1 + Tabela E.1)",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "cg-04 v3.0 równ. (26)",
  "governance.conformance.0.note":
    "Udziały sumuje się metodą pierwiastka z sumy kwadratów (RSS), a niepewność rozszerzona wynosi W = k·w_c. Ten szablon sumuje w ten sposób powtarzalność, rozdzielczość, wzorzec odniesienia, dryf czułości i temperaturę; k jest obliczane, a nie ustalane na 2.",
  "governance.conformance.1.ref": "cg-04 v3.0 („Calibration uncertainty”)",
  "governance.conformance.1.note":
    "Udział wzorca odniesienia wynosi W_cal/2 — połowa niepewności rozszerzonej z rozdziału 6, czyli niepewność rozszerzona ze świadectwa podzielona przez współczynnik k TEGO świadectwa. Dlatego u_referencia = incerteza_referencia / k_referencia (k jest podawane, a nie zakładane).",
  "governance.conformance.2.ref":
    "cg-04 v3.0 Załącznik A równ. (19) + Załącznik B (w_res)",
  "governance.conformance.2.note":
    "Rozdzielczość wskaźnika uwzględnia się DWUKROTNIE (odczyt przy zerze ORAZ przy obciążeniu), każdą składową jako prostokątną r/(2√3), sumowane kwadratowo — co odpowiada rozkładowi trójkątnemu r/√6. Dlatego u_resolucao = resolucao/√6 (a nie resolucao/√12).",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Załącznik E",
  "governance.conformance.3.note":
    "Stały współczynnik k = 2 wymaga, aby żaden składnik typu A nie pochodził z mniej niż dziesięciu obserwacji. Ponieważ badanie obejmuje 3 odczyty (ν = n−1 = 2), k wyznacza się z ν_eff ze wzoru Welch–Satterthwaite’a (równ. E.1) i rozkładu t-Studenta dla 95,45% (Tabela E.1); składniki typu B mają ν=∞.",
  "governance.conformance.4.ref": "cg-04 v3.0 / ISO 376",
  "governance.conformance.4.note":
    "Model błędu wskazania E = średnie wskazanie − wartość odniesienia odpowiada wzorcowaniu przyrządów do pomiaru siły (ISO 376) opisanemu w rozdziale 6.",
  "governance.conformance.5.ref": "EA-4/02 i NIT-DICLA-021 (stopnie swobody k)",
  "governance.conformance.5.note":
    "Zadeklarowana reguła dla stopni swobody współczynnika rozszerzenia: obcięta. Współczynnik k rozkładu t przyjmuje się przy efektywnych stopniach swobody obciętych do najbliższej mniejszej liczby całkowitej, jak przepisują EA-4/02 i NIT-DICLA-021 przy odczycie ich tablicy współczynników rozszerzenia i jak dopuszcza GUM; świadectwo drukuje tę liczbę całkowitą. Ta metoda jest napisana dla laboratoriów akredytowanych według zasad EA lub Cgcre; poza nimi GUM dopuszcza też regułę ułamkową, którą laboratorium może zadeklarować w metodzie.",
  "governance.conformance.6.ref": "EA-4/02 i EURAMET cg-18 (dominujący udział)",
  "governance.conformance.6.note":
    "Zadeklarowany wybór, gdy dominuje jeden udział o rozkładzie prostokątnym, trójkątnym lub w kształcie litery U (pozostałe łącznie nie przekraczają 0,3 jego wartości): współczynnik tego rozkładu. Wynik ma wtedy zasadniczo rozkład tego udziału i metoda efektywnych stopni swobody nie ma zastosowania; k jest współczynnikiem rozkładu dla zadeklarowanego prawdopodobieństwa (1,65 dla prostokątnego przy 95 %), a świadectwo podaje, z którego rozkładu pochodzi. Silnik wskazuje dominujący udział; ekran przeglądu go pokazuje.",
  "governance.verificar.0.ref": "cg-04 v3.0 (w_drift)",
  "governance.verificar.0.item":
    "WARTOŚĆ do podania: niepewność standardowa dryfu czułości (u_deriva). Rozkład prostokątny, ± największa zmiana między kolejnymi wzorcowaniami podzielona przez √3. Wpisz 0 tylko wtedy, gdy brak historii dryfu; w przeciwnym razie podaj wartość dla swojego przyrządu.",
  "governance.verificar.1.ref": "cg-04 v3.0 równ. (29) (w_TCS)",
  "governance.verificar.1.item":
    "WARTOŚĆ do podania: niepewność standardowa od wpływu temperatury na czułość (u_temperatura), równ. 29, rozkład prostokątny. Wpisz 0, gdy przyrząd jest używany w temperaturze wzorcowania; poza nią podaj wartość wyznaczoną ze współczynnika TCS czujnika.",
  "governance.verificar.2.ref":
    "cg-04 v3.0 („Calibration uncertainty” = W_cal/2)",
  "governance.verificar.2.item":
    "Wartość umowna, niepewność rozszerzona U i współczynnik k wzorca odniesienia są wypełniane automatycznie na podstawie wybranego wzorca odniesienia (z możliwością edycji); przed wystawieniem świadectwa sprawdź je ze świadectwem wzorca.",
  "governance.verificar.3.ref": "cg-04 v3.0 / ISO 376",
  "governance.verificar.3.item":
    "Powtarzalność (typ A) wykorzystuje niepewność standardową ŚREDNIEJ = s/√n (n=3). Jeżeli wynik dotyczy pojedynczego odczytu zamiast średniej, stosuje się bezpośrednio s — punkt decyzyjny do przeglądu.",
  "governance.verificar.4.ref": "cg-04 v3.0 (udziały zależne od sytuacji)",
  "governance.verificar.4.item":
    "Udziały zależne od sytuacji z cg-04 (odwracalność, obciążenie końcówek, składowe pasożytnicze/odtwarzalność, profil czas–obciążenie, przybliżenia interpolacji, zamienny wskaźnik, siła dynamiczna, oddziaływania elektromagnetyczne) NIE są ujęte w modelu; dodaj je, gdy zastosowanie odpowiada przypadkowi wskazanemu w Pominiętych składnikach.",
  "governance.omitted.0.appliesWhen":
    "pomiary przy sile malejącej bez korekcji na podstawie danych z wzorcowania",
  "governance.omitted.0.ref": "cg-04 v3.0 równ. (27)",
  "governance.omitted.0.component":
    "Odwracalność / histereza — w_rev = v/(100%·√3) (rozkład prostokątny), v = względny błąd odwracalności (ISO 376)",
  "governance.omitted.1.appliesWhen":
    "ściskanie poza warunkami badania obciążenia wg ISO 376 lub rozciąganie",
  "governance.omitted.1.ref": "cg-04 v3.0 (obciążenie końcówek)",
  "governance.omitted.1.component":
    "Warunki obciążenia końcówek (end-loading) — badanie z podkładkami dociskowymi (bearing pad) wg ISO 376",
  "governance.omitted.2.appliesWhen":
    "zastosowanie, w którym występują siły pasożytnicze większe niż podczas wzorcowania; dodaj składową, obracając przyrząd wokół osi między seriami",
  "governance.omitted.2.ref":
    "cg-04 v3.0 (składowe pasożytnicze / odtwarzalność)",
  "governance.omitted.2.component":
    "Składowe pasożytnicze / odtwarzalność (obrót/ponowne ustawienie) — odtwarzalność dotyczy wyłącznie średniej z 3 serii na maszynie wzorcowej",
  "governance.omitted.3.appliesWhen":
    "przyrząd wrażliwy na czas obciążenia; dodaj, gdy pełzanie/dryf nie obejmują tego efektu",
  "governance.omitted.3.ref": "cg-04 v3.0 (profil czas–obciążenie)",
  "governance.omitted.3.component":
    "Profil czas–obciążenie — różnica między odczekaniem 30 s wg ISO 376 a późniejszym zastosowaniem (np. ISO 7500-1)",
  "governance.omitted.4.appliesWhen":
    "interpolacja liniowa między punktami we wskaźniku zamiast równania wzorcowania ze świadectwa",
  "governance.omitted.4.ref": "cg-04 v3.0 (przybliżenia równania)",
  "governance.omitted.4.component":
    "Liniowe przybliżenia równania interpolacyjnego / równania wzorcowania",
  "governance.omitted.5.appliesWhen":
    "przetwornik używany z innym wskaźnikiem niż podczas wzorcowania",
  "governance.omitted.5.ref": "cg-04 v3.0 (zamienny wskaźnik)",
  "governance.omitted.5.component":
    "Wpływ zamiennego wskaźnika — odchylenie między wskaźnikiem użytym przy wzorcowaniu a wskaźnikiem użytkowym",
  "governance.omitted.6.appliesWhen":
    "zastosowanie w warunkach dynamicznych (charakterystyka częstotliwościowa)",
  "governance.omitted.6.ref": "cg-04 v3.0 (siła dynamiczna)",
  "governance.omitted.6.component":
    "Dynamiczny charakter mierzonej siły — wymaga analizy pomiaru dynamicznego (nieopisanej szczegółowo w cg-04)",
  "governance.omitted.7.appliesWhen":
    "środowisko o istotnych zakłóceniach elektromagnetycznych",
  "governance.omitted.7.ref": "cg-04 v3.0 (oddziaływania elektromagnetyczne)",
  "governance.omitted.7.component":
    "Oddziaływania elektromagnetyczne (EMC) — mogą istotnie wpływać na pomiar",
  "governance.workedExample.source":
    "Przeliczone niezależnie: packages/method-templates/reference/independent-reference.py (dokładne ułamki i mpmath, bez kodu produktu) na podstawie wzorów i danych wejściowych przykładu; test porównuje z nim każdą podaną liczbę",
};
