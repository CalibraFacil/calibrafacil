import { toRecord } from "@calibra-facil/shared/record";

export type TxtLookup = { ok: true; answers: string[] } | { ok: false };

const DNS_NOERROR = 0;
const DNS_NXDOMAIN = 3;

function stripTxtQuotes(value: string): string {
  return value.replace(/^"+|"+$/g, "");
}

function queryTxt(hostname: string): Promise<Response> {
  return fetch(
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(hostname)}&type=TXT`,
    {
      headers: {
        Accept: "application/dns-json",
      },
    },
  );
}

function txtAnswersOf(payload: Record<string, unknown>): string[] {
  const answerValue = payload.Answer;
  const answers = Array.isArray(answerValue) ? answerValue : [];

  return answers
    .map((answer) => toRecord(answer).data)
    .map((data) => (typeof data === "string" ? data.trim() : null))
    .filter((value): value is string => Boolean(value))
    .map(stripTxtQuotes);
}

export async function fetchTxtAnswers(hostname: string): Promise<string[]> {
  const response = await queryTxt(hostname);

  if (!response.ok) return [];

  return txtAnswersOf(toRecord(await response.json()));
}

export async function lookupTxtRecords(hostname: string): Promise<TxtLookup> {
  try {
    const response = await queryTxt(hostname);
    if (!response.ok) return { ok: false };

    const payload = toRecord(await response.json());
    if (payload.Status !== DNS_NOERROR && payload.Status !== DNS_NXDOMAIN) {
      return { ok: false };
    }

    return { ok: true, answers: txtAnswersOf(payload) };
  } catch {
    return { ok: false };
  }
}
