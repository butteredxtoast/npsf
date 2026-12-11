"use client";

import { useSession } from "next-auth/react";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { SignInButton } from "@/components/auth/sign-in-button";
import { SignOutButton } from "@/components/auth/sign-out-button";

export default function LandingPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const accessLevel = session?.user?.accessLevel;
  const isAuthorized =
    status === "authenticated" &&
    (accessLevel === "admin" || accessLevel === "active");

  useEffect(() => {
    if (isAuthorized) {
      router.replace("/dashboard");
    }
  }, [isAuthorized, router]);

  if (status === "loading") return null; // or a spinner if you prefer
  if (isAuthorized) return null;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4 lg:p-8">
      <h1 className="text-4xl font-bold mb-4">Good Morning!</h1>
      <h2 className="text-2xl mb-8">Y&apos;all Good?</h2>
      {status === "authenticated" ? (
        <div className="flex flex-col items-center gap-4">
          <p className="text-muted-foreground text-center">
            Your account does not currently have active access.
          </p>
          <SignOutButton />
        </div>
      ) : (
        <SignInButton />
      )}
    </main>
  );
}
