import crypto from 'node:crypto';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { shell } from 'electron';
import type { CalendarEventRecord, FocusSession, Project } from '../../../shared/models';
import type { CalendarSyncResult, OAuthConnectResult } from '../../../shared/models/ipc';
import { computeActualDurationSeconds } from '../../../shared/engines/timerEngine';

interface StoredTokens {
  provider: 'google' | 'outlook';
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  clientId: string;
  email?: string;
}

function base64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function createPkce(): { verifier: string; challenge: string } {
  const verifier = base64Url(crypto.randomBytes(32));
  const challenge = base64Url(crypto.createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}

export class CalendarSyncService {
  private readonly tokensPath: string;

  constructor(userDataDir: string) {
    this.tokensPath = path.join(userDataDir, 'oauth-tokens.json');
  }

  private loadTokens(): Record<string, StoredTokens> {
    try {
      if (!fs.existsSync(this.tokensPath)) return {};
      return JSON.parse(fs.readFileSync(this.tokensPath, 'utf8')) as Record<string, StoredTokens>;
    } catch {
      return {};
    }
  }

  private saveTokens(tokens: Record<string, StoredTokens>): void {
    fs.writeFileSync(this.tokensPath, JSON.stringify(tokens, null, 2), { mode: 0o600 });
  }

  isConnected(provider: 'google' | 'outlook'): boolean {
    const tokens = this.loadTokens();
    return Boolean(tokens[provider]?.accessToken);
  }

  disconnect(provider: 'google' | 'outlook'): void {
    const tokens = this.loadTokens();
    delete tokens[provider];
    this.saveTokens(tokens);
  }

  async connectGoogle(clientId: string): Promise<OAuthConnectResult> {
    if (!clientId.trim()) {
      return { connected: false, error: 'Enter your Google OAuth Desktop Client ID first.' };
    }
    return this.runPkceOAuth({
      provider: 'google',
      clientId: clientId.trim(),
      authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      scopes: [
        'https://www.googleapis.com/auth/calendar.events',
        'https://www.googleapis.com/auth/tasks.readonly',
        'openid',
        'email',
      ].join(' '),
    });
  }

  async connectOutlook(clientId: string): Promise<OAuthConnectResult> {
    if (!clientId.trim()) {
      return { connected: false, error: 'Enter your Microsoft Entra / Azure App Client ID first.' };
    }
    return this.runPkceOAuth({
      provider: 'outlook',
      clientId: clientId.trim(),
      authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
      tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
      scopes: 'offline_access User.Read Calendars.ReadWrite Tasks.ReadWrite',
    });
  }

  private async runPkceOAuth(config: {
    provider: 'google' | 'outlook';
    clientId: string;
    authUrl: string;
    tokenUrl: string;
    scopes: string;
  }): Promise<OAuthConnectResult> {
    const { verifier, challenge } = createPkce();
    const state = base64Url(crypto.randomBytes(16));

    return new Promise((resolve) => {
      const server = http.createServer(async (req, res) => {
        try {
          const url = new URL(req.url || '/', 'http://127.0.0.1');
          if (url.pathname !== '/callback') {
            res.writeHead(404);
            res.end('Not found');
            return;
          }
          const code = url.searchParams.get('code');
          const returnedState = url.searchParams.get('state');
          if (!code || returnedState !== state) {
            res.writeHead(400);
            res.end('Authentication cancelled or state mismatch.');
            server.close();
            resolve({ connected: false, error: 'Authentication cancelled or state mismatch.' });
            return;
          }

          const addr = server.address();
          const port = typeof addr === 'object' && addr ? addr.port : 0;
          const redirectUri = `http://127.0.0.1:${port}/callback`;

          const body = new URLSearchParams({
            client_id: config.clientId,
            grant_type: 'authorization_code',
            code,
            redirect_uri: redirectUri,
            code_verifier: verifier,
          });

          const tokenResp = await fetch(config.tokenUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: body.toString(),
          });

          if (!tokenResp.ok) {
            const errText = await tokenResp.text();
            res.writeHead(500);
            res.end('Token exchange failed. You can close this window.');
            server.close();
            resolve({ connected: false, error: `Token exchange failed: ${errText.slice(0, 120)}` });
            return;
          }

          const tokenData = (await tokenResp.json()) as {
            access_token: string;
            refresh_token?: string;
            expires_in?: number;
          };
          const tokens = this.loadTokens();
          tokens[config.provider] = {
            provider: config.provider,
            accessToken: tokenData.access_token,
            refreshToken: tokenData.refresh_token,
            expiresAt: Date.now() + (tokenData.expires_in || 3600) * 1000,
            clientId: config.clientId,
          };
          this.saveTokens(tokens);

          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end(
            '<html><body style="font-family:Segoe UI,sans-serif;background:#0b1220;color:#fff;padding:40px;text-align:center;"><h2>FocusFlow Connected</h2><p>You can close this browser window and return to FocusFlow.</p></body></html>'
          );
          server.close();
          resolve({ connected: true });
        } catch (err) {
          server.close();
          resolve({ connected: false, error: err instanceof Error ? err.message : String(err) });
        }
      });

      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        const redirectUri = `http://127.0.0.1:${port}/callback`;
        const authParams = new URLSearchParams({
          client_id: config.clientId,
          redirect_uri: redirectUri,
          response_type: 'code',
          scope: config.scopes,
          state,
          code_challenge: challenge,
          code_challenge_method: 'S256',
          access_type: 'offline',
          prompt: 'consent',
        });
        void shell.openExternal(`${config.authUrl}?${authParams.toString()}`);
      });

      setTimeout(() => {
        if (server.listening) {
          server.close();
          resolve({ connected: false, error: 'OAuth sign-in timed out.' });
        }
      }, 120_000);
    });
  }

  async syncNow(params: {
    provider: 'google' | 'outlook' | 'none';
    sessions: FocusSession[];
    projects: Project[];
  }): Promise<{ result: CalendarSyncResult; events: CalendarEventRecord[] }> {
    const { provider } = params;
    if (provider === 'none') {
      return {
        result: { syncedEvents: 0, syncedTasks: 0, provider: 'none' },
        events: [],
      };
    }

    const tokens = this.loadTokens();
    const token = tokens[provider];
    if (!token?.accessToken) {
      return {
        result: {
          syncedEvents: 0,
          syncedTasks: 0,
          provider,
          error: `Not connected to ${provider}. Connect in Settings → Integrations.`,
        },
        events: [],
      };
    }

    const now = new Date();
    const startWindow = new Date(now.getTime() - 7 * 86_400_000).toISOString();
    const endWindow = new Date(now.getTime() + 14 * 86_400_000).toISOString();

    try {
      if (provider === 'google') {
        const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(startWindow)}&timeMax=${encodeURIComponent(endWindow)}&singleEvents=true&maxResults=50`;
        const resp = await fetch(url, {
          headers: { Authorization: `Bearer ${token.accessToken}` },
        });
        if (!resp.ok) throw new Error(`Google Calendar API returned ${resp.status}`);
        const data = (await resp.json()) as {
          items?: Array<{
            id: string;
            summary?: string;
            start?: { dateTime?: string; date?: string };
            end?: { dateTime?: string; date?: string };
          }>;
        };
        const events: CalendarEventRecord[] = (data.items || []).map((item) => ({
          id: `google-${item.id}`,
          provider: 'google',
          externalId: item.id,
          title: item.summary || 'Untitled event',
          startAt: item.start?.dateTime || item.start?.date || now.toISOString(),
          endAt: item.end?.dateTime || item.end?.date || now.toISOString(),
          isAllDay: Boolean(!item.start?.dateTime && item.start?.date),
          sourceCalendar: 'Google Calendar',
          sessionId: null,
        }));
        return {
          result: { syncedEvents: events.length, syncedTasks: 0, provider: 'google' },
          events,
        };
      } else {
        const url = `https://graph.microsoft.com/v1.0/me/calendarview?startDateTime=${encodeURIComponent(startWindow)}&endDateTime=${encodeURIComponent(endWindow)}&$top=50`;
        const resp = await fetch(url, {
          headers: { Authorization: `Bearer ${token.accessToken}` },
        });
        if (!resp.ok) throw new Error(`Microsoft Graph API returned ${resp.status}`);
        const data = (await resp.json()) as {
          value?: Array<{
            id: string;
            subject?: string;
            start?: { dateTime?: string };
            end?: { dateTime?: string };
            isAllDay?: boolean;
          }>;
        };
        const events: CalendarEventRecord[] = (data.value || []).map((item) => ({
          id: `outlook-${item.id}`,
          provider: 'outlook',
          externalId: item.id,
          title: item.subject || 'Untitled event',
          startAt: item.start?.dateTime || now.toISOString(),
          endAt: item.end?.dateTime || now.toISOString(),
          isAllDay: Boolean(item.isAllDay),
          sourceCalendar: 'Outlook Calendar',
          sessionId: null,
        }));
        return {
          result: { syncedEvents: events.length, syncedTasks: 0, provider: 'outlook' },
          events,
        };
      }
    } catch (err) {
      return {
        result: {
          syncedEvents: 0,
          syncedTasks: 0,
          provider,
          error: err instanceof Error ? err.message : String(err),
        },
        events: [],
      };
    }
  }

  async logSessionToCalendar(params: {
    provider: 'google' | 'outlook';
    session: FocusSession;
    project?: Project;
  }): Promise<string | null> {
    const token = this.loadTokens()[params.provider];
    if (!token?.accessToken) return null;
    const title = params.project
      ? `Focus: ${params.project.name}`
      : params.session.customLabel || 'Focus Session';
    const endIso = new Date(
      Date.parse(params.session.startedAt) + computeActualDurationSeconds(params.session) * 1000
    ).toISOString();

    try {
      if (params.provider === 'google') {
        const resp = await fetch(
          'https://www.googleapis.com/calendar/v3/calendars/primary/events',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token.accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              summary: title,
              description: params.session.achievement || params.session.intentText || 'Logged by FocusFlow',
              start: { dateTime: params.session.startedAt },
              end: { dateTime: endIso },
            }),
          }
        );
        if (!resp.ok) return null;
        const json = (await resp.json()) as { id?: string };
        return json.id || null;
      } else {
        const resp = await fetch('https://graph.microsoft.com/v1.0/me/events', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            subject: title,
            body: {
              contentType: 'Text',
              content: params.session.achievement || params.session.intentText || 'Logged by FocusFlow',
            },
            start: { dateTime: params.session.startedAt, timeZone: 'UTC' },
            end: { dateTime: endIso, timeZone: 'UTC' },
          }),
        });
        if (!resp.ok) return null;
        const json = (await resp.json()) as { id?: string };
        return json.id || null;
      }
    } catch {
      return null;
    }
  }
}
