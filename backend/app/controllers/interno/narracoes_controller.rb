# Sincronização das palavras da narração, feita fora do servidor (GitHub Actions, que tem memória para o
# alinhamento forçado). A tarefa pede o trabalho pendente e devolve os tempos de cada palavra.
# Autenticação: HMAC-SHA256 de "narracao-alinhar" com o SECRET_KEY_BASE (o mesmo segredo dos dois lados).
module Interno
  class NarracoesController < ActionController::API
    before_action :autenticar

    # GET /interno/narracoes/pendentes
    def pendentes
      lista = Narracao.where(tarefa: "alinhar").includes(title: :pages).map do |n|
        textos = n.title.pages.map(&:text)
        paginas = n.paginas.map { |p| { pagina: p["pagina"], url: p["url"], palavras: Narrador.palavras(textos[p["pagina"].to_i - 1]) } }
        { id: n.id, idioma: n.idioma, paginas: paginas }
      end
      render json: { narracoes: lista }
    end

    # POST /interno/narracoes/:id/palavras { paginas: [{ pagina, palavras: [[ini, fim]], duracao }] } ou { erro }
    def palavras
      n = Narracao.find(params[:id])
      return render(json: { ok: false }, status: :conflict) unless n.tarefa == "alinhar"
      if params[:erro].present?
        n.update!(tarefa: nil, erro: "Sincronização das palavras: #{params[:erro].to_s[0, 300]}")
        return render(json: { ok: true })
      end
      corpo = JSON.parse(request.raw_post)
      recebidas = Array(corpo["paginas"]).index_by { |p| p["pagina"].to_i }
      textos = n.title.pages.map(&:text)
      novas = n.paginas.map do |p|
        num = p["pagina"].to_i
        r = recebidas[num] or return render(json: { error: "faltou a página #{num}" }, status: :bad_request)
        tempos = Array(r["palavras"]).map { |par| par.map(&:to_f) }
        esperado = Narrador.palavras(textos[num - 1]).size
        return render(json: { error: "página #{num}: #{tempos.size} tempos para #{esperado} palavras" }, status: :bad_request) if tempos.size != esperado
        p.merge("palavras" => tempos, "duracao" => r["duracao"].to_f)
      end
      n.update!(paginas: novas, tarefa: nil, erro: nil, progresso: novas.size)
      render json: { ok: true }
    end

    private

    def autenticar
      segredo = ENV["SECRET_KEY_BASE"].to_s
      esperado = OpenSSL::HMAC.hexdigest("SHA256", segredo, "narracao-alinhar")
      head :unauthorized unless segredo.present? && ActiveSupport::SecurityUtils.secure_compare(request.headers["X-Interno"].to_s, esperado)
    end
  end
end
