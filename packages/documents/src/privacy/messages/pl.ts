import type { PrivacyDocumentMessages } from "./types.js";

function lata(count: number): string {
  if (count === 1) return "1 rok";
  const lastTwo = count % 100;
  const last = count % 10;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) {
    return `${count} lata`;
  }
  return `${count} lat`;
}

export const pl: PrivacyDocumentMessages = {
  templateBanner:
    "Wzór. To nie jest porada prawna: przed podpisaniem lub publikacją daj go do sprawdzenia prawnikowi.",
  generatedOn: (date) => `Wygenerowano ${date}`,
  notProvided: "[uzupełnij]",
  dpa: {
    title: "Umowa powierzenia przetwarzania danych osobowych (wzór)",
    intro:
      "Umowa opisuje, jak podmiot przetwarzający przetwarza dane osobowe w imieniu administratora, dostarczając system zarządzania laboratorium.",
    selfHostedNote:
      "Jeśli laboratorium uruchamia system na własnej infrastrukturze, jest jednocześnie administratorem i podmiotem przetwarzającym: użyj tego wzoru z dostawcą hostingu i z każdym podmiotem podprzetwarzającym wymienionym poniżej.",
    partiesTitle: "Strony",
    controller: "Administrator",
    processor: "Podmiot przetwarzający",
    processorPlaceholder:
      "[nazwa, adres i identyfikator podmiotu przetwarzającego]",
    lawTitle: "Prawo właściwe",
    law: (lawName) => `${lawName}.`,
    subjectTitle: "Przedmiot i czas trwania",
    subjectText:
      "Przetwarzanie danych osobowych niezbędne do działania systemu zarządzania laboratorium, przez okres obowiązywania umowy o świadczenie usług i do czasu zwrotu lub usunięcia danych.",
    natureTitle: "Charakter i cel",
    natureText:
      "Przechowywanie, porządkowanie, przeglądanie, wysyłanie e-mailem i generowanie dokumentów (zapisy wzorcowań, świadectwa, oferty, zlecenia, dokumenty rozliczeniowe i portal klienta).",
    dataTitle: "Rodzaje danych",
    dataItems: [
      "Dane kontaktowe osób po stronie klientów: imię i nazwisko, e-mail, telefon i stanowisko.",
      "Konta portalu klienta: e-mail, imię i nazwisko oraz zdarzenia logowania.",
      "Konta personelu laboratorium: imię i nazwisko, e-mail, podpis i kompetencje.",
      "Imiona i nazwiska w zapisach technicznych, świadectwach i ścieżce audytu.",
    ],
    subjectsTitle: "Osoby, których dane dotyczą",
    subjectsItems: [
      "Kontakty klientów laboratorium.",
      "Użytkownicy portalu klienta.",
      "Personel laboratorium.",
    ],
    obligationsTitle: "Obowiązki podmiotu przetwarzającego",
    obligationsItems: [
      "Przetwarzać dane wyłącznie na udokumentowane polecenie administratora.",
      "Zapewnić, aby osoby upoważnione do przetwarzania danych zobowiązały się do zachowania poufności.",
      "Stosować środki techniczne i organizacyjne odpowiednie do ryzyka.",
      "Korzystać z podmiotów podprzetwarzających tylko za zgodą administratora i na tych samych warunkach co w tej umowie.",
      "Pomagać administratorowi w odpowiadaniu na żądania osób, których dane dotyczą.",
      "Pomagać administratorowi w zakresie bezpieczeństwa, zgłaszania naruszeń i ocen skutków dla ochrony danych.",
      "Bez zbędnej zwłoki informować administratora o każdym naruszeniu ochrony danych osobowych.",
      "Po zakończeniu usługi zwrócić lub usunąć dane, chyba że prawo wymaga ich przechowywania.",
      "Udostępniać informacje niezbędne do wykazania zgodności i umożliwiać audyty.",
    ],
    subprocessorsTitle: "Załącznik 1: podmioty podprzetwarzające",
    retentionTitle: "Załącznik 2: okresy przechowywania",
    retentionIntro:
      "Okresy ustawione przez laboratorium w dniu sporządzenia dokumentu. Zapisy regulowane nigdy nie są usuwane przed upływem minimalnego okresu.",
    transfersTitle: "Przekazywanie poza EOG",
    transfersText:
      "[Opisz mechanizm przekazywania, jeśli podmiot podprzetwarzający znajduje się poza EOG lub krajem laboratorium.]",
    contactTitle: "Kontakt w sprawie danych osobowych",
    signaturesTitle: "Podpisy",
    signatureName: "Imię, nazwisko i stanowisko",
    signatureDate: "Data",
  },
  subprocessors: {
    title: "Podmioty podprzetwarzające",
    intro:
      "Usługi przetwarzające dane osobowe w tej instalacji, zgodnie z bieżącą konfiguracją serwera i aktywnymi integracjami laboratorium.",
    empty: "Nie skonfigurowano żadnej usługi zewnętrznej.",
    service: "Usługa",
    purpose: "Cel",
    provider: "Dostawca",
    location: "Adres",
    hosting: "Hosting",
    selfHosted: "Własny (bez podmiotu zewnętrznego)",
    thirdParty: "Podmiot zewnętrzny",
    purposes: {
      object_storage: "Przechowywanie plików i PDF",
      email: "Wysyłanie e-maili",
      pdf_rendering: "Generowanie PDF",
      erp: "Integracja z ERP",
    },
    notListed:
      "Dostawca hostingu serwera i bazy danych nie jest widoczny w konfiguracji: dodaj go.",
  },
  retention: {
    recordClass: "Rodzaj zapisu",
    period: "Okres",
    minimum: "Minimum",
    basis: "Podstawa",
    years: lata,
    none: "—",
    classes: {
      calibration_records: "Zapisy wzorcowań i świadectwa",
      raw_data: "Dane surowe",
      billing_documents: "Dokumenty rozliczeniowe i podatkowe",
      quotes: "Oferty",
      service_orders: "Zlecenia",
      customer_contacts: "Kontakty klientów",
      audit_trail: "Ścieżka audytu",
      portal_accounts: "Konta portalu",
      communications: "E-maile i powiadomienia",
    },
    bases: {
      legal_minimum: "Okres ustawowy",
      accreditation: "Akredytacja",
      lab_policy: "Polityka laboratorium",
      storage_limitation: "Ograniczenie przechowywania",
    },
  },
  officer: {
    name: "Imię i nazwisko",
    title: "Stanowisko",
    email: "E-mail",
    phone: "Telefon",
  },
  noticeTemplate: (input) =>
    [
      `Klauzula informacyjna ${input.labName}`,
      "",
      `Administrator danych: ${input.labName}, ${input.address}.`,
      "",
      "Przetwarzane dane: imię i nazwisko, e-mail, telefon i stanowisko osób kontaktowych naszych klientów oraz dane logowania do portalu klienta.",
      "",
      "Cele: wykonanie zamówionych wzorcowań, wystawianie świadectw, ofert, zleceń i dokumentów rozliczeniowych, prowadzenie portalu klienta oraz wypełnianie obowiązków prawnych i akredytacyjnych.",
      "",
      input.marketingOptIn
        ? "Informacje handlowe: wysyłamy je tylko za Twoją zgodą, którą możesz w każdej chwili wycofać."
        : "Informacje handlowe: możesz w każdej chwili wnieść sprzeciw, przez link w każdej wiadomości lub przez kontakt poniżej.",
      "",
      "Okres przechowywania: zgodnie z okresami przechowywania laboratorium. Świadectwa, dokumenty podatkowe i ścieżka audytu są przechowywane tak długo, jak wymagają tego prawo i akredytacja.",
      "",
      "Odbiorcy: dostawcy, którzy hostują system i wysyłają e-maile, oraz używany przez nas system ERP, zawsze na podstawie umowy.",
      "",
      `Twoje prawa: dostęp, sprostowanie, usunięcie, przenoszenie danych i sprzeciw. Kontakt: ${input.contact}.`,
      "",
      `Prawo właściwe: ${input.lawName}. Możesz też złożyć skargę do: ${input.authority}.`,
    ].join("\n"),
  dataExport: {
    title: "Dane osobowe",
    intro:
      "Kopia danych osobowych, które laboratorium przechowuje o poniższej osobie, według stanu na podany dzień.",
    laboratory: "Laboratorium",
    subject: "Osoba, której dane dotyczą",
    generatedAt: "Wygenerowano",
    sections: {
      contact: "Kontakt",
      consent: "Zgoda na informacje handlowe",
      portalAccess: "Dostępy do portalu",
      invitations: "Zaproszenia do portalu",
      serviceOrders: "Zlecenia",
      requests: "Żądania osoby, której dane dotyczą",
    },
    none: "Brak zapisów.",
    keptTitle: "Zachowane zapisy",
    keptIntro:
      "Te zapisy nie są usuwane na żądanie usunięcia danych, z podanego powodu:",
    keptReasons: {
      legal_hold: "Aktywna blokada prawna",
      issued_certificates: "Wystawione świadectwa są zapisami regulowanymi",
      issued_billing_documents:
        "Wystawione dokumenty rozliczeniowe mają okres ustawowy",
      audit_trail: "Ścieżka audytu nigdy nie jest zmieniana",
      service_order_record: "Zlecenie jest częścią zapisu technicznego",
      other_laboratories:
        "Konto portalu jest też używane przez inne laboratorium",
    },
  },
};
