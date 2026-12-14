import { translateUiText, uiText } from "@calibra-facil/shared/ui-text";
const AUTH_ERROR_MESSAGES = new Map([
  [
    "invalid email or password",
    uiText("Email ou senha inválidos. Verifique os dados e tente novamente."),
  ],
  [
    "invalid password",
    uiText("Senha inválida. Verifique os dados e tente novamente."),
  ],
  ["invalid email", uiText("Email inválido. Verifique o endereço informado.")],
  [
    "invalid token",
    uiText("Link inválido ou expirado. Solicite um novo link."),
  ],
  ["token expired", uiText("Link expirado. Solicite um novo link.")],
  ["expired_token", uiText("Link expirado. Solicite um novo link.")],
  [
    "invalid_otp",
    uiText("Código inválido. Confira o email e tente novamente."),
  ],
  ["otp_expired", uiText("Código expirado. Solicite um novo código.")],
  [
    "too_many_attempts",
    uiText("Muitas tentativas. Solicite um novo código e tente novamente."),
  ],
  [
    "new_user_signup_disabled",
    uiText("Este email ainda não possui acesso provisionado."),
  ],
  ["passkey_not_found", uiText("Passkey não encontrada para esta conta.")],
  [
    "authentication_failed",
    uiText("Não foi possível autenticar com a passkey."),
  ],
  ["registration_cancelled", uiText("Criação da passkey cancelada.")],
  ["registration cancelled", uiText("Criação da passkey cancelada.")],
  [
    "previously registered",
    uiText("Esta passkey já está cadastrada nesta conta."),
  ],
  ["auth cancelled", uiText("Entrada com passkey cancelada.")],
  ["auth_cancelled", uiText("Entrada com passkey cancelada.")],
  [
    "challenge_not_found",
    uiText("A verificação da passkey expirou. Tente novamente."),
  ],
  ["session_required", uiText("Entre novamente para cadastrar uma passkey.")],
  [
    "last_calibration_approver",
    uiText(
      "Não é possível remover nem rebaixar o último membro capaz de aprovar calibrações.",
    ),
  ],
  [
    "organization_slug_locked",
    uiText("O identificador não muda enquanto o laboratório usa login único."),
  ],
  [
    "sso_session_confined",
    uiText(
      "Esta sessão entrou pelo login único de outro laboratório. Saia e entre de novo para acessar este.",
    ),
  ],
  [
    "client_organization_role",
    uiText("A conta de um cliente só recebe acesso ao portal."),
  ],
  [
    "passkey_enrollment_closed",
    uiText(
      "Este link já não cria passkeys. Entre com a sua passkey ou peça um link de acesso por email.",
    ),
  ],
  ["email not verified", uiText("Confirme seu email antes de continuar.")],
  [
    "password too short",
    uiText("A senha é muito curta. Use uma senha mais forte."),
  ],
  ["password too long", uiText("A senha é muito longa. Use uma senha menor.")],
  ["user already exists.", uiText("Este email já está em uso.")],
  [
    "user already exists. use another email.",
    uiText("Este email já está em uso."),
  ],
  [
    "session expired. re-authenticate to perform this action.",
    uiText("Sua sessão expirou. Entre novamente para continuar."),
  ],
  ["session is not fresh", uiText("Entre novamente para confirmar esta ação.")],
  [
    "credential account not found",
    uiText(
      "Esta conta ainda não possui uma senha definida. Use o link de acesso enviado por email.",
    ),
  ],
  [
    "user already has a password set",
    uiText("Esta conta já possui uma senha definida."),
  ],
  ["organization already exists", uiText("Esta organização já existe.")],
  [
    "organization slug already taken",
    uiText("Este slug de organização já está em uso."),
  ],
  ["organization not found", uiText("Organização não encontrada.")],
  [
    "user is already a member of this organization",
    uiText("Este usuário já participa da organização."),
  ],
  ["member not found", uiText("Membro não encontrado.")],
  ["role not found", uiText("Função não encontrada.")],
  [
    "user is already invited to this organization",
    uiText("Este usuário já foi convidado para a organização."),
  ],
  ["invitation not found", uiText("Convite não encontrado ou expirado.")],
  [
    "you are not the recipient of the invitation",
    uiText("Este convite pertence a outro email."),
  ],
  [
    "email verification required before accepting or rejecting invitation",
    uiText("Confirme seu email antes de aceitar ou recusar o convite."),
  ],
  [
    "you are not allowed to invite users to this organization",
    uiText("Você não tem permissão para convidar usuários nesta organização."),
  ],
  [
    "you are not allowed to invite a user with this role",
    uiText("Você não tem permissão para convidar usuários com esta função."),
  ],
  [
    "you are not allowed to update this organization",
    uiText("Você não tem permissão para atualizar esta organização."),
  ],
  [
    "you are not allowed to delete this organization",
    uiText("Você não tem permissão para excluir esta organização."),
  ],
  [
    "you are not allowed to delete this member",
    uiText("Você não tem permissão para remover este membro."),
  ],
  [
    "you are not allowed to cancel this invitation",
    uiText("Você não tem permissão para cancelar este convite."),
  ],
  [
    "organization membership limit reached",
    uiText("O limite de membros da organização foi atingido."),
  ],
  [
    "invitation limit reached",
    uiText("O limite de convites da organização foi atingido."),
  ],
]);

const NETWORK_ERROR_MESSAGE = uiText(
  "Sem conexão com o servidor. Tente de novo.",
);
const SERVER_ERROR_MESSAGE = uiText(
  "O servidor não conseguiu concluir o pedido. Tente de novo em instantes.",
);

const SERVER_ERROR_PHRASES = new Set([
  "internal server error",
  "bad gateway",
  "service unavailable",
  "gateway timeout",
  "server error",
]);

function isNetworkFailureMessage(message: string) {
  const normalized = message.toLowerCase();
  return (
    normalized === "failed to fetch" ||
    normalized === "load failed" ||
    normalized === "network request failed" ||
    normalized.startsWith("networkerror when attempting to fetch")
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
    return translateUiText(NETWORK_ERROR_MESSAGE);
  }

  if (SERVER_ERROR_PHRASES.has(normalizedMessage.toLowerCase())) {
    return translateUiText(SERVER_ERROR_MESSAGE);
  }

  const known = AUTH_ERROR_MESSAGES.get(normalizedMessage.toLowerCase());
  return known === undefined ? normalizedMessage : translateUiText(known);
}

const WEBAUTHN_CODE_MESSAGES = new Map([
  ["ERROR_CEREMONY_ABORTED", uiText("Operação com a passkey cancelada.")],
  [
    "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED",
    uiText("Esta passkey já está cadastrada nesta conta."),
  ],
]);
const WEBAUTHN_FALLBACK_MESSAGE = uiText(
  "A passkey não foi usada. Se você fechou a janela, tente de novo.",
);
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
const WEBAUTHN_CONFIG_MESSAGE = uiText(
  "Não foi possível usar a passkey neste endereço ou dispositivo.",
);

export function authClientErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (typeof error !== "object" || error === null) return fallback;
  const code: unknown = Reflect.get(error, "code");
  if (
    typeof code === "string" &&
    (code.startsWith("ERROR_") || code === "UNKNOWN_ERROR")
  ) {
    return translateUiText(
      WEBAUTHN_CODE_MESSAGES.get(code) ??
        (WEBAUTHN_CONFIG_CODES.has(code)
          ? WEBAUTHN_CONFIG_MESSAGE
          : WEBAUTHN_FALLBACK_MESSAGE),
    );
  }
  const status: unknown = Reflect.get(error, "status");
  if (typeof status === "number" && status >= 500)
    return translateUiText(SERVER_ERROR_MESSAGE);
  const message: unknown = Reflect.get(error, "message");
  return translateAuthErrorMessage(
    typeof message === "string" ? message : null,
    fallback,
  );
}
