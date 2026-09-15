import { Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap, catchError, of, BehaviorSubject } from 'rxjs';
import { User, LoginCredentials, RegisterData, AuthResponse, AuthState } from './auth.models';
import { environment } from '@environments/environment';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly TOKEN_KEY = 'property4d_token';
  private readonly USER_KEY = 'property4d_user';
  
  private authState = signal<AuthState>({
    user: this.getUserFromStorage(),
    token: this.getTokenFromStorage(),
    isAuthenticated: !!this.getTokenFromStorage(),
    isLoading: false
  });

  readonly user = computed(() => this.authState().user);
  readonly isAuthenticated = computed(() => this.authState().isAuthenticated);
  readonly isLoading = computed(() => this.authState().isLoading);

  constructor(
    private http: HttpClient,
    private router: Router
  ) {}

  login(credentials: LoginCredentials): Observable<AuthResponse> {
    this.setLoading(true);

    if (environment.localAuth) {
      return this.localLogin(credentials).pipe(tap(r => this.handleAuthSuccess(r)));
    }

    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/login`, credentials).pipe(
      tap(response => {
        this.handleAuthSuccess(response);
      }),
      catchError(error => {
        this.setLoading(false);
        throw error;
      })
    );
  }

  register(data: RegisterData): Observable<AuthResponse> {
    this.setLoading(true);

    if (environment.localAuth) {
      return this.localRegister(data).pipe(tap(r => this.handleAuthSuccess(r)));
    }

    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/register`, data).pipe(
      tap(response => {
        this.handleAuthSuccess(response);
      }),
      catchError(error => {
        this.setLoading(false);
        throw error;
      })
    );
  }

  logout(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    
    this.authState.set({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false
    });
    
    this.router.navigate(['/']);
  }

  refreshToken(): Observable<AuthResponse> {
    const token = this.getTokenFromStorage();
    if (!token) {
      return of({} as AuthResponse);
    }

    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/refresh`, { token }).pipe(
      tap(response => {
        this.handleAuthSuccess(response);
      }),
      catchError(() => {
        this.logout();
        return of({} as AuthResponse);
      })
    );
  }

  getToken(): string | null {
    return this.authState().token;
  }

  // ---- Local auth (no backend yet) -------------------------------------
  // Accounts live in localStorage on this browser only. Passwords are hashed
  // with SubtleCrypto so nothing is stored in plain text, but this is a
  // development convenience, not a security boundary.
  private readonly LOCAL_USERS_KEY = 'property4d_local_users';

  private localLogin(credentials: LoginCredentials): Observable<AuthResponse> {
    return new Observable<AuthResponse>(sub => {
      (async () => {
        const users = this.readLocalUsers();
        const rec = users.find(u => u.user.email.toLowerCase() === credentials.email.toLowerCase());
        const hash = await this.hashPassword(credentials.password);
        if (!rec || rec.passwordHash !== hash) {
          this.setLoading(false);
          sub.error({ error: { message: 'Invalid email or password.' } });
          return;
        }
        sub.next({ user: rec.user, token: `local.${rec.user.id}.${Date.now()}`, refreshToken: '' });
        sub.complete();
      })();
    });
  }

  private localRegister(data: RegisterData): Observable<AuthResponse> {
    return new Observable<AuthResponse>(sub => {
      (async () => {
        const users = this.readLocalUsers();
        if (users.some(u => u.user.email.toLowerCase() === data.email.toLowerCase())) {
          this.setLoading(false);
          sub.error({ error: { message: 'An account with that email already exists.' } });
          return;
        }
        const user: User = {
          id: `user-${Date.now().toString(36)}`,
          email: data.email,
          firstName: data.firstName,
          lastName: data.lastName,
          role: data.role ?? 'client',
          createdAt: new Date()
        };
        users.push({ user, passwordHash: await this.hashPassword(data.password) });
        localStorage.setItem(this.LOCAL_USERS_KEY, JSON.stringify(users));
        sub.next({ user, token: `local.${user.id}.${Date.now()}`, refreshToken: '' });
        sub.complete();
      })();
    });
  }

  private readLocalUsers(): { user: User; passwordHash: string }[] {
    try { return JSON.parse(localStorage.getItem(this.LOCAL_USERS_KEY) ?? '[]'); } catch { return []; }
  }

  private async hashPassword(password: string): Promise<string> {
    const bytes = new TextEncoder().encode(`property4d::${password}`);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  private handleAuthSuccess(response: AuthResponse): void {
    localStorage.setItem(this.TOKEN_KEY, response.token);
    localStorage.setItem(this.USER_KEY, JSON.stringify(response.user));
    
    this.authState.set({
      user: response.user,
      token: response.token,
      isAuthenticated: true,
      isLoading: false
    });
  }

  private setLoading(loading: boolean): void {
    this.authState.update(state => ({ ...state, isLoading: loading }));
  }

  private getTokenFromStorage(): string | null {
    return localStorage.getItem(this.TOKEN_KEY);
  }

  private getUserFromStorage(): User | null {
    const userJson = localStorage.getItem(this.USER_KEY);
    return userJson ? JSON.parse(userJson) : null;
  }
}
