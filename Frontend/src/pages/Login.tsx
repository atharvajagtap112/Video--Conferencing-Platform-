import { PageTransition } from "@/components/layout/PageTransition";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";

export default function Login() {
  return (
    <PageTransition>
      <AuthShell>
        <LoginForm />
      </AuthShell>
    </PageTransition>
  );
}
