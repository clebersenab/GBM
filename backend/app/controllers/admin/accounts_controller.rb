# Consulta de conta pelo e-mail (para liberar acesso ou tirar dúvidas de cadastro). Só leitura.
module Admin
  class AccountsController < ApplicationController
    before_action :require_admin

    # GET /admin/accounts?email=
    def index
      a = Account.find_by(email: params.require(:email).to_s.strip.downcase)
      return render(json: { error: "nenhuma conta com este e-mail" }, status: :not_found) unless a
      render json: { id: a.id, name: a.name, email: a.email, criada_em: a.created_at, tem_senha: a.password_digest.present?,
                     termos_aceitos_em: a.terms_accepted_at, perfis: a.child_profiles.count, acesso: a.access_summary }
    end
  end
end
