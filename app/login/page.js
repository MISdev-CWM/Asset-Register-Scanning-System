import Image from "next/image";
import LoginForm from "./LoginForm";

export const metadata = {
  title: "Sign In | CWM Asset Register",
};

export default function LoginPage() {
  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-8">
      <div className="card w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <Image
            src="/logo.svg"
            alt="CWM logo"
            width={533}
            height={613}
            priority
            unoptimized
            className="h-20 w-auto drop-shadow-lg"
          />
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
            CWM Asset Register
          </h1>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
