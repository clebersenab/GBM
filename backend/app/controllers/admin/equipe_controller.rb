# Equipe do GBM: administradores, escritores e ilustradores.
# O admin cadastra uma pessoa nova (com senha inicial) ou dá funções a uma conta que já existe.
module Admin
  class EquipeController < ApplicationController
    before_action :require_admin
    POR_PAGINA = 20
    PERFIS = %w[todos admin escritor ilustrador].freeze

    # GET /admin/equipe?perfil=&q=&pagina=
    def index
      base = Account.where("admin OR escritor OR ilustrador OR editor")
      if params[:q].present?
        q = "%#{Account.sanitize_sql_like(params[:q].to_s.strip)}%"
        base = base.where("accounts.email ILIKE :q OR accounts.name ILIKE :q", q: q)
      end
      contagem = PERFIS.to_h { |p| [p, filtrar(base, p).count] }
      rel = filtrar(base, params[:perfil].presence_in(PERFIS) || "todos")
      pagina = [params[:pagina].to_i, 1].max
      abertas = Edicao.abertas
      render json: { contagem: contagem, pagina: pagina, por_pagina: POR_PAGINA,
                     pessoas: rel.order(:name, :email).offset((pagina - 1) * POR_PAGINA).limit(POR_PAGINA).map { |a| view(a, abertas) } }
    end

    # POST /admin/equipe { perfil: admin|escritor|ilustrador, first_name, last_name, email, phone, password }
    def create
      email = params.require(:email).to_s.strip.downcase
      a = Account.find_by(email: email)
      if a.nil?
        return render(json: { error: "defina uma senha inicial de pelo menos 8 caracteres" }, status: :unprocessable_entity) if params[:password].to_s.length < 8
        nome = [params[:first_name], params[:last_name]].map { |x| x.to_s.strip }.reject(&:blank?).join(" ")
        a = Account.new(email: email, name: nome.presence, phone: params[:phone].presence, password: params[:password])
      end
      aplicar_funcoes(a)
      return render(json: { error: "escolha o perfil" }, status: :unprocessable_entity) unless a.perfil_equipe
      a.save!
      render json: view(a, Edicao.abertas).merge(ja_existia: a.previously_new_record? ? false : true), status: :created
    rescue ActiveRecord::RecordInvalid => e
      render json: { error: e.record.errors.full_messages.first }, status: :unprocessable_entity
    end

    # PATCH /admin/equipe/:id { perfil }
    def update
      a = Account.find(params[:id])
      aplicar_funcoes(a)
      return render(json: { error: "você não pode tirar o seu próprio acesso de administrador" }, status: :unprocessable_entity) if a == current_account && !a.admin
      return render(json: { error: "escolha o perfil" }, status: :unprocessable_entity) unless a.perfil_equipe
      a.save!
      soltar_historias(a)
      render json: view(a, Edicao.abertas)
    end

    # DELETE /admin/equipe/:id -> tira a pessoa da equipe; o que estava com ela volta para a fila
    def destroy
      a = Account.find(params[:id])
      return render(json: { error: "você não pode tirar a si mesmo da equipe" }, status: :unprocessable_entity) if a == current_account
      a.update!(admin: false, escritor: false, ilustrador: false, editor: false)
      soltar_historias(a)
      head :no_content
    end

    private

    def filtrar(rel, p)
      case p
      when "admin" then rel.where(admin: true)
      when "escritor" then rel.where(escritor: true)
      when "ilustrador" then rel.where(ilustrador: true)
      else rel
      end
    end

    def aplicar_funcoes(a)
      a.perfil_equipe = params[:perfil] if params.key?(:perfil) && Account::PERFIS_EQUIPE.include?(params[:perfil].to_s)
      a.editor = a.escritor || a.ilustrador
    end

    # Quem perdeu a função deixa as histórias da etapa dela na fila.
    def soltar_historias(a)
      Edicao.abertas.where(escritor: a).update_all(escritor_id: nil) unless a.escritor
      Edicao.abertas.where(ilustrador: a).update_all(ilustrador_id: nil) unless a.ilustrador
    end

    def view(a, abertas)
      { id: a.id, nome: a.name, email: a.email, telefone: a.phone, perfil: a.perfil_equipe, admin: a.admin, escritor: a.escritor, ilustrador: a.ilustrador,
        voce: a == current_account, cadastro: a.created_at,
        com_ela: abertas.where("(etapa = 'escrita' AND escritor_id = :i) OR (etapa = 'ilustracao' AND ilustrador_id = :i)", i: a.id).count }
    end
  end
end
