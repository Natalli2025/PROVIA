
import { createAuthClient } from "@neon/auth";

// PROVIA REV.33 — Integração Neon Managed Auth
const PROVIA_AUTH_URL = window.PROVIA_AUTH_BASE_URL;
if (typeof PROVIA_AUTH_URL !== "string" || !/^https:\/\/[^/]+\.neonauth\.c-7\.us-east-2\.aws\.neon\.tech\/neondb\/auth\/?$/.test(PROVIA_AUTH_URL)) {
  throw new Error("PROVIA_AUTH_BASE_URL não configurada para este ambiente.");
}

const authClient = createAuthClient(PROVIA_AUTH_URL, {
  fetchOptions: {
    credentials: "include"
  }
});

// Autenticação por e-mail e senha
async function proviaAuthLogin(email, password) {
  const result = await authClient.signIn.email({
    email,
    password
  });

  if (result.error) {
    throw new Error(
      result.error.message || "Falha na autenticação."
    );
  }

  return result.data;
}

// Consulta da sessão autenticada
async function proviaAuthSession() {
  const result = await authClient.getSession();

  if (result.error) {
    throw new Error(
      result.error.message || "Falha ao consultar sessão."
    );
  }

  return result.data;
}

// Obtenção do token de autenticação
async function proviaAuthToken() {
  const result = await authClient.token();

  if (result.error) {
    throw new Error(
      result.error.message || "Falha ao obter token."
    );
  }

  return result.data?.token || null;
}

// Encerramento da sessão
async function proviaAuthLogout() {
  const result = await authClient.signOut();

  if (result.error) {
    throw new Error(
      result.error.message || "Falha ao encerrar sessão."
    );
  }

  return true;
}

// API-20 — Solicitação de recuperação de senha
async function proviaAuthSolicitarRecuperacao(email) {
  if (typeof email !== "string" || !email.trim()) {
    throw new Error("Informe um e-mail válido.");
  }

  const result = await authClient.requestPasswordReset({
    email: email.trim(),
    redirectTo: `${window.location.origin}/?auth=reset-password`
  });

  if (result.error) {
    throw new Error(
      result.error.message ||
      "Falha ao solicitar recuperação de senha."
    );
  }

  return true;
}

// API-21 — Redefinição de senha com token
async function proviaAuthRedefinirSenha(token, newPassword) {
  if (typeof token !== "string" || !token.trim()) {
    throw new Error("Token de recuperação não informado.");
  }

  if (typeof newPassword !== "string" || newPassword.length < 8) {
    throw new Error(
      "A nova senha deve ter pelo menos 8 caracteres."
    );
  }

  const result = await authClient.resetPassword({
    token: token.trim(),
    newPassword
  });

  if (result.error) {
    throw new Error(
      result.error.message ||
      "Não foi possível redefinir a senha."
    );
  }

  return true;
}

// Interface pública de autenticação da PROVIA
window.PROVIA_NEON_AUTH = Object.freeze({
  login: proviaAuthLogin,
  session: proviaAuthSession,
  token: proviaAuthToken,
  logout: proviaAuthLogout,
  solicitarRecuperacao: proviaAuthSolicitarRecuperacao,
  redefinirSenha: proviaAuthRedefinirSenha
});
