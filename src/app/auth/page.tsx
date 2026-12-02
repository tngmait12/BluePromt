'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { createSupabaseBrowserClient } from '@/infrastructure/supabase/client';

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  async function handleEmailAuth(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const result =
        mode === 'signin'
          ? await supabase.auth.signInWithPassword({ email, password })
          : await supabase.auth.signUp({
              email,
              password,
              options: {
                emailRedirectTo: `${window.location.origin}/auth/callback`,
              },
            });

      if (result.error) {
        toast.error(result.error.message);
        return;
      }

      toast.success(
        mode === 'signin'
          ? 'Đăng nhập thành công.'
          : 'Đăng ký thành công. Vui lòng kiểm tra email nếu cần xác nhận.',
      );
      router.push('/dashboard');
      router.refresh();
    } catch {
      toast.error('Không thể kết nối dịch vụ xác thực. Kiểm tra cấu hình Supabase.');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleGoogleAuth() {
    setIsLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        toast.error(error.message);
      }
    } catch {
      toast.error('Không thể khởi tạo Google OAuth.');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12"
    >
      <div className="rounded-lg border bg-card p-6">
        <h1 className="text-xl font-semibold tracking-tight">
          {mode === 'signin' ? 'Đăng nhập PromptForge' : 'Tạo tài khoản PromptForge'}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === 'signin'
            ? 'Truy cập Prompt Studio và Development Workspace của bạn.'
            : 'Bắt đầu với tài khoản mới.'}
        </p>

        <div className="mt-4 flex gap-2">
          <Button
            type="button"
            variant={mode === 'signin' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setMode('signin')}
          >
            Đăng nhập
          </Button>
          <Button
            type="button"
            variant={mode === 'signup' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setMode('signup')}
          >
            Đăng ký
          </Button>
        </div>

        <form onSubmit={handleEmailAuth} className="mt-6 space-y-4">
          <div className="space-y-1">
            <label htmlFor="email" className="text-sm font-medium">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              placeholder="you@example.com"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="password" className="text-sm font-medium">
              Mật khẩu
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              placeholder="Tối thiểu 8 ký tự"
            />
          </div>

          <Button type="submit" className="w-full" disabled={isLoading}>
            {isLoading
              ? 'Đang xử lý...'
              : mode === 'signin'
                ? 'Đăng nhập bằng Email'
                : 'Đăng ký bằng Email'}
          </Button>
        </form>

        <div className="mt-4 border-t pt-4">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={isLoading}
            onClick={handleGoogleAuth}
          >
            Tiếp tục với Google
          </Button>
        </div>
      </div>
    </main>
  );
}
