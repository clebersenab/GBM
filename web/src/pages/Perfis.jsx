import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useSession } from '../session'
import { FormError, Submit } from '../ui'
import { Icon, Modal } from '../ds'
import { avatarImg } from '../catalog'
import { Logo, ThemeToggle } from '../theme'
import { tr, definirIdioma } from '../idioma'

export const AVATARS = ['raposa', 'leao', 'baleia', 'coruja', 'tartaruga', 'cabra', 'onca', 'papagaio']
export const BANDS = [['0-2', '0 a 2 anos'], ['3-5', '3 a 5 anos'], ['6-8', '6 a 8 anos']]
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const LIMITES = () => { const h = new Date(); return { max: iso(h), min: iso(new Date(h.getFullYear() - 18, h.getMonth(), h.getDate())) } }

export default function Perfis() {
  const { me, profile, refresh, setProfileId, signOut } = useSession()
  const nav = useNavigate()
  const loc = useLocation()
  // Trocar de perfil não obriga a escolher: quem já está em um perfil pode voltar para onde estava.
  const voltar = () => (loc.key !== 'default' ? nav(-1) : nav('/inicio'))
  const [novo, setNovo] = useState(false)
  definirIdioma('pt') // a escolha de perfil é da família, na língua nativa

  const open = (p) => {
    setProfileId(p.id)
    let depois = null
    try { depois = sessionStorage.getItem('gbm-depois'); sessionStorage.removeItem('gbm-depois') } catch { /* sem storage */ }
    nav(depois || '/inicio')
  }

  // Conta da equipe sem crianças não tem o que fazer aqui: vai para a administração.
  if ((me.admin || me.editor) && !me.profiles.length) return <Navigate to="/admin" replace />

  return (
    <main className="perfis">
      {profile && <button className="tela-voltar perfis-voltar" onClick={voltar} aria-label={tr('Voltar')}><Icon name="back" size={24} /></button>}
      <div className="corner"><ThemeToggle /></div>
      <Logo className="perfis-logo" />
      <h1>{tr(me.profiles.length ? 'Quem vai ler hoje?' : 'Vamos criar o perfil das crianças')}</h1>
      <div className="who">
        {me.profiles.map((p) => (
          <button key={p.id} onClick={() => open(p)}>
            <img src={avatarImg(p.avatar)} alt="" />
            {p.name}
          </button>
        ))}
        {me.profiles.length < 5 && (
          <button onClick={() => setNovo(true)}>
            <span className="add" aria-hidden="true">+</span>
            Adicionar
          </button>
        )}
      </div>
      <div className="perfis-foot">
        {me.profiles.length > 0 && <Link className="tlink" to="/conta?aba=criancas" onClick={() => setProfileId(me.profiles[0].id)}>{tr('Gerenciar perfis')}</Link>}
        {(me.admin || me.editor) && <Link className="tlink" to="/admin">{me.admin ? "Administração" : "Edição de histórias"}</Link>}
        <button className="tlink perfis-sair" onClick={async () => { await signOut(); nav('/entrar') }}>{tr('Sair da conta')}</button>
      </div>
      {novo && <ProfileForm onClose={() => setNovo(false)} onDone={async (p) => { await refresh(); setNovo(false); if (!me.profiles.length) open(p) }} />}
    </main>
  )
}

// Criar ou editar perfil de criança, com o foco que os pais querem trabalhar.
export function ProfileForm({ profile, onClose, onDone }) {
  const [form, setForm] = useState({
    name: profile?.name || '', avatar: profile?.avatar || 'raposa', age_band: profile?.age_band || '3-5', birth_date: profile?.birth_date || '',
    focus_valores: profile?.focus_valores || [], focus_caminhos: profile?.focus_caminhos || [],
  })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      const saved = profile
        ? await api(`/profiles/${profile.id}`, { method: 'PATCH', body: { profile: form } })
        : await api('/profiles', { method: 'POST', body: { profile: form } })
      onDone(saved)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <Modal wide onClose={onClose} title={profile ? tr('Editar {nome}', { nome: profile.name }) : tr('Novo perfil')}>
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>{tr('Nome ou apelido da criança')}</span>
          <div className="field-box"><input required maxLength={30} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
        </label>
        <fieldset className="avatars">
          <legend>{tr('Escolha um bichinho')}</legend>
          <div className="av-trilho">
            {AVATARS.map((a) => (
              <button type="button" key={a} aria-pressed={form.avatar === a} aria-label={a} onClick={() => setForm({ ...form, avatar: a })}>
                <img src={avatarImg(a)} alt="" />
              </button>
            ))}
          </div>
        </fieldset>
        <label className="field">
          <span>{tr('Data de nascimento')} <small>{tr('mostra em que ano cada clássico da estante do futuro poderá ser lido')}</small></span>
          <div className="field-box">
            <input type="date" required value={form.birth_date} min={LIMITES().min} max={LIMITES().max}
              onChange={(e) => setForm({ ...form, birth_date: e.target.value })} />
          </div>
        </label>
        <FormError error={error} />
        <Submit busy={busy}>{tr(profile ? 'Salvar' : 'Criar perfil')}</Submit>
      </form>
    </Modal>
  )
}
