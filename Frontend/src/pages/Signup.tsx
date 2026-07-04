import { PageTransition } from "@/components/layout/PageTransition";
import { AuthShell } from "@/components/auth/AuthShell";
import { SignupForm } from "@/components/auth/SignupForm";

export default function Signup() {
  return (
    <PageTransition>
      <AuthShell>
        <SignupForm />
      </AuthShell>
    </PageTransition>
  );
}
