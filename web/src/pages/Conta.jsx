import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { useSession } from '../session'
import { Card, Icon, PageHead, Segmented, Tag, Toggle } from '../ds'
import { Field, FormError, Submit } from '../ui'
import { avatarImg } from '../catalog'
import { ProfileForm, BANDS } from './Perfis'
import { tr, dataCurta } from '../idioma'

export default function Conta() {
  const [params, setParams] = useSearchParams()
  const aba = params.get('aba') || 'dados'
  return (
    <div className="page narrow">
      <PageHead title={tr('Editar perfil')} sub={tr('Seus dados de cadastro, a senha e os perfis das crianças')} />
      <Segmented label={tr('Seções')} value={aba} onChange={(v) => setParams(v === 'dados' ? {} : { aba: v })}
        options={[{ value: 'dados', label: tr('Dados da conta') }, { value: 'criancas', label: tr('Crianças') }, { value: 'senha', label: tr('Senha') }, { value: 'aparelhos', label: tr('Aparelhos') }]} />
      {aba === 'dados' && <><Dados /><ExcluirConta /></>}
      {aba === 'criancas' && <Criancas />}
      {aba === 'senha' && <Senha />}
      {aba === 'aparelhos' && <Aparelhos />}
    </div>
  )
}

function Dados() {
  const { me, refresh } = useSession()
  const [form, setForm] = useState({ name: me.name || '', phone: me.phone || '', marketing_opt_in: !!me.marketing_opt_in })
  const [state, setState] = useState({ busy: false, error: null, ok: false })
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  async function submit(e) {
    e.preventDefault()
    setState({ busy: true, error: null, ok: false })
    try { await api('/me', { method: 'PATCH', body: form }); await refresh(); setState({ busy: false, error: null, ok: true }) }
    catch (err) { setState({ busy: false, error: err.message, ok: false }) }
  }
  return (
    <Card title={tr('Dados da conta')} sub={tr('Preenchidos no cadastro')}>
      <form className="stack form-2" onSubmit={submit}>
        <Field label={tr('Seu nome')} autoComplete="name" required value={form.name} onChange={set('name')} />
        <Field label={tr('E-mail')} type="email" value={me.email} disabled hint={tr('Para trocar o e-mail de acesso, fale com a gente.')} />
        <Field label={tr('WhatsApp')} type="tel" autoComplete="tel" placeholder="(85) 9 0000-0000" value={form.phone} onChange={set('phone')} />
        <Toggle checked={form.marketing_opt_in} onChange={(v) => setForm({ ...form, marketing_opt_in: v })}>{tr('Quero receber novidades e lançamentos')}</Toggle>
        <FormError error={state.error} />
        {state.ok && <p className="form-ok">{tr('Dados salvos.')}</p>}
        <div><Submit busy={state.busy}>{tr('Salvar alterações')}</Submit></div>
      </form>
    </Card>
  )
}

function Senha() {
  const [form, setForm] = useState({ current_password: '', password: '' })
  const [state, setState] = useState({ busy: false, error: null, ok: false })
  async function submit(e) {
    e.preventDefault()
    setState({ busy: true, error: null, ok: false })
    try {
      await api('/me/password', { method: 'PATCH', body: form })
      setForm({ current_password: '', password: '' })
      setState({ busy: false, error: null, ok: true })
    } catch (err) { setState({ busy: false, error: err.message, ok: false }) }
  }
  return (
    <Card title={tr('Trocar senha')} sub={tr('Os outros aparelhos conectados saem da conta')}>
      <form className="stack form-2" onSubmit={submit}>
        <Field label={tr('Senha atual')} type="password" autoComplete="current-password" required value={form.current_password} onChange={(e) => setForm({ ...form, current_password: e.target.value })} />
        <Field label={tr('Nova senha')} type="password" autoComplete="new-password" required minLength={8} hint={tr('Pelo menos 8 caracteres')} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <FormError error={state.error} />
        {state.ok && <p className="form-ok">{tr('Senha trocada.')}</p>}
        <div><Submit busy={state.busy}>{tr('Trocar senha')}</Submit></div>
      </form>
    </Card>
  )
}

function quando(iso) {
  const min = Math.round((Date.now() - new Date(iso)) / 60000)
  if (min < 2) return tr('agora')
  if (min < 60) return tr('há {n} minutos', { n: min })
  const h = Math.round(min / 60)
  if (h < 24) return tr('há {n} hora|há {n} horas', { n: h })
  const d = Math.round(h / 24)
  return d === 1 ? tr('ontem') : tr('há {n} dias', { n: d })
}

// Aparelhos conectados: até 6. Entrar no sétimo tira o de uso mais antigo.
function Aparelhos() {
  const [lista, setLista] = useState(null)
  const [erro, setErro] = useState(null)
  const carregar = () => api('/auth/sessions').then((r) => setLista(r.aparelhos)).catch((e) => setErro(e.message))
  useEffect(() => { carregar() }, [])
  async function sair(a) {
    if (!window.confirm(tr('Tirar {a} da conta? Quem estiver usando lá vai precisar entrar de novo.', { a: a.aparelho }))) return
    try { await api(`/auth/sessions/${a.id}`, { method: 'DELETE' }); carregar() } catch (e) { setErro(e.message) }
  }
  return (
    <Card title={tr('Aparelhos conectados')} sub={tr('Até 6 aparelhos e 2 leituras ao mesmo tempo. Ao entrar em um sétimo aparelho, sai o que está há mais tempo sem uso')}>
      <FormError error={erro} />
      {!lista ? <p className="muted">{tr('Carregando…')}</p> : (
        <ul className="aparelhos">
          {lista.map((a) => (
            <li key={a.id}>
              <div><b>{a.aparelho}</b>{a.atual && <Tag>{tr('este aparelho')}</Tag>}
                <small>{a.lendo ? tr('lendo agora') : tr('último uso {q}', { q: quando(a.ultimo_uso) })}</small></div>
              {!a.atual && <button className="btn btn-sm btn-ghost" onClick={() => sair(a)}>{tr('Sair')}</button>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function Criancas() {
  const { me, refresh, profile, setProfileId } = useSession()
  const [edit, setEdit] = useState(null) // perfil ou 'novo'
  async function del(p) {
    if (!window.confirm(tr('Apagar o perfil de {nome}? A estante e o histórico dele somem.', { nome: p.name }))) return
    await api(`/profiles/${p.id}`, { method: 'DELETE' })
    if (profile?.id === p.id) setProfileId(me.profiles.find((x) => x.id !== p.id)?.id || null)
    await refresh()
  }
  return (
    <Card title={tr('Perfis das crianças')} sub={tr('Até 5 perfis. Cada um tem a própria estante e recomendações')}
      action={me.profiles.length < 5 && <button className="btn btn-sm btn-main" onClick={() => setEdit('novo')}>{tr('+ Adicionar')}</button>}>
      <ul className="kids">
        {me.profiles.map((p) => (
          <li key={p.id}>
            <img src={avatarImg(p.avatar)} alt="" />
            <div>
              <b>{p.name} {profile?.id === p.id && <Tag tone="green">{tr('Lendo agora')}</Tag>}</b>
              <small>{p.birth_date ? tr('Nasceu em {d}', { d: dataCurta(p.birth_date + 'T12:00:00') }) : p.birth_year ? tr('Nasceu em {d}', { d: p.birth_year }) : tr(BANDS.find(([v]) => v === p.age_band)?.[1])}</small>
              {(p.focus_valores.length > 0 || p.focus_caminhos.length > 0) && (
                <span className="kids-f">{[...p.focus_valores, ...p.focus_caminhos].map((x) => <Tag key={x} tone="orange" icon="star">{tr(x)}</Tag>)}</span>
              )}
            </div>
            <span className="kids-a">
              <button className="btn btn-sm btn-ghost" onClick={() => setEdit(p)}><Icon name="edit" size={16} />{tr('Editar')}</button>
              <button className="btn btn-sm btn-danger" onClick={() => del(p)} aria-label={tr('Apagar {nome}', { nome: p.name })}><Icon name="x" size={16} /></button>
            </span>
          </li>
        ))}
      </ul>
      {edit && <ProfileForm profile={edit === 'novo' ? null : edit} onClose={() => setEdit(null)} onDone={async () => { await refresh(); setEdit(null) }} />}
    </Card>
  )
}

// Excluir a conta (exigido pelas lojas de apps). Dois passos: o botão abre a confirmação, que explica o que acontece.
// Sem pagamento, o servidor apaga tudo; com pagamento, apaga os dados pessoais e guarda só o registro da compra.
function ExcluirConta() {
  const { me, signOut } = useSession()
  const nav = useNavigate()
  const [aberto, setAberto] = useState(false)
  const [state, setState] = useState({ busy: false, error: null })
  if (me.admin || me.editor) return null
  async function excluir() {
    setState({ busy: true, error: null })
    try {
      await api('/me', { method: 'DELETE' })
      await signOut()
      nav('/entrar', { replace: true, state: { aviso: tr('Sua conta foi excluída.') } })
    } catch (err) { setState({ busy: false, error: err.message }) }
  }
  return (
    <Card title={tr('Excluir conta')} sub={tr('Apaga a sua conta e os perfis das crianças')}>
      {!aberto ? (
        <div><button type="button" className="btn btn-danger-ghost" onClick={() => setAberto(true)}><Icon name="lixeira" size={18} />{tr('Excluir minha conta')}</button></div>
      ) : (
        <div className="stack excluir-conta">
          <p>{tr('Tem certeza? Isto não pode ser desfeito.')}</p>
          <ul>
            <li>{tr('Os perfis das crianças, as leituras, a estante e as palavras salvas são apagados.')}</li>
            <li>{tr('Você sai de todos os aparelhos e não consegue mais entrar com este e-mail.')}</li>
            <li>{tr('Se houver uma assinatura, ela é encerrada sem novas cobranças. O registro dos pagamentos fica guardado, sem os seus dados pessoais.')}</li>
          </ul>
          <FormError error={state.error} />
          <div className="excluir-conta-btns">
            <button type="button" className="btn btn-danger" disabled={state.busy} onClick={excluir}>{state.busy ? tr('Excluindo…') : tr('Excluir de vez')}</button>
            <button type="button" className="btn btn-ghost" disabled={state.busy} onClick={() => setAberto(false)}>{tr('Cancelar')}</button>
          </div>
        </div>
      )}
    </Card>
  )
}
