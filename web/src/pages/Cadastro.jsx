import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { useSession } from '../session'
import { AuthShell, Field, FormError, Submit, TextLink } from '../ui'
import GoogleBotao from '../Google'

export default function Cadastro() {
  const { signIn } = useSession()
  const nav = useNavigate()
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', password: '', phone: '', accept_terms: false })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  // Veio do "Ler as 2 primeiras páginas grátis" de um livro: depois da conta e do perfil, abre esse livro.
  const [busca] = useSearchParams()
  const ler = busca.get('ler')
  useEffect(() => {
    if (ler && /^[a-z0-9-]+$/.test(ler)) try { sessionStorage.setItem('gbm-depois', `/ler/${ler}`) } catch { /* sem storage */ }
  }, [ler])
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  async function submit(e) {
    e.preventDefault()
    if (form.password.length < 8) return setError('A senha precisa ter pelo menos 8 caracteres.')
    if (form.phone.replace(/\D/g, '').length < 10) return setError('Informe o telefone com DDD.')
    if (!form.accept_terms) return setError('Para continuar, aceite os termos de uso e a política de privacidade.')
    setBusy(true); setError(null)
    try {
      const { token, account } = await api('/auth/signup', { method: 'POST', body: form })
      signIn(token, account)
      nav('/perfis', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Criar conta" subtitle="Teste grátis: leia as 2 primeiras páginas de qualquer livro, sem pagar nada. A conta é do adulto; o perfil das crianças você cria logo depois."
      footer={<>Já tem conta? <TextLink to="/entrar">Entrar</TextLink></>}>
      <GoogleBotao texto="signup_with" onEntrar={({ token, account }) => { signIn(token, account); nav('/perfis', { replace: true }) }} />
      <form onSubmit={submit} className="stack">
        <div className="duas">
          <Field label="Nome" autoComplete="given-name" required value={form.first_name} onChange={set('first_name')} />
          <Field label="Sobrenome" autoComplete="family-name" required value={form.last_name} onChange={set('last_name')} />
        </div>
        <Field label="E-mail" type="email" autoComplete="email" required value={form.email} onChange={set('email')} />
        <Field label="Senha" type="password" autoComplete="new-password" required minLength={8}
          hint="Pelo menos 8 caracteres." value={form.password} onChange={set('password')} />
        <Field label="Telefone (WhatsApp)" type="tel" autoComplete="tel" inputMode="tel" required placeholder="(85) 9 0000-0000" value={form.phone} onChange={set('phone')} />
        <label className="check">
          <input type="checkbox" checked={form.accept_terms} onChange={set('accept_terms')} />
          <span>Li e aceito os <a href="/termos/" target="_blank" rel="noreferrer">termos de uso</a> e a{' '}
            <a href="/privacidade/" target="_blank" rel="noreferrer">política de privacidade</a>.</span>
        </label>
        <FormError error={error} />
        <Submit busy={busy}>Criar conta</Submit>
      </form>
    </AuthShell>
  )
}
