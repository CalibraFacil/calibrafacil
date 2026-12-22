import type { TemplateTranslation } from "../../types";

export const pl: TemplateTranslation = {
  name: "Wzorcowanie wagi nieautomatycznej (NAWI) metodą błędu wskazania",
  description:
    "Wzorcowanie wag nieautomatycznych (wag elektronicznych) przez wyznaczenie błędu wskazania E = wskazanie − m_ref (masa umowna wzorców) zgodnie z EURAMET cg-18. Niepewność łączy metodą pierwiastka z sumy kwadratów powtarzalność (typ A), zaokrąglenie przy zerze i przy obciążeniu, mimośrodowość, niepewność wzorców, wypór powietrza i dryf; współczynnik rozszerzenia k wyznacza się ze wzoru Welch–Satterthwaite’a i rozkładu t-Studenta dla 95,45% (Załącznik B3). Konwekcja odłożona ({{verify}}). Wersja robocza do przeglądu metrologicznego.",
  "field.pontos_pesagem.label": "Punkty wzorcowania wagi",
  "field.pontos_pesagem.column.carga_nominal.label":
    "Obciążenie nominalne punktu",
  "field.pontos_pesagem.column.m_ref.label": "Masa umowna wzorców (m_ref)",
  "field.pontos_pesagem.column.indicacao.label":
    "Wskazanie w badaniu błędu (I)",
  "field.pontos_pesagem.column.incerteza_padrao.label":
    "Niepewność rozszerzona wzorców (U)",
  "field.pontos_pesagem.column.k_referencia.label":
    "Współczynnik k ze świadectwa wzorca",
  "field.pontos_pesagem.column.resolucao.label":
    "Rozdzielczość / działka elementarna (d)",
  "field.pontos_pesagem.column.u_empuxo.label":
    "Niepewność wyporu powietrza (u(δm_B))",
  "field.pontos_pesagem.column.deriva.label":
    "Granica dryfu odważników wzorcowych (D)",
  "model.erro_indicacao.label": "Błąd wskazania (E)",
  "curveFit.aproximacao_erro.label":
    "Błąd wskazania przybliżony prostą przechodzącą przez początek układu (E_appr)",
  "model.erro_indicacao.quantity.I.label": "Wskazanie w badaniu błędu",
  "model.erro_indicacao.quantity.m_ref.label": "Masa umowna wzorców",
  "model.erro_indicacao.quantity.dI_dig0.label": "Zaokrąglenie przy zerze",
  "model.erro_indicacao.quantity.dI_digL.label": "Zaokrąglenie pod obciążeniem",
  "model.erro_indicacao.quantity.dI_rep.label":
    "Powtarzalność jednego wskazania",
  "model.erro_indicacao.quantity.dI_ecc.label": "Mimośrodowość",
  "model.erro_indicacao.quantity.dm_B.label": "Wypór powietrza",
  "model.erro_indicacao.quantity.dm_D.label": "Dryft wzorców",
  "certificate.section.0.title": "METODA",
  "certificate.section.0.paragraph.0":
    "Wzorcowanie wykonuje się przez porównanie masy umownej wzorców ze wskazaniem przyrządu. Błąd wskazania wynosi E = wskazanie − m_ref (EURAMET cg-18 §7.1-1).",
  "certificate.section.1.title": "OZNACZENIA",
  "certificate.section.1.item.0.term": "m_ref",
  "certificate.section.1.item.0.definition": "Masa umowna wzorców odniesienia.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Błąd wskazania (wskazanie − m_ref).",
  "certificate.section.1.item.2.term": "d",
  "certificate.section.1.item.2.definition":
    "Rozdzielczość / działka elementarna.",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Niepewność rozszerzona (U = k·u_c).",
  "certificate.section.2.title": "NIEPEWNOŚĆ POMIARU",
  "certificate.section.2.paragraph.0":
    "Niepewność standardową złożoną wyznaczono zgodnie z EA-4/02 / cg-18 §7.1.3, łącząc metodą pierwiastka z sumy kwadratów powtarzalność (typ A), zaokrąglenie przy zerze i przy obciążeniu, mimośrodowość, niepewność wzorców, wypór powietrza i dryf.",
  "certificate.section.2.paragraph.1":
    "Niepewność rozszerzona wynosi U = k·u_c, przy czym współczynnik rozszerzenia k wyznaczono na podstawie efektywnej liczby stopni swobody (Welch–Satterthwaite) i rozkładu t-Studenta dla prawdopodobieństwa rozszerzenia wynoszącego około 95,45% (cg-18 Załącznik B3). k dąży do 2, gdy przeważają składniki typu B, i rośnie (np. ~2,87 przy obciążeniu zerowym), gdy przeważa powtarzalność. Gdy dominuje udział prostokątny (pozostałe łącznie nie przekraczają 0,3 jego wartości), k jest współczynnikiem rozkładu prostokątnego, 1,65 dla 95 % (EA-4/02 §S9.14). Metoda przyjmuje współczynnik rozkładu tylko wtedy, gdy przedział, który on daje, pokrywa deklarowane prawdopodobieństwo z dokładnością do 0,5 punktu procentowego (dla składowej prostokątnej przy 95,45 %, gdy pozostałe razem wynoszą co najwyżej 0,114 jej wartości); w przeciwnym razie zachowuje współczynnik Studenta, a świadectwo podaje, że przedział pokrywa więcej niż deklarowane prawdopodobieństwo.",
  "certificate.section.2.paragraph.2":
    "{{verify}} Udział konwekcji (§7.1.2.4) nie jest uwzględniony (istotny dla klasy F1 lub wyższej).",
  "certificate.section.3.item.0":
    "Wyniki odnoszą się wyłącznie do wzorcowanego przyrządu w chwili wzorcowania.",
  "certificate.section.3.item.1":
    "Niniejsze świadectwo nie ma zastosowania do celów metrologii prawnej.",
  "scenario.ponto_100g_h1.label":
    "Punkt 100 g (cg-18 Załącznik H1, klasa E2, wariant 1)",
  "scenario.aproximacao_h1.label":
    "Cztery obciążenia i przybliżenie błędu prostą przechodzącą przez początek układu (cg-18 Załącznik H1, wypór powietrza ze zmiany temperatury, H1.4/A)",
  "governance.summary":
    "Ogólny szablon dla masy, oparty na przewodniku (EURAMET cg-18): wzorcowanie wagi/NAWI metodą błędu wskazania, z budżetem niepewności zwalidowanym na przykładzie H1 z przewodnika. Wersja robocza do przeglądu metrologicznego.",
  "governance.measurand": "E = wskazanie − m_ref (cg-18)",
  "governance.source.0.title": "EURAMET cg-18",
  "governance.source.0.edition": "v4.0",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.source.2.section": "Tabela 2",
  "governance.source.2.title": "UKAS LAB 14",
  "governance.source.2.edition": "wyd. 8 (grudzień 2025)",
  "governance.conformance.0.ref": "cg-18 (błąd wskazania)",
  "governance.conformance.0.note":
    "E = I − m_ref, gdzie I jest wskazaniem z BADANIA BŁĘDU (odczyt netto: z obciążeniem − bez obciążenia), a m_ref jest masą umowną wzorców. Odchylenie standardowe powtarzalności s pochodzi z ODRĘBNEGO badania z ≥5 obciążeniami — tutaj oba badania są rozdzielone.",
  "governance.conformance.1.ref": "cg-18 (niepewność wskazania)",
  "governance.conformance.1.note":
    "u²(I) = d₀²/12 + d_L²/12 + u²(δI_rep) + u²(δI_ecc): zaokrąglenie odczytów przy zerze ORAZ przy obciążeniu (każdy prostokątny d/(2√3)), powtarzalność (typ A, s) i mimośrodowość. W punkcie bez odważnika (masa odniesienia równa zero) wskazanie jest samym zerem: wnoszą tylko zaokrąglenie przy zerze i powtarzalność, jak w przykładzie przewodnika, a zaokrąglenie przy obciążeniu nie wchodzi.",
  "governance.conformance.2.ref": "cg-18 (niepewność masy odniesienia)",
  "governance.conformance.2.note":
    "u²(m_ref) = u²(δm_c) + u²(δm_B) + u²(δm_D) [+ u²(δm_conv)]: wartość ze świadectwa U/k, wypór powietrza i dryf.",
  "governance.conformance.3.ref": "cg-18 (niepewność standardowa złożona)",
  "governance.conformance.3.note":
    "Łączenie metodą pierwiastka z sumy kwadratów (RSS), wielkości wejściowe nieskorelowane.",
  "governance.conformance.4.ref": "EA-4/02 i NIT-DICLA-021 (stopnie swobody k)",
  "governance.conformance.4.note":
    "Zadeklarowana reguła dla stopni swobody współczynnika rozszerzenia: obcięta. Współczynnik k rozkładu t przyjmuje się przy efektywnych stopniach swobody obciętych do najbliższej mniejszej liczby całkowitej, jak przepisują EA-4/02 i NIT-DICLA-021 przy odczycie ich tablicy współczynników rozszerzenia i jak dopuszcza GUM; świadectwo drukuje tę liczbę całkowitą. Ta metoda jest napisana dla laboratoriów akredytowanych według zasad EA lub Cgcre; poza nimi GUM dopuszcza też regułę ułamkową, którą laboratorium może zadeklarować w metodzie.",
  "governance.conformance.5.ref": "EA-4/02 i EURAMET cg-18 (dominujący udział)",
  "governance.conformance.5.note":
    "Zadeklarowany wybór, gdy dominuje jeden udział o rozkładzie prostokątnym, trójkątnym lub w kształcie litery U (pozostałe łącznie nie przekraczają 0,3 jego wartości): współczynnik tego rozkładu. Wynik ma wtedy zasadniczo rozkład tego udziału i metoda efektywnych stopni swobody nie ma zastosowania; k jest współczynnikiem rozkładu dla zadeklarowanego prawdopodobieństwa (1,65 dla prostokątnego przy 95 %), a świadectwo podaje, z którego rozkładu pochodzi. Silnik wskazuje dominujący udział; ekran przeglądu go pokazuje. Metoda przyjmuje współczynnik rozkładu tylko wtedy, gdy przedział, który on daje, pokrywa deklarowane prawdopodobieństwo z dokładnością do 0,5 punktu procentowego (dla składowej prostokątnej przy 95,45 %, gdy pozostałe razem wynoszą co najwyżej 0,114 jej wartości); w przeciwnym razie zachowuje współczynnik Studenta, a świadectwo podaje, że przedział pokrywa więcej niż deklarowane prawdopodobieństwo.",
  "governance.verificar.0.item":
    "Wypór u(δm_B) wchodzi jako niepewność standardowa (u_empuxo); oblicz go z równań wyporu z cg-18, z gęstości powietrza lub z błędu granicznego dopuszczalnego klasy odważnika. Dla odważników E2/E1 wypór zwykle DOMINUJE w budżecie — nie wpisuj 0. Granica dryfu D odważników (deriva: D = k_D·U, k_D od 1 do 3, lub bez historii błąd graniczny dopuszczalny klasy, zgodnie z cg-18) wchodzi jako rozkład prostokątny, u(δm_D) = D/√3; jest wypełniana automatycznie na podstawie wybranego wzorca odniesienia, gdy wzorzec deklaruje granicę dryfu (z możliwością edycji); sprawdź ją ze świadectwem. Ten szablon przyjmuje wypór jako niepewność standardową o rozkładzie normalnym; metoda wagi z równowagą mas przyjmuje go jako prostokątny o danej połowie szerokości. Przy dominującym wyporze k jest tu współczynnikiem Studenta (około 2,00), a tam może być współczynnikiem prostokątnym 1,65, co daje U mniejsze o około 17 % przy tym samym budżecie (w przykładzie 150 g z przewodnika: 0,00221 g wobec 0,00267 g).",
  "governance.verificar.1.item":
    "Konwekcja zależy od sytuacji — jest istotna dla klasy F1 lub lepszej i zależy od aklimatyzacji; dodaj u(δm_conv)=Δm_conv/√3, gdy ma zastosowanie.",
  "governance.verificar.2.item":
    "Dzielnikiem powtarzalności jest s (pojedyncze wskazanie z badania błędu); użyj s/√N tylko wtedy, gdy podawane wskazanie jest średnią z N odczytów. Tutaj indicacao jest pojedynczym odczytem, więc stosuje się s.",
  "governance.verificar.3.item":
    "Masa umowna m_ref, niepewność rozszerzona U i współczynnik k odważnika wzorcowego są wypełniane automatycznie na podstawie wybranego wzorca odniesienia (z możliwością edycji); przed wystawieniem świadectwa sprawdź je ze świadectwem wzorca (cg-18: u(δm_c) = U/k; w większości świadectw k=2). Dla obciążenia złożonego z kilku odważników sumuj δm_c poszczególnych odważników ARYTMETYCZNIE (są skorelowane), a nie kwadratowo (cg-18; UKAS LAB 14) — suma arytmetyczna ≥ suma kwadratowa, więc jest to podejście ZACHOWAWCZE.",
  "governance.verificar.4.item":
    "POTWIERDZONE (audyt względem cg-18 Załącznik B3 + EA-4/02 Tabela E.1): współczynnik rozszerzenia k jest OBLICZANY (ν_eff ze wzoru Welch–Satterthwaite’a + dwustronny rozkład t-Studenta dla 95,45%) i odtwarza tabelę H1 z przewodnika (ν_eff≈15538, k=2,00 w punkcie 100 g). Wzory rozszerzenia pozostawiono bez zmian. ν_rep = n−1 = 4 obowiązuje dla dokładnie 5 odczytów powtarzalności; składniki typu B z ν=∞.",
  "governance.omitted.0.appliesWhen":
    "klasa F1 lub lepsza; zależna od aklimatyzacji",
  "governance.omitted.0.ref": "cg-18 (konwekcja)",
  "governance.omitted.0.component": "Konwekcja u(δm_conv) = Δm_conv/√3",
  "governance.omitted.1.appliesWhen":
    "waga wielodziałkowa / wielozakresowa (d zmienia się z obciążeniem)",
  "governance.omitted.1.ref": "cg-18 (działka elementarna)",
  "governance.omitted.1.component":
    "Jedna działka elementarna: szablon używa jednego d (kolumna resolucao) zarówno przy zerze (d₀), jak i przy obciążeniu (d_L), czyli zakłada d₀ = d_L. W wadze wielodziałkowej d_I zmienia się z obciążeniem (uwaga w cg-18 o wagach wielodziałkowych) — podaj d podzakresu ważenia właściwego dla każdego punktu.",
  "governance.workedExample.source":
    "EURAMET cg-18 v4.0, Załącznik H1/A, wariant 1, obciążenie 99,9999 g; cyfry podane w przewodniku (błąd, udziały, u(E), ν(eff), k i U(E)) oraz pozostałe podane liczby sprawdza się względem niezależnego odniesienia packages/method-templates/reference/independent-reference.py",
  "field.repetibilidade.label": "Badanie powtarzalności",
  "field.repetibilidade.column.carga.label": "Obciążenie probiercze",
  "field.repetibilidade.column.leitura_1.label": "Odczyt 1",
  "field.repetibilidade.column.leitura_2.label": "Odczyt 2",
  "field.repetibilidade.column.leitura_3.label": "Odczyt 3",
  "field.repetibilidade.column.leitura_4.label": "Odczyt 4",
  "field.repetibilidade.column.leitura_5.label": "Odczyt 5",
  "field.excentricidade.label": "Badanie mimośrodowości",
  "field.excentricidade.column.posicao.label": "Położenie obciążenia",
  "field.excentricidade.column.indicacao.label": "Wskazanie w położeniu (I_Li)",
  "field.indicacao_centro.label": "Wskazanie z obciążeniem w środku (I_L1)",
  "field.carga_excentricidade.label":
    "Obciążenie badania mimośrodowości (L_ecc)",
  "formula.media_repetibilidade.label": "Średnia z badania powtarzalności",
  "formula.variancia.label": "Wariancja pojedynczego wskazania (s²)",
  "formula.desvio_padrao.label":
    "Odchylenie standardowe pojedynczego wskazania (s)",
  "formula.maior_variancia.label":
    "Największa wariancja z badania powtarzalności (s²)",
  "formula.diferenca_excentricidade.label":
    "Różnica względem wskazania w środku (ΔI_ecc)",
  "formula.diferenca_excentricidade_abs.label":
    "Bezwzględna różnica względem wskazania w środku",
  "formula.maior_diferenca_excentricidade.label":
    "Największa różnica mimośrodowości (|ΔI_ecc|max)",
  "certificate.section.2.paragraph.3":
    "Podane odchylenie standardowe powtarzalności dotyczy pojedynczego wskazania, a największe z nich wchodzi do niepewności każdego punktu (EURAMET cg-18 §7.1.1.3, §8.3). Mimośrodowość podaje się jako różnicę ΔI_ecc między wskazaniem w każdym położeniu a wskazaniem z obciążeniem w środku oraz jako największą z tych różnic, która wchodzi do niepewności proporcjonalnie do obciążenia (cg-18 §6.3, §7.1.1.4; DOQ-CGCRE-097 10.4.1).",
  "governance.omitted.2.ref": "cg-18 (niepewność w użytkowaniu)",
  "governance.omitted.2.component":
    "Niepewność wyniku ważenia w użytkowaniu: nie jest wynikiem wzorcowania. cg-18 dopuszcza ją jako informację dołączoną do świadectwa „bez stawania się jego częścią”, a zależy ona od warunków użytkowania, których wzorcowanie nie mierzy (zmiana temperatury w miejscu użytkowania, wypór powietrza ważonych przedmiotów, odstęp między adiustacjami, tryb pracy).",
  "governance.omitted.2.appliesWhen":
    "gdy klient prosi o niepewność w użytkowaniu; oblicz ją dla warunków użytkowania, które poda",
};
