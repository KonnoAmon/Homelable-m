import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Logo } from '@/components/ui/Logo'
import { authApi } from '@/api/client'
import { useAuthStore } from '@/stores/authStore'
import { cn } from '@/lib/utils'
import { API_BASE_URL, resolveServerPath } from '@/utils/basePath'
import { getLocale, useLocale, useLocaleStore } from '@/lib/locale'
import { entryMessages } from '@/i18n/entry'

export function LoginPage() {
  const locale = useLocale()
  const t = entryMessages[locale]
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { authMode, oidcLoginUrl, login } = useAuthStore()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await authApi.login(username, password)
      login(res.data.access_token)
    } catch (err: unknown) {
      const hasResponse = err && typeof err === 'object' && 'response' in err
      const messages = entryMessages[getLocale()]
      setError(hasResponse ? messages.invalidCredentials : messages.serverUnreachable)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-background">
      {/* Grid background */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage: 'linear-gradient(#00d4ff 1px, transparent 1px), linear-gradient(90deg, #00d4ff 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      <Button
        type="button"
        variant="ghost"
        onClick={() => useLocaleStore.getState().setLocale(locale === 'en' ? 'zh-CN' : 'en')}
        aria-label={t.switchLanguageAria}
        className="absolute right-4 top-4 z-10 h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
      >
        {t.switchLanguage}
      </Button>

      <div className="relative w-full max-w-sm px-4">
        {/* Logo */}
        <div className="flex flex-col items-center gap-3 mb-8">
          <Logo size={64} showText={false} />
          <div className="text-center">
            <h1 className="text-xl font-semibold tracking-tight">
              <span className="text-foreground">Home</span>
              <span className="text-primary">lable</span>
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">{t.appTagline}</p>
          </div>
        </div>

        {authMode === 'local' && (
          <>
            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-4 bg-popover border border-border rounded-xl p-6"
            >
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="username" className="text-xs text-muted-foreground">{t.username}</Label>
                <Input
                  id="username"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="bg-secondary border-border focus-visible:ring-primary/50 text-sm"
                  placeholder="admin"
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="password" className="text-xs text-muted-foreground">{t.password}</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="bg-secondary border-border focus-visible:ring-primary/50 text-sm"
                  required
                />
              </div>

              {error && (
                <p className="text-xs text-destructive text-center">{error}</p>
              )}

              <Button
                type="submit"
                disabled={loading}
                className="mt-1 bg-primary text-primary-foreground hover:bg-primary/90 font-medium"
              >
                {loading ? <Loader2 size={15} className="animate-spin" /> : t.signIn}
              </Button>
            </form>

            <p className="text-center text-[10px] text-muted-foreground/40 mt-4">
              {t.credentialsInEnv} <span className="font-mono">.env</span>{t.credentialsInEnvSuffix}
            </p>
          </>
        )}

        {authMode === 'oidc' && (
          <div className="flex flex-col gap-4 bg-popover border border-border rounded-xl p-6 text-center">
            <p className="text-sm text-muted-foreground">
              {t.oidcContinue}
            </p>
            <a
              href={resolveServerPath(oidcLoginUrl ?? `${API_BASE_URL}/auth/oidc/login`)}
              className={cn(
                buttonVariants(),
                'bg-primary text-primary-foreground hover:bg-primary/90 font-medium',
              )}
            >
              {t.oidcSignIn}
            </a>
          </div>
        )}

        {authMode === null && (
          <div className="flex flex-col gap-4 bg-popover border border-border rounded-xl p-6 text-center">
            <p className="text-sm text-destructive">{t.authConfigFailed}</p>
            <Button type="button" variant="outline" onClick={() => window.location.reload()}>
              {t.retry}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
