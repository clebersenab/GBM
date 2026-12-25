class TitlesController < ApplicationController
  before_action :load_title, except: :read

  # GET /titles/:slug/access
  def access = render(json: AccessPolicy.new(current_account, @title).to_h)

  # GET /titles/:slug/read -> conteúdo do leitor: o livro inteiro com assinatura ativa;
  # sem assinatura, o teste grátis (as 2 primeiras páginas, sem palavras novas, quiz e fim)
  def read
    book = BookContent.find(params[:slug])
    return render(json: book) if book&.dig("amostra")

    load_title
    policy = AccessPolicy.new(current_account, @title)
    if policy.can_read? # paginas = nil enquanto está em preparação
      perfil = current_account.child_profiles.find_by(id: params[:perfil])
      idioma = Idiomas.valido?(params[:idioma]) && current_account.idiomas? ? params[:idioma] : perfil&.idioma_efetivo
      return render(json: @title.reader_view(request.base_url, idioma: idioma || Idiomas::ORIGEM, nativa: perfil&.lingua_nativa || Idiomas::ORIGEM, equipe: current_account.admin?))
    end
    return render(json: @title.preview_view(request.base_url, AccessPolicy::PAGINAS_GRATIS)) if policy.can_preview?
    render json: { error: "Conta bloqueada. Fale com a gente.", code: "sem_acesso" }, status: :forbidden
  end

  # POST /titles/:slug/download -> link temporário do PDF
  def download
    policy = AccessPolicy.new(current_account, @title)
    return render(json: { error: "Para baixar o PDF, é preciso assinar o GBM.", code: "assinar" }, status: :forbidden) unless policy.can_download?
    Download.record!(current_account, @title)
    expires = FilesController::LINK_TTL.from_now
    token = FilesController.verifier.generate({ "a" => current_account.id, "t" => @title.id }, expires_at: expires)
    render json: { url: file_url(token), expires_at: expires }
  end

  private

  def load_title = @title = Title.published.find_by!(slug: params[:slug])
end
