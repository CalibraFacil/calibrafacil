const AUTH_ERROR_MESSAGES = new Map([
  [
    "invalid email or password",
    "Email ou senha inválidos. Verifique os dados e tente novamente.",
  ],
  ["invalid password", "Senha inválida. Verifique os dados e tente novamente."],
  ["invalid email", "Email inválido. Verifique o endereço informado."],
  ["invalid token", "Link inválido ou expirado. Solicite um novo link."],
  ["token expired", "Link expirado. Solicite um novo link."],
  ["expired_token", "Link expirado. Solicite um novo link."],
  ["invalid_otp", "Código inválido. Confira o email e tente novamente."],
  ["otp_expired", "Código expirado. Solicite um novo código."],
  [
    "too_many_attempts",
    "Muitas tentativas. Solicite um novo código e tente novamente.",
  ],
  [
    "new_user_signup_disabled",
    "Este email ainda não possui acesso provisionado.",
  ],
  ["passkey_not_found", "Passkey não encontrada para esta conta."],
  ["authentication_failed", "Não foi possível autenticar com a passkey."],
  ["registration_cancelled", "Criação da passkey cancelada."],
  ["registration cancelled", "Criação da passkey cancelada."],
  ["previously registered", "Esta passkey já está cadastrada nesta conta."],
  ["auth cancelled", "Entrada com passkey cancelada."],
  ["auth_cancelled", "Entrada com passkey cancelada."],
  ["challenge_not_found", "A verificação da passkey expirou. Tente novamente."],
  ["session_required", "Entre novamente para cadastrar uma passkey."],
  ["email not verified", "Confirme seu email antes de continuar."],
  ["password too short", "A senha é muito curta. Use uma senha mais forte."],
  ["password too long", "A senha é muito longa. Use uma senha menor."],
  ["user already exists.", "Este email já está em uso."],
  ["user already exists. use another email.", "Este email já está em uso."],
  [
    "session expired. re-authenticate to perform this action.",
    "Sua sessão expirou. Entre novamente para continuar.",
  ],
  ["session is not fresh", "Entre novamente para confirmar esta ação."],
  [
    "credential account not found",
    "Esta conta ainda não possui uma senha definida. Use o link de acesso enviado por email.",
  ],
  [
    "user already has a password set",
    "Esta conta já possui uma senha definida.",
  ],
  ["organization already exists", "Esta organização já existe."],
  [
    "organization slug already taken",
    "Este slug de organização já está em uso.",
  ],
  ["organization not found", "Organização não encontrada."],
  [
    "user is already a member of this organization",
    "Este usuário já participa da organização.",
  ],
  ["member not found", "Membro não encontrado."],
  ["role not found", "Função não encontrada."],
  [
    "user is already invited to this organization",
    "Este usuário já foi convidado para a organização.",
  ],
  ["invitation not found", "Convite não encontrado ou expirado."],
  [
    "you are not the recipient of the invitation",
    "Este convite pertence a outro email.",
  ],
  [
    "email verification required before accepting or rejecting invitation",
    "Confirme seu email antes de aceitar ou recusar o convite.",
  ],
  [
    "you are not allowed to invite users to this organization",
    "Você não tem permissão para convidar usuários nesta organização.",
  ],
  [
    "you are not allowed to invite a user with this role",
    "Você não tem permissão para convidar usuários com esta função.",
  ],
  [
    "you are not allowed to update this organization",
    "Você não tem permissão para atualizar esta organização.",
  ],
  [
    "you are not allowed to delete this organization",
    "Você não tem permissão para excluir esta organização.",
  ],
  [
    "you are not allowed to delete this member",
    "Você não tem permissão para remover este membro.",
  ],
  [
    "you are not allowed to cancel this invitation",
    "Você não tem permissão para cancelar este convite.",
  ],
  [
    "organization membership limit reached",
    "O limite de membros da organização foi atingido.",
  ],
  [
    "invitation limit reached",
    "O limite de convites da organização foi atingido.",
  ],
]);

const NETWORK_ERROR_MESSAGE = "Sem conexão com o servidor. Tente de novo.";
const SERVER_ERROR_MESSAGE =
  "O servidor não conseguiu concluir o pedido. Tente de novo em instantes.";

/** The HTTP reason phrases a 5xx answer can carry as its "message". */
const SERVER_ERROR_PHRASES = new Set([
  "internal server error",
  "bad gateway",
  "service unavailable",
  "gateway timeout",
  "server error",
]);

/**
 * What a browser's `fetch` rejects with when the request never got an answer
 * (offline, server down, blocked): a `TypeError` whose message differs per
 * engine. None of them is something to show a person.
 */
function isNetworkFailureMessage(message: string) {
  const normalized = message.toLowerCase();
  return (
    normalized === "failed to fetch" || // Chromium
    normalized === "load failed" || // Safari
    normalized === "network request failed" || // React Native / polyfills
    normalized.startsWith("networkerror when attempting to fetch") // Firefox
  );
}

export function translateAuthErrorMessage(
  message: string | null | undefined,
  fallback: string,
) {
  const normalizedMessage = message?.trim();

  if (!normalizedMessage) {
    return fallback;
  }

  if (isNetworkFailureMessage(normalizedMessage)) {
    return NETWORK_ERROR_MESSAGE;
  }

  if (SERVER_ERROR_PHRASES.has(normalizedMessage.toLowerCase())) {
    return SERVER_ERROR_MESSAGE;
  }

  return (
    AUTH_ERROR_MESSAGES.get(normalizedMessage.toLowerCase()) ??
    normalizedMessage
  );
}

/**
 * WebAuthn failures from the passkey client arrive as `{ code, message }`
 * where `message` is either an English sentence ("Registration cancelled") or
 * the browser's own text (Chrome's "The operation either timed out or was not
 * allowed. See: https://…" when the person closes the prompt). Read the code.
 */
const WEBAUTHN_CODE_MESSAGES = new Map([
  ["ERROR_CEREMONY_ABORTED", "Operação com a passkey cancelada."],
  [
    "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED",
    "Esta passkey já está cadastrada nesta conta.",
  ],
]);
const WEBAUTHN_FALLBACK_MESSAGE =
  "A passkey não foi usada. Se você fechou a janela, tente de novo.";
// Codes that mean the page itself can't use passkeys here (a domain or
// configuration problem), not that the person cancelled.
const WEBAUTHN_CONFIG_CODES = new Set([
  "ERROR_INVALID_DOMAIN",
  "ERROR_INVALID_RP_ID",
  "ERROR_INVALID_RP_ID_LENGTH",
  "ERROR_MALFORMED_PUBKEYCREDPARAMS",
  "ERROR_INVALID_USER_ID_LENGTH",
  "ERROR_AUTHENTICATOR_GENERAL_ERROR",
  "ERROR_AUTHENTICATOR_MISSING_DISCOVERABLE_CREDENTIAL_SUPPORT",
  "ERROR_AUTHENTICATOR_MISSING_USER_VERIFICATION_SUPPORT",
  "ERROR_AUTHENTICATOR_NO_SUPPORTED_PUBKEYCREDPARAMS_ALG",
]);
const WEBAUTHN_CONFIG_MESSAGE =
  "Não foi possível usar a passkey neste endereço ou dispositivo.";

/**
 * The text for anything an auth client call produced: the `{ message, status }`
 * object Better Auth returns as `error`, or whatever a rejected call threw (a
 * `TypeError("Failed to fetch")` when offline). A 5xx never shows the server's
 * words, whatever they are; everything else goes through
 * {@link translateAuthErrorMessage}.
 */
export function authClientErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (typeof error !== "object" || error === null) return fallback;
  const code: unknown = Reflect.get(error, "code");
  // UNKNOWN_ERROR is the passkey client's wrapper for a browser exception the
  // WebAuthn library did not classify (a SecurityError, say): it carries status
  // 500 but never came from the server, so it must not read as a server fault.
  if (
    typeof code === "string" &&
    (code.startsWith("ERROR_") || code === "UNKNOWN_ERROR")
  ) {
    return (
      WEBAUTHN_CODE_MESSAGES.get(code) ??
      (WEBAUTHN_CONFIG_CODES.has(code)
        ? WEBAUTHN_CONFIG_MESSAGE
        : WEBAUTHN_FALLBACK_MESSAGE)
    );
  }
  const status: unknown = Reflect.get(error, "status");
  if (typeof status === "number" && status >= 500) return SERVER_ERROR_MESSAGE;
  const message: unknown = Reflect.get(error, "message");
  return translateAuthErrorMessage(
    typeof message === "string" ? message : null,
    fallback,
  );
}
