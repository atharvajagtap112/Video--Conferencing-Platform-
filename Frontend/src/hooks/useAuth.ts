import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { isAxiosError } from "axios";
import toast from "react-hot-toast";
import { authApi } from "@/api/auth.api";
import { useAppDispatch, useAppSelector } from "@/store";
import { loginSuccess, logout as logoutAction, setLoading } from "@/store/auth.store";
import type { FieldError, LoginRequest, SignupRequest } from "@/types/auth.types";

// Resolved by a successful auth call, or rejected with a FieldError the form
// can show next to the offending input.
export type AuthResult = { ok: true } | ({ ok: false } & FieldError);

function toAuthError(err: unknown): AuthResult {
  if (isAxiosError(err)) {
    const data = err.response?.data;
    if (data && typeof data === "object") {
      const { field, message } = data as FieldError;
      return { ok: false, field, message: message ?? "Something went wrong" };
    }
    if (typeof data === "string" && data) {
      return { ok: false, message: data };
    }
  }
  return { ok: false, message: "Something went wrong. Please try again." };
}

export function useAuth() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { user, isAuthenticated, isLoading } = useAppSelector(
    (state) => state.auth
  );

  const login = useCallback(
    async (data: LoginRequest): Promise<AuthResult> => {
      dispatch(setLoading(true));
      try {
        const response = await authApi.login(data);
        dispatch(loginSuccess(response));
        toast.success(`Welcome back, ${response.displayName}!`);
        navigate("/dashboard");
        return { ok: true };
      } catch (err) {
        dispatch(setLoading(false));
        return toAuthError(err);
      }
    },
    [dispatch, navigate]
  );

  const signup = useCallback(
    async (data: SignupRequest): Promise<AuthResult> => {
      dispatch(setLoading(true));
      try {
        const response = await authApi.signup(data);
        dispatch(loginSuccess(response));
        toast.success(`Account created! Welcome, ${response.displayName}!`);
        navigate("/dashboard");
        return { ok: true };
      } catch (err) {
        dispatch(setLoading(false));
        return toAuthError(err);
      }
    },
    [dispatch, navigate]
  );

  const logout= useCallback(()=>{
    dispatch(logoutAction());
    toast.success("You have been logged out.");
    navigate("/");
  },[dispatch,navigate] )

  return { user, isAuthenticated, isLoading, login, signup, logout };
}