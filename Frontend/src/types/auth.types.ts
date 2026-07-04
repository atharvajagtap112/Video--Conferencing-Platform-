// Mirrors: com.atharva.backend.auth.dto.SignupRequest
export interface SignupRequest {
  username: string;
  email: string;
  password: string;
  displayName: string;
}

// Mirrors: com.atharva.backend.auth.dto.LoginRequest
export interface LoginRequest {
  email: string;
  password: string;
}

// Shape returned by the backend when a specific field fails validation
// (e.g. taken username/email, or bad login credentials).
export interface FieldError {
  field?: string;
  message: string;
}

// Mirrors: com.atharva.backend.auth.dto.AuthResponse
export interface AuthResponse {
  token: string;
  username: string;
  displayName: string;
}

export interface AuthUser {
  token: string;
  username: string;
  displayName: string;
}