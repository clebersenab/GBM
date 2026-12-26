import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useSession } from '../session'
import { AuthShell, Field, FormError, Submit, TextLink } from '../ui'
import GoogleBotao from '../Google'
import { EH_APP } from '../nativo'
import { SITE } from '../site'

export default function Entrar() {
  const { signIn } = useSession()
  const nav = useNavigate()
  const aviso = useLocation().state?.aviso // ex.: "Sua conta foi excluída."
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  // Equipe (admin, escritor, ilustrador) vai direto para a administração.
  const depois = (token, account) => {
    signIn(token, account)
    const equipe = account?.admin || account?.editor
    nav(equipe ? '/admin' : '/perfis', { replace: true })
  }

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      const { token, account } = await api('/auth/login', { method: 'POST', body: form })
      depois(token, account)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Entrar" subtitle="Que bom ver vocês de novo."
      footer={EH_APP
        // No app não há cadastro nem venda: a conta e a assinatura são feitas no site, no navegador do aparelho.
        ? <>Ainda não tem conta? <a className="tlink" href={`${SITE}/plataforma/#/cadastro`} target="_blank" rel="noreferrer">Crie no site</a></>
        : <>Ainda não tem conta? <TextLink to="/cadastro">Criar conta</TextLink></>}>
      <GoogleBotao texto="signin_with" onEntrar={({ token, account }) => depois(token, account)} />
      <form onSubmit={submit} className="stack">
        <Field label="E-mail" type="email" autoComplete="email" required value={form.email} onChange={set('email')} />
        <Field label="Senha" type="password" autoComplete="current-password" required value={form.password} onChange={set('password')} />
        <TextLink to="/esqueci" className="tlink right">Esqueci minha senha</TextLink>
        {aviso && !error && <p className="form-ok">{aviso}</p>}
        <FormError error={error} />
        <Submit busy={busy}>Entrar</Submit>
      </form>
    </AuthShell>
  )
}
