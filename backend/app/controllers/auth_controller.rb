class AuthController < ApplicationController
  allow_anonymous only: %i[signup login google configuracao forgot_password reset_password]
  too_many = -> { render json: { error: "muitas tentativas, aguarde alguns minutos" }, status: :too_many_requests }
  rate_limit to: 10, within: 10.minutes, only: %i[login google], with: too_many
  rate_limit to: 5, within: 10.minutes, only: %i[signup forgot_password], with: too_many
  rate_limit to: 10, within: 10.minutes, only: :reset_password, with: too_many

  # GET /auth/config -> o que a tela de entrar e cadastrar precisa saber (o client id do Google é público)
  def configuracao = render(json: { google_client_id: GoogleToken.client_id })

  # POST /auth/google { credential, accept_terms? }
  # Entra com a conta Google. Se o e-mail ainda não tem cadastro, cria a conta (o aviso dos termos aparece junto ao botão).
  def google
    g = GoogleToken.verificar(params[:credential])
    account = Account.find_by(google_sub: g[:sub]) || Account.find_by(email: g[:email])
    if account
      account.update!(google_sub: g[:sub]) if account.google_sub.blank?
      return start_session(account, :ok)
    end
    # Conta nova só nasce pelo cadastro, onde está o aviso dos termos. Pela tela de entrar, o Google só entra em conta que já existe.
    unless ActiveModel::Type::Boolean.new.cast(params[:accept_terms])
      return render(json: { error: "Ainda não há conta com este Google. Crie a conta para continuar.", code: "sem_conta" }, status: :unprocessable_entity)
    end
    account = Account.create!(email: g[:email], name: g[:nome], google_sub: g[:sub], terms_accepted_at: Time.current)
    start_session(account, :created)
  rescue GoogleToken::Erro => e
    render json: { error: e.message }, status: :unprocessable_entity
  end

  # POST /auth/signup { first_name, last_name (ou name), email, password, phone, accept_terms, marketing_opt_in? }
  # A conta nasce sem acesso aos livros até haver pagamento ou liberação do admin.
  def signup
    unless ActiveModel::Type::Boolean.new.cast(params[:accept_terms])
      return render(json: { error: "é preciso aceitar os termos de uso e a política de privacidade" }, status: :unprocessable_entity)
    end
    if params[:password].blank?
      return render(json: { error: "senha deve ter pelo menos 8 caracteres" }, status: :unprocessable_entity)
    end
    nome = [params[:first_name], params[:last_name]].map { |x| x.to_s.strip }.reject(&:empty?).join(" ").presence || params[:name]
    account = Account.new(name: nome, email: params[:email], password: params[:password], phone: params[:phone],
                          terms_accepted_at: Time.current, marketing_opt_in: ActiveModel::Type::Boolean.new.cast(params[:marketing_opt_in]) || false)
    if Account.exists?(email: account.email)
      return render(json: { error: "este e-mail já tem cadastro; entre ou recupere a senha" }, status: :conflict)
    end
    account.save!
    start_session(account, :created)
  end

  # POST /auth/login { email, password }
  def login
    account = Account.find_by(email: params[:email].to_s.strip.downcase)
    unless account&.password_digest.present? && account.authenticate_password(params[:password].to_s)
      return render(json: { error: "e-mail ou senha incorretos" }, status: :unauthorized)
    end
    start_session(account, :ok)
  end

  # POST /auth/password/forgot { email } -> envia código; sempre 202 para não revelar cadastros
  def forgot_password
    email = params[:email].to_s.strip.downcase
    if Account.exists?(email: email) && (issued = LoginCode.issue!(email))
      PasswordMailer.with(email: email, code: issued.last).reset.deliver_later
    end
    head :accepted
  end

  # POST /auth/password/reset { email, code, password } -> troca a senha e encerra as outras sessões
  def reset_password
    email = params[:email].to_s.strip.downcase
    account = Account.find_by(email: email)
    unless account && LoginCode.verify(email, params[:code].to_s)
      return render(json: { error: "código inválido ou expirado" }, status: :unauthorized)
    end
    return render(json: { error: "senha deve ter pelo menos 8 caracteres" }, status: :unprocessable_entity) if params[:password].blank?
    account.update!(password: params[:password])
    account.sessions.live.find_each(&:revoke!)
    start_session(account, :ok)
  end

  # DELETE /auth/session -> sai deste aparelho
  def destroy
    current_session.revoke!
    head :no_content
  end

  # DELETE /auth/sessions -> sai de todos os aparelhos
  def destroy_all
    current_account.sessions.live.find_each(&:revoke!)
    head :no_content
  end

  # GET /auth/sessions -> aparelhos conectados
  def sessions
    list = current_account.sessions.live.order(last_used_at: :desc)
    render json: { aparelhos: list.map { |x| x.view(current_session.id) }, max: Session::MAX_DEVICES }
  end

  # DELETE /auth/sessions/:id -> tira um aparelho da conta
  def destroy_one
    current_account.sessions.live.find(params[:id]).revoke!
    head :no_content
  end

  private

  def start_session(account, status)
    session = Session.start!(account, user_agent: request.user_agent, ip: request.remote_ip)
    render json: { token: session.token, account: MeController.payload(account, session) }, status: status
  end
end
