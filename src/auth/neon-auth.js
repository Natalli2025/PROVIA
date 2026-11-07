
import { createAuthClient } from "@neon/auth";

const PROVIA_AUTH_URL =
  "https://ep-icy-resonance-b5tm0osr.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth";

const authClient = createAuthClient(PROVIA_AUTH_URL, {
  fetchOptions: {
    credentials: "include"
  }
});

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

async function proviaAuthSession() {
  const result = await authClient.getSession();

  if (result.error) {
    throw new Error(
      result.error.message || "Falha ao consultar sessão."
    );
  }

  return result.data;
}

async function proviaAuthToken() {
  const result = await authClient.token();

  if (result.error) {
    throw new Error(
      result.error.message || "Falha ao obter token."
    );
  }

  return result.data?.token || null;
}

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

// Interface pública de autenticação da PROVIA
window.PROVIA_NEON_AUTH = Object.freeze({
  login: proviaAuthLogin,
  session: proviaAuthSession,
  token: proviaAuthToken,
  logout: proviaAuthLogout,
  solicitarRecuperacao: proviaAuthSolicitarRecuperacao
});
