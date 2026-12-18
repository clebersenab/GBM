# Acesso do assistente (Claude) à API admin, sem senha.
# Um admin de verdade, logado, gera um token de sessão para a conta do assistente; o assistente guarda esse token
# no ambiente dele (nunca no repositório) e o usa para publicar livros, trocar capas e conferir dados.
# A sessão vale 60 dias a partir do último uso e aparece em "Aparelhos" da conta do assistente; revogar lá corta o acesso.
module Admin
  class AutomacaoController < ApplicationController
    before_action :require_admin
    ASSISTENTE = "assistente@gbmhistorias.com.br".freeze

    # POST /admin/automacao/token
    def token
      bot = Account.find_by(email: ASSISTENTE, admin: true)
      return render(json: { error: "a conta do assistente não existe ou não é admin" }, status: :not_found) unless bot
      return render(json: { error: "só uma pessoa da equipe pode gerar o acesso do assistente" }, status: :forbidden) if bot == current_account
      s = Session.start!(bot, user_agent: "Automação (Claude)", ip: request.remote_ip)
      render json: { token: s.token, conta: bot.email, validade_dias: Session::TTL.in_days.to_i }, status: :created
    end
  end
end
