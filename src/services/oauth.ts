/**
 * OAuth 2.0 authentication placeholder.
 *
 * This module provides the interface for OAuth-based authentication
 * (e.g., claude.ai subscribers using OAuth instead of API keys).
 * The actual OAuth flow implementation is deferred — this provides
 * the type contracts and a stub.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface OAuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  scopes: string[];
}

export interface OAuthConfig {
  clientId: string;
  authUrl: string;
  tokenUrl: string;
  callbackPort: number;
  scopes: string[];
}

// ---------------------------------------------------------------------------
// Token storage
// ---------------------------------------------------------------------------

let storedTokens: OAuthTokens | null = null;

export function getStoredTokens(): OAuthTokens | null {
  return storedTokens;
}

export function setStoredTokens(tokens: OAuthTokens | null): void {
  storedTokens = tokens;
}

export function isAuthenticated(): boolean {
  if (!storedTokens) return false;
  return storedTokens.expiresAt > Date.now();
}

// ---------------------------------------------------------------------------
// OAuth flow (placeholder)
// ---------------------------------------------------------------------------

/**
 * Start the OAuth authorization flow.
 * Opens a browser for the user to authenticate, then captures the auth code
 * via a local callback server.
 *
 * TODO: Implement full OAuth 2.0 + PKCE flow:
 * 1. Generate PKCE code verifier + challenge
 * 2. Start local HTTP server on callbackPort
 * 3. Open browser to authUrl with code_challenge
 * 4. Wait for auth code via callback
 * 5. Exchange code for tokens at tokenUrl
 * 6. Store tokens
 */
export async function startOAuthFlow(_config: OAuthConfig): Promise<OAuthTokens> {
  throw new Error(
    'OAuth authentication is not yet implemented. Use API keys instead:\n' +
    '  --api-key <key>\n' +
    '  ANTHROPIC_API_KEY / OPENAI_API_KEY / GOOGLE_API_KEY environment variables',
  );
}

/**
 * Refresh an expired access token using the refresh token.
 *
 * TODO: Implement token refresh flow.
 */
export async function refreshToken(
  _config: OAuthConfig,
  _refreshToken: string,
): Promise<OAuthTokens> {
  throw new Error('OAuth token refresh is not yet implemented.');
}
