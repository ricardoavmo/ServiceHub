import { Injectable, computed, signal } from '@angular/core';
import { AuthResponse, LoginRequest, RegisterRequest, Rol, Usuario } from '../models/api.models';
import { INITIAL_USERS } from './mock-data';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly TOKEN_KEY = 'servicehub_token';
  private readonly USER_KEY = 'servicehub_user';
  private readonly API_MODE_KEY = 'servicehub_api_mode';

  // Signals for reactive state
  readonly currentUser = signal<Usuario | null>(this.loadStoredUser());
  readonly token = signal<string | null>(localStorage.getItem(this.TOKEN_KEY));
  readonly apiMode = signal<'live' | 'mock'>((localStorage.getItem(this.API_MODE_KEY) as 'live' | 'mock') || 'mock');
  readonly isBackendOnline = signal<boolean>(false);

  readonly isAuthenticated = computed(() => !!this.currentUser() && !!this.token());
  readonly currentRole = computed<Rol | null>(() => this.currentUser()?.rol ?? null);
  readonly isAdmin = computed(() => this.currentRole() === 'ADMIN');
  readonly isTecnico = computed(() => this.currentRole() === 'TECNICO');
  readonly isCliente = computed(() => this.currentRole() === 'CLIENTE');


  private loadStoredUser(): Usuario | null {
    try {
      const data = localStorage.getItem(this.USER_KEY);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  }

  setApiMode(mode: 'live' | 'mock'): void {
    this.apiMode.set(mode);
    localStorage.setItem(this.API_MODE_KEY, mode);
  }

  setBackendOnline(status: boolean): void {
    this.isBackendOnline.set(status);
  }

  loginWithSession(user: Usuario, token: string): void {
    this.currentUser.set(user);
    this.token.set(token);
    localStorage.setItem(this.USER_KEY, JSON.stringify(user));
    localStorage.setItem(this.TOKEN_KEY, token);
  }

  loginMock(username: string, password: string): AuthResponse {
    // Validation matching Spring Boot backend rules
    if (username === 'marcos.pendiente') {
      throw new Error('403 Forbidden: La cuenta de técnico se encuentra PENDIENTE de aprobación por el Administrador.');
    }

    if (username === 'pedro.inactivo') {
      throw new Error('403 Forbidden: La cuenta se encuentra INACTIVA.');
    }

    let foundUser = INITIAL_USERS.find(u => u.username.toLowerCase() === username.toLowerCase());

    if (!foundUser) {
      // Auto-assign based on name convention or default to admin
      let role: Rol = 'CLIENTE';
      if (username.includes('admin')) role = 'ADMIN';
      else if (username.includes('tecnico') || username.includes('carlos')) role = 'TECNICO';

      foundUser = {
        id: Math.floor(Math.random() * 900) + 100,
        username,
        email: `${username}@servicehub.com`,
        rol: role,
        activo: true
      };
    }

    // Mock realistic JWT payload
    const mockToken = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${btoa(
      JSON.stringify({
        sub: foundUser.username,
        role: foundUser.rol,
        userId: foundUser.id,
        exp: Math.floor(Date.now() / 1000) + 86400
      })
    )}.servicehub_signature_demo_key`;

    this.loginWithSession(foundUser, mockToken);

    return {
      token: mockToken,
      username: foundUser.username,
      role: foundUser.rol,
      tipo: 'Bearer',
      mensaje: 'Autenticación exitosa.'
    };
  }

  registerMock(req: RegisterRequest): { status: number; message: string; user?: Usuario } {
    if (req.rol === 'TECNICO') {
      return {
        status: 202,
        message: 'Solicitud de registro recibida (202 Accepted). Tu cuenta de técnico está pendiente de validación por un Administrador.'
      };
    }

    const newUser: Usuario = {
      id: Math.floor(Math.random() * 9000) + 1000,
      username: req.username,
      email: req.email,
      rol: 'CLIENTE',
      activo: true
    };

    return {
      status: 201,
      message: 'Usuario registrado con éxito (201 Created). Ya puedes iniciar sesión con tu cuenta.',
      user: newUser
    };
  }

  switchRole(targetRole: Rol): void {
    const existing = this.currentUser();
    let name = 'admin';
    if (targetRole === 'TECNICO') name = 'carlos.tecnico';
    if (targetRole === 'CLIENTE') name = 'maria.cliente';

    const updatedUser: Usuario = {
      id: existing?.id || 1,
      username: name,
      email: `${name}@servicehub.com`,
      rol: targetRole,
      activo: true
    };

    const dummyToken = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${btoa(
      JSON.stringify({
        sub: updatedUser.username,
        role: targetRole,
        exp: Math.floor(Date.now() / 1000) + 86400
      })
    )}.mock_switch_key`;

    this.loginWithSession(updatedUser, dummyToken);
  }

  logout(): void {
    this.currentUser.set(null);
    this.token.set(null);
    localStorage.removeItem(this.USER_KEY);
    localStorage.removeItem(this.TOKEN_KEY);
  }
}
