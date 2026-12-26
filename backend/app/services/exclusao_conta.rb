# Exclusão da conta pela própria família (Editar perfil > Dados da conta).
# - Só cadastro, sem nenhum pagamento nem código de ativação usado: a conta e tudo dela são apagados.
# - Com pagamento ou código usado: a conta é anonimizada. Saem nome, e-mail, telefone, CPF, login (senha e Google),
#   crianças, leituras, noites de leitura, contatos e aparelhos; ficam só os registros da compra (pagamentos,
#   assinatura, código, downloads e cancelamentos). O CPF fica guardado só nos pagamentos, para a parte fiscal.
class ExclusaoConta
  def self.executar!(account) = new(account).executar!

  def initialize(account) = @account = account

  def anonimizar? = @account.payments.exists? || ActivationCode.where(redeemed_by_id: @account.id).exists?

  def executar!
    Account.transaction do
      Contato.where(autor_id: @account.id).update_all(autor_id: nil)
      anonimizar? ? anonimizar! : apagar!
    end
  end

  private

  def apagar!
    @account.destroy!
    :apagada
  end

  def anonimizar!
    @account.payments.where(cpf: nil).update_all(cpf: @account.cpf) if @account.cpf.present?
    @account.sessions.delete_all
    @account.child_profiles.destroy_all
    @account.reading_nights.delete_all
    @account.contatos.destroy_all
    @account.subscription&.update!(status: "canceled", canceled_at: @account.subscription.canceled_at || Time.current)
    @account.update_columns(
      email: "conta-excluida-#{@account.id}@anonimo.invalid", name: "Conta excluída", phone: nil, cpf: nil,
      google_sub: nil, password_digest: nil, observacoes: nil, marketing_opt_in: false, theme: nil,
      access_status: "bloqueado", access_from: nil, access_until: nil, renewal_canceled_at: Time.current,
      excluida_em: Time.current, updated_at: Time.current
    )
    :anonimizada
  end
end
