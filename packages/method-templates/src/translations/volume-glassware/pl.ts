import type { TemplateTranslation } from "../../types";

export const pl: TemplateTranslation = {
  name: "Grawimetryczne wzorcowanie objętości (szklane naczynia miarowe)",
  description:
    "Wzorcowanie grawimetryczne szkła miarowego z jedną kreską (kolby, pipety) w 20 °C: przy każdym napełnieniu waży się naczynie puste i napełnione wodą, a masę wody przelicza się na objętość równaniem ISO 4787 / EURAMET cg-19 równ. (1), z gęstością wody ze wzoru Tanaki (równ. 2). Wynikiem jest średnia z napełnień, z powtarzalnością s(V₀)/√n samych napełnień; niepewności wagi, termometru, menisku, gęstości powietrza i odważników oraz współczynnika rozszerzalności są danymi wzorcowania. Niepewność jest propagowana przez silnik GUM (EA-4/02 / cg-19). Wersja robocza oczekująca na przegląd metrologiczny.",
  "field.ponto.label": "Wzorcowana objętość",
  "field.ponto.column.volume_nominal.label":
    "Pojemność nominalna naczynia miarowego",
  "field.determinacoes.label": "Napełnienia (co najmniej dwa)",
  "field.determinacoes.column.I_L.label": "Ważenie naczynia napełnionego (I_L)",
  "field.determinacoes.column.I_E.label": "Ważenie naczynia pustego (I_E)",
  "field.determinacoes.column.t_w.label": "Temperatura wody (t_w)",
  "field.t_a.label": "Temperatura powietrza (t_A0)",
  "field.amplitude_t_w.label":
    "Największa różnica temperatury w wodzie (t_max − t_min)",
  "field.pureza_agua.label":
    "Granica różnicy gęstości z powodu czystości wody (ppm)",
  "field.u_evaporacao.label": "Niepewność standardowa parowania (u(δV_evap))",
  "field.rho_a.label": "Gęstość powietrza (ρ_A)",
  "field.rho_b.label": "Gęstość odważników wzorcowych (ρ_B)",
  "field.gamma.label": "Wsp. rozszerzalności objętościowej materiału (γ)",
  "field.u_balanca.label":
    "Niepewność standardowa jednego ważenia (wzorcowanie i rozdzielczość wagi)",
  "field.u_termometro.label":
    "Niepewność standardowa temperatury wody (wzorcowanie i rozdzielczość termometru)",
  "field.u_rho_a.label": "Niepewność standardowa gęstości powietrza (u(ρ_A))",
  "field.u_rho_b.label": "Niepewność standardowa gęstości odważników (u(ρ_B))",
  "field.gamma_semiamplitude.label":
    "Połowa szerokości współczynnika rozszerzalności (prostokątny)",
  "field.menisco_semiamplitude.label":
    "Połowa szerokości ustawienia menisku tego przyrządu (prostokątny)",
  "formula.volume_enchimento.label": "Objętość w 20 °C każdego napełnienia",
  "formula.media_I_L.label": "Średnia z ważeń naczynia pełnego",
  "formula.media_I_E.label": "Średnia z ważeń naczynia pustego",
  "formula.media_t_w.label": "Średnia temperatura wody",
  "formula.desvio_v0.label":
    "Odchylenie standardowe objętości napełnień (s(V₀))",
  "formula.n_enchimentos.label": "Liczba napełnień (n)",
  "model.volume_v0.label": "Objętość w 20 °C (V₀), średnia z napełnień",
  "model.volume_v0.quantity.I_L.label": "Średnia z ważeń naczynia pełnego",
  "model.volume_v0.quantity.I_E.label": "Średnia z ważeń naczynia pustego",
  "model.volume_v0.quantity.t_w.label": "Średnia temperatura wody",
  "model.volume_v0.quantity.dt_w.label": "Niejednorodność temperatury wody",
  "model.volume_v0.quantity.dt_s.label":
    "Różnica temperatury między wodą a przyrządem",
  "model.volume_v0.quantity.drho_w_form.label": "Wzór na gęstość wody (Tanaka)",
  "model.volume_v0.quantity.drho_w_pur.label": "Czystość wody",
  "model.volume_v0.quantity.rho_a.label": "Gęstość powietrza",
  "model.volume_v0.quantity.rho_b.label": "Gęstość odważników odniesienia",
  "model.volume_v0.quantity.gamma.label":
    "Współczynnik rozszerzalności objętościowej",
  "model.volume_v0.quantity.dv_men.label": "Ustawienie menisku",
  "model.volume_v0.quantity.dv_evap.label": "Parowanie",
  "model.volume_v0.quantity.dv_rep.label": "Powtarzalność średniej z napełnień",
  "certificate.section.0.title": "METODA",
  "certificate.section.0.paragraph.0":
    "Metoda grawimetryczna (EURAMET cg-19 §6.1 równ. 5 / §6.4 równ. 16 / ISO 4787): przy każdym napełnieniu masa wody zawartej lub wylanej jest przeliczana na objętość w 20 °C, z gęstością wody ze wzoru Tanaki (równ. 2). Podana objętość jest średnią z n napełnień; odchylenie standardowe s(V₀) objętości napełnień i n są podane razem z nią (cg-19 §6.3.9, Uwaga 1).",
  "certificate.section.1.title": "OZNACZENIA",
  "certificate.section.1.item.0.term": "V₀",
  "certificate.section.1.item.0.definition":
    "Objętość w temperaturze odniesienia 20 °C, średnia z napełnień.",
  "certificate.section.1.item.1.term": "ρ_W",
  "certificate.section.1.item.1.definition":
    "Gęstość wody (Tanaka, cg-19 równ. 2).",
  "certificate.section.1.item.2.term": "ρ_B",
  "certificate.section.1.item.2.definition":
    "Gęstość odważników wzorcowych (cg-19 §6.3.5).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Niepewność rozszerzona U = k·u_c, z k wyznaczonym z efektywnej liczby stopni swobody ze wzoru Welch–Satterthwaite’a (rozkład t-Studenta, 95,45 %).",
  "certificate.section.2.title": "NIEPEWNOŚĆ POMIARU",
  "certificate.section.2.paragraph.0":
    "Złożona niepewność standardowa jest propagowana zgodnie z EA-4/02 z niepewności wielkości wejściowych równania (5) EURAMET cg-19, każda z samego wzorcowania: ważenia (waga), temperatura wody (termometr), niejednorodność tej temperatury i jej różnica względem temperatury przyrządu (cg-19 §6.3.2), gęstość wody z niepewnością wzoru Tanaki i czystości wody (§6.3.3), gęstość powietrza (§6.3.4), gęstość odważników odniesienia, współczynnik rozszerzalności, ustawienie menisku tego przyrządu (§6.3.7.1), parowanie (§6.3.8) i powtarzalność średniej z napełnień, u(δV_rep) = s(V₀)/√n (§6.3.9, równ. 15).",
  "certificate.section.2.paragraph.1":
    "Współczynnik rozszerzenia k nie jest ustalony na 2: efektywną liczbę stopni swobody szacuje się wzorem Welcha–Satterthwaite’a (cg-19 §6.7 równ. 28 / EA-4/02 Załącznik E), z ν = n − 1 dla powtarzalności, a współczynnik k rozkładu t-Studenta dla 95,45 % wyprowadza się z niej; przy niewielu napełnieniach k jest znacznie większe niż 2.",
  "certificate.section.3.item.0":
    "Wyniki odnoszą się wyłącznie do wzorcowanego przyrządu w chwili wzorcowania.",
  "certificate.section.3.item.1":
    "Niniejsze świadectwo nie ma zastosowania do celów metrologii prawnej.",
  "scenario.pipeta_10mL_tres_enchimentos.label":
    "Pipeta jednomiarowa 10 mL, klasa A, trzy napełnienia, waga 0,1 mg",
  "scenario.envelope_agua_fria_5C.label":
    "Przypadek graniczny: woda o temperaturze 5 °C (potwierdza brak błędu DOMAIN/EXPONENT)",
  "governance.summary":
    "Wzorcowanie grawimetryczne szkła miarowego z jedną kreską (kolba miarowa / pipeta) w temperaturze odniesienia t0 = 20 °C. Wynikiem jest średnia z napełnień, jak w cg-19, z powtarzalnością samych napełnień; niepewność jest propagowana przez silnik GUM (bez ręcznie wyprowadzanych współczynników wrażliwości). WERSJA ROBOCZA oczekująca na przegląd metrologiczny.",
  "governance.measurand":
    "V0 = (Ī_L − Ī_E)·[1/(ρ_W(t̄_W + δt_W) + δρ_W,form + δρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t̄_W + δt_W + δt_s − t0)] + ΔV_men + ΔV_evap + ΔV_rep, ze średnimi z n napełnień (ISO 4787 / cg-19 równ. 5 i równ. 16)",
  "governance.source.0.title": "EURAMET cg-19",
  "governance.source.0.edition": "v4.1 (12/2025)",
  "governance.source.1.section":
    "źródło równania objętości, przywołane w cg-19",
  "governance.source.1.title": "ISO 4787",
  "governance.source.1.edition": "2010",
  "governance.source.2.section":
    "Załącznik E (E.1 Welch–Satterthwaite + Tabela E.1)",
  "governance.source.2.title": "EA-4/02",
  "governance.source.2.edition": "M:2022",
  "governance.conformance.0.ref": "cg-19 (równanie objętości)",
  "governance.conformance.0.note":
    "V0 = Δm·A·B·C + ΔV_men + ΔV_evap + ΔV_rep, gdzie Δm to średnia z I_L − I_E po napełnieniach, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). Składniki ΔV mają wartość oczekiwaną zero: niosą tylko niepewność standardową i własne stopnie swobody.",
  "governance.conformance.1.ref": "cg-19 (gęstość wody)",
  "governance.conformance.1.note":
    "Gęstość wody ρ_W ze wzoru Tanaki ze współczynnikami a1=−3.983035, a2=301.797, a3=522528.9, a4=69.34881, a5=0.999974950 g/mL. Wbudowana w wyrażenie na V0, aby niepewność temperatury propagowała się przez ρ_W i przez składnik γ; niepewność samego wzoru, 4,5 × 10⁻⁷ g/mL, pochodzi z przewodnika i nie zależy od laboratorium.",
  "governance.conformance.2.ref": "cg-19 (powtarzalność)",
  "governance.conformance.2.note":
    "Podana objętość jest średnią z n napełnień z tabeli, a u(δV_rep) = s(V₀)/√n pochodzi z objętości samych napełnień, z ν = n − 1; tabela wymaga co najmniej dwóch. Świadectwo podaje s(V₀) i n, aby ten, kto wykonuje jeden pomiar, przyjął s(V₀), a nie s(V₀)/√n. Laboratorium z łączną powtarzalnością ze swojej historii może ją zadeklarować w metodzie i użyć zamiast s(V₀).",
  "governance.conformance.3.ref": "cg-19 (menisk)",
  "governance.conformance.3.note":
    "Ustawienie menisku zależy od przyrządu: przy skali połowa szerokości to połowa rozdzielczości skali; przy jednej kresce u = u_p·E, niepewność położenia najniższego punktu menisku razy pole przekroju, w którym się znajduje, wpisywana jako prostokątna połowa szerokości √3·u. Przykład z przewodnika (kolba 1000 mL) używa 0,015 mL; pipeta 10 mL z rurką o średnicy 3,5 mm i u_p = 0,05 mm daje około 0,0008 mL.",
  "governance.conformance.4.ref": "EA-4/02 i NIT-DICLA-021 (stopnie swobody k)",
  "governance.conformance.4.note":
    "Zadeklarowana reguła dla stopni swobody współczynnika rozszerzenia: obcięta. Współczynnik k rozkładu t jest przyjmowany przy efektywnej liczbie stopni swobody obciętej do najbliższej mniejszej liczby całkowitej, jak EA-4/02 i NIT-DICLA-021 nakazują przy odczycie ich tabeli współczynników rozszerzenia i jak dopuszcza GUM; świadectwo drukuje tę liczbę całkowitą. Przy trzech napełnieniach ν_eff jest bliskie 2, a k bliskie 4,5.",
  "governance.conformance.5.ref": "EA-4/02 i EURAMET cg-18 (dominujący udział)",
  "governance.conformance.5.note":
    "Zadeklarowany wybór, gdy dominuje jeden udział o rozkładzie prostokątnym, trójkątnym lub w kształcie litery U (pozostałe łącznie nie przekraczają 0,3 jego wartości): współczynnik tego rozkładu. Wynik ma wtedy zasadniczo rozkład tego udziału i metoda efektywnych stopni swobody nie ma zastosowania; k jest współczynnikiem rozkładu dla zadeklarowanego prawdopodobieństwa (1,65 dla prostokątnego przy 95 %), a świadectwo podaje, z którego rozkładu pochodzi. Silnik wskazuje dominujący udział; ekran przeglądu go pokazuje. Metoda przyjmuje współczynnik rozkładu tylko wtedy, gdy przedział, który on daje, pokrywa deklarowane prawdopodobieństwo z dokładnością do 0,5 punktu procentowego (dla składowej prostokątnej przy 95,45 %, gdy pozostałe razem wynoszą co najwyżej 0,114 jej wartości); w przeciwnym razie zachowuje współczynnik Studenta, a świadectwo podaje, że przedział pokrywa więcej niż deklarowane prawdopodobieństwo.",
  "governance.conformance.6.ref": "cg-19 (składniki równania 5)",
  "governance.conformance.6.note":
    "Równanie 5 z cg-19 zawiera składniki, które model obejmuje: δt_W, niejednorodność temperatury wody, prostokątna o połowie szerokości (t_max − t_min)/2; δt_s, różnica między temperaturą wody a przyrządu, prostokątna o połowie szerokości |t_A0 − t_W|/8 (ostrożne podejście przewodnika); δρ_W,form, niepewność wzoru Tanaki; δρ_W, czystość wody, prostokątna z granicą w ppm deklarowaną przez laboratorium; ΔV_evap, parowanie. Niepewność wzoru CIPM na gęstość powietrza jest już zawarta w u(ρ_A), jak w równaniu 12 przewodnika.",
  "governance.conformance.7.ref": "cg-19 (przykład 1)",
  "governance.conformance.7.note":
    "Przykład kolby 1000 mL jest sprawdzany w teście z danymi przewodnika, średnimi z Tabeli 1 i s(V₀) = 0,044 mL z n = 10 napełnień, zadeklarowanym jako łączna powtarzalność (przewodnik nie drukuje napełnień): u, ν_eff i U do wydrukowanych cyfr. Dwie różnice mają przyczynę w samym przewodniku: objętość wychodzi 999,622 mL, a nie 999,628 mL, ponieważ gęstość wody ze wzoru Tanaki w 19,11 °C wynosi 0,998386 g/mL, a wydrukowana objętość zakłada 0,998381 g/mL; a k wychodzi 2,14, nie 2,15, ponieważ silnik przyjmuje k przy ν = 19, najbliższej mniejszej liczbie całkowitej ν_eff, podczas gdy przewodnik odczytuje wiersz ν = 18 tabeli.",
  "governance.verificar.0.ref": "cg-19 (gęstość powietrza)",
  "governance.verificar.0.item":
    "ρ_A i jej niepewność pochodzą z pomiaru temperatury, ciśnienia i wilgotności powietrza podczas wzorcowania (wzór CIPM, cg-19); wpisz wartości z własnego pomiaru.",
  "governance.verificar.1.ref": "cg-19 (gęstość odważników)",
  "governance.verificar.1.item":
    "ρ_B i jej niepewność pochodzą ze świadectwa kompletu odważników lub z klasy według OIML R 111-1.",
  "governance.verificar.2.ref": "cg-19 (waga i termometr)",
  "governance.verificar.2.item":
    "u_balanca łączy wzorcowanie i rozdzielczość wagi dla jednego ważenia; u_termometro wzorcowanie i rozdzielczość termometru: pochodzą ze świadectw Twojego wyposażenia.",
  "governance.verificar.3.item":
    "Identyfikator typu wyposażenia to 'pipeta' — dotyczy także kolb miarowych.",
  "governance.verificar.4.ref": "cg-19 (rozszerzalność objętościowa)",
  "governance.verificar.4.item":
    "Współczynnik rozszerzalności objętościowej = 3 × liniowy (cg-19, uwaga); połowa szerokości to wartość producenta lub, bez informacji, ±5 % jego wartości.",
  "governance.verificar.5.ref": "cg-19 (korelacje)",
  "governance.verificar.5.item":
    "Brak modelowanych korelacji między wielkościami wejściowymi (np. gęstość wody/temperatura ujęte przez wbudowane ρ_W(t_w)).",
  "governance.verificar.6.ref": "cg-19 (temperatura, czystość i parowanie)",
  "governance.verificar.6.item":
    "Wpisz temperaturę powietrza (dla różnicy między wodą a przyrządem), największą różnicę temperatury zmierzoną w wodzie, granicę czystości wody w ppm i niepewność standardową parowania (zero, gdy ważenie następuje zaraz po ustawieniu menisku lub przyrząd jest zamknięty).",
  "governance.omitted.0.appliesWhen":
    "przyrządy tłokowe lub istotna zmienność obsługi",
  "governance.omitted.0.ref": "cg-19 (obsługa)",
  "governance.omitted.0.component": "obsługa przyrządu (pipety tłokowe)",
  "governance.omitted.1.appliesWhen":
    "gdy laboratorium ją oszacowało: zadeklaruj ją w modelu jako korelację między I_L a I_E",
  "governance.omitted.1.ref": "cg-19 (korelacja między ważeniami)",
  "governance.omitted.1.component":
    "korelacja r(I_L, I_E) między ważeniami pełnego i pustego naczynia, którą przewodnik nazywa słabą i być może pomijalną, nie podając jej wartości",
  "governance.omitted.2.appliesWhen": "gdy laboratorium je zidentyfikuje",
  "governance.omitted.2.ref": "cg-19 (masa)",
  "governance.omitted.2.component":
    "δm, wpływy na masę, których nie obejmują u(I_L) i u(I_E) i dla których przewodnik nie podaje wartości",
  "governance.omitted.3.appliesWhen":
    "przyrządy z podziałką: metoda z tabelą napełnień dla każdego punktu",
  "governance.omitted.3.ref": "cg-19 (szkło z podziałką)",
  "governance.omitted.3.component":
    "kilka punktów biurety lub cylindra miarowego z podziałką, każdy z własnymi napełnieniami",
  "governance.workedExample.source":
    "Przeliczone niezależnie: packages/method-templates/reference/independent-reference.py (dokładne ułamki i mpmath, bez kodu produktu) na podstawie wzorów i danych wejściowych przykładu; test porównuje z nim każdą podaną liczbę; k z rozkładu t-Studenta dla 95,45 % z ν_eff według Welcha–Satterthwaite’a obciętym do najbliższej mniejszej liczby całkowitej",
};
