// Meu perfil (equipe): nome, telefone e senha de quem está usando o admin.
import { useState } from 'react'
import { api } from '../../api'
import { useSession } from '../../session'

export default function Perfil() {
  const { me, refresh } = useSession()
  const [d, setD] = useState({ name: me.name || '', phone: me.phone || '' })
  const [s, setS] = useState({ current_password: '', password: '', confirma: '' })
  const [msg, setMsg] = useState(null)
  const [msgSenha, setMsgSenha] = useState(null)
  const [busy, setBusy] = useState(false)
  const funcoes = [me.admin && 'Administrador', me.escritor && 'Escritor', me.ilustrador && 'Ilustrador'].filter(Boolean).join(', ')

  async function salvar(e) {
    e.preventDefault(); setBusy(true); setMsg(null)
    try { await api('/me', { method: 'PATCH', body: d }); await refresh(); setMsg({ ok: true, text: 'Dados salvos.' }) }
    catch (x) { setMsg({ ok: false, text: x.message }) } finally { setBusy(false) }
  }
  async function trocar(e) {
    e.preventDefault(); setMsgSenha(null)
    if (s.password.length < 8) return setMsgSenha({ ok: false, text: 'A nova senha precisa ter pelo menos 8 caracteres.' })
    if (s.password !== s.confirma) return setMsgSenha({ ok: false, text: 'A confirmação não bate com a nova senha.' })
    setBusy(true)
    try {
      await api('/me/password', { method: 'PATCH', body: { current_password: s.current_password, password: s.password } })
      setS({ current_password: '', password: '', confirma: '' }); await refresh()
      setMsgSenha({ ok: true, text: 'Senha trocada. Os outros aparelhos foram desconectados.' })
    } catch (x) { setMsgSenha({ ok: false, text: x.message }) } finally { setBusy(false) }
  }

  return (
    <div className="ad-form">
      <div className="ad-head"><div><h1>Meu perfil</h1><p className="muted">{me.email} · {funcoes}</p></div></div>
      <form className="ad-sec" onSubmit={salvar}>
        <h2>Dados</h2>
        <div className="ad-campos">
          <label className="ad-campo g2"><span>Nome completo</span><input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></label>
          <label className="ad-campo"><span>Telefone</span><input type="tel" value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} /></label>
        </div>
        <label className="ad-campo"><span>E-mail <small>para trocar o e-mail, peça a outro administrador</small></span><input value={me.email} disabled /></label>
        {msg && <p className={msg.ok ? 'form-ok' : 'form-error'}>{msg.text}</p>}
        <div><button className="btn btn-main btn-sm" disabled={busy}>Salvar</button></div>
      </form>
      <form className="ad-sec" onSubmit={trocar}>
        <h2>{me.tem_senha === false ? 'Criar senha' : 'Trocar senha'}</h2>
        {me.tem_senha === false && <p className="muted sm">Você entra com o Google. Se quiser, crie também uma senha.</p>}
        <div className="ad-campos">
          {me.tem_senha !== false && <label className="ad-campo"><span>Senha atual</span><input type="password" autoComplete="current-password" value={s.current_password} onChange={(e) => setS({ ...s, current_password: e.target.value })} required /></label>}
          <label className="ad-campo"><span>Nova senha <small>mínimo 8 caracteres</small></span><input type="password" autoComplete="new-password" value={s.password} onChange={(e) => setS({ ...s, password: e.target.value })} required /></label>
          <label className="ad-campo"><span>Repita a nova senha</span><input type="password" autoComplete="new-password" value={s.confirma} onChange={(e) => setS({ ...s, confirma: e.target.value })} required /></label>
        </div>
        {msgSenha && <p className={msgSenha.ok ? 'form-ok' : 'form-error'}>{msgSenha.text}</p>}
        <div><button className="btn btn-main btn-sm" disabled={busy}>{me.tem_senha === false ? 'Criar senha' : 'Trocar senha'}</button></div>
      </form>
    </div>
  )
}
