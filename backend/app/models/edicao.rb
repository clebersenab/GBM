# Uma versão de uma história passando pelo fluxo editorial:
#   proposta (admin: obra semente, valores, jornadas; a IA pode preencher um rascunho)
#   -> escrita (escritor reescreve o texto de cada página)
#   -> ilustracao (ilustrador anexa a imagem de cada página e a capa)
#   -> aprovacao (admin confere a prévia, o quiz e o glossário)
#   -> publicada (o conteúdo é copiado para o título; até lá, a versão no ar não muda)
# Escritor e ilustrador podem ser indicados na proposta ou pegar a história na fila.
class Edicao < ApplicationRecord
  ETAPAS = %w[proposta escrita ilustracao aprovacao publicada cancelada].freeze
  ABERTAS = %w[proposta escrita ilustracao aprovacao].freeze
  TEXTO_MAX = 400
  PERGUNTA_MAX = 100
  # Mesmas regras do guia enviado às escritoras (dez/2026).
  PAGINAS_MIN = 10
  PAGINAS_MAX = 20
  PROIBIDAS = /\b(pra|pro|pras|pros|num|numa|nuns|numas)\b/i

  belongs_to :title
  belongs_to :escritor, class_name: "Account", optional: true
  belongs_to :ilustrador, class_name: "Account", optional: true
  belongs_to :capa_image, class_name: "StoredImage", optional: true

  scope :abertas, -> { where(etapa: ABERTAS) }

  validates :titulo, presence: true
  validates :sinopse, length: { maximum: 260, message: "pode ter no máximo 260 caracteres" }, allow_blank: true
  validates :etapa, inclusion: { in: ETAPAS }

  before_save { self.etapa_desde = Time.current if etapa_changed? || etapa_desde.nil? }

  def responsavel
    case etapa
    when "escrita" then escritor
    when "ilustracao" then ilustrador
    end
  end

  # Proposta que nunca saiu da Proposta (ninguém escreveu nem ilustrou) pode ser excluída;
  # depois disso, a obra só sai do quadro sendo reprovada, para não perder o trabalho feito.
  def excluivel?
    etapa == "proposta" && historico.none? { |h| h["acao"].to_s.match?(/enviou|pegou|moveu|devolveu|levou|reprovou|cancelou/) }
  end

  def registrar(quem, acao, nota = nil)
    self.historico = historico + [{ "em" => Time.current.iso8601, "quem" => quem&.name.presence || quem&.email, "acao" => acao, "nota" => nota.presence }.compact]
  end

  # Problemas do texto: os que impedem seguir (erros) e os que só merecem atenção (avisos).
  def problemas_texto
    erros = []
    erros << "pelo menos #{PAGINAS_MIN} páginas (agora são #{paginas.size})" if paginas.size < PAGINAS_MIN
    erros << "no máximo #{PAGINAS_MAX} páginas (agora são #{paginas.size})" if paginas.size > PAGINAS_MAX
    paginas.each_with_index do |p, i|
      n = i + 1
      texto = p["texto"].to_s
      erros << "texto da página #{n}" if texto.strip.empty?
      # o limite conta o que a criança lê: os sinais de destaque (*refrão* e !!som!!) não entram
      erros << "página #{n} passa de #{TEXTO_MAX} caracteres" if texto.gsub(/\*([^*\n]+)\*/, '\\1').gsub(/!!([^!\n]+)!!/, '\\1').gsub(/==([^=\n]+)==/, '\\1').length > TEXTO_MAX
      erros << "página #{n} usa \"#{texto[PROIBIDAS]}\"" if texto.match?(PROIBIDAS)
    end
    erros
  end

  def problemas_imagens
    m = []
    m << "capa" unless capa_image_id
    paginas.each_with_index { |p, i| m << "imagem da página #{i + 1}" unless p["image_id"] }
    m
  end

  def problemas_publicar
    m = problemas_texto + problemas_imagens
    sem_pergunta = paginas.each_index.reject { |i| paginas[i]["pergunta"].present? }.map { |i| i + 1 }
    m << "pergunta para conversar #{sem_pergunta.size == 1 ? 'da página' : 'das páginas'} #{sem_pergunta.join(', ')}" if sem_pergunta.any?
    paginas.each_with_index do |p, i|
      q = p["pergunta"].to_s
      m << "pergunta da página #{i + 1} passa de #{PERGUNTA_MAX} caracteres" if q.length > PERGUNTA_MAX
      m << "pergunta da página #{i + 1} usa \"#{q[PROIBIDAS]}\"" if q.match?(PROIBIDAS)
    end
    m << "PDF digital (envie na etapa Para aprovação)" if arquivos.to_h["digital"].blank?
    m << "sinopse" if sinopse.blank?
    m << "quiz com 5 perguntas" if quiz.size < 5
    m << "glossário (palavras novas)" if vocabulario.empty?
    m
  end

  # Copia a edição para o título. A versão no ar só muda aqui.
  def publicar!
    transaction do
      # Imagem e frase do clássico ficam no título se a edição não trouxer as suas.
      obra = (title.obra_mae || {}).slice("imagem_id", "sobre").merge(obra_mae || {})
      title.arquivos = title.arquivos.to_h.merge(arquivos.to_h.compact_blank)
      title.assign_attributes(title: titulo, sinopse: sinopse, obra_mae: obra, valores: valores, caminhos: caminhos,
                              quiz: quiz, vocabulario: vocabulario, cover_image_id: capa_image_id, status: "publicado", em_breve: false)
      title.published_at ||= Time.current
      title.save!
      title.pages.delete_all
      paginas.each_with_index do |p, i|
        title.pages.create!(position: i + 1, image_id: p["image_id"].presence&.to_i, text: p["texto"].to_s.strip, parent_question: p["pergunta"].to_s.strip.presence)
      end
      update!(etapa: "publicada", publicada_em: Time.current)
    end
  end

  # Nova edição a partir do que está no título (história publicada ou só cadastrada).
  def self.a_partir_de(title)
    new(title: title, titulo: title.title, sinopse: title.sinopse, obra_mae: title.obra_mae || {}, valores: title.valores || [],
        caminhos: title.caminhos || [], quiz: title.quiz || [], vocabulario: title.vocabulario || [], capa_image_id: title.cover_image_id,
        paginas: title.pages.map { |p| { "texto" => p.text.to_s, "pergunta" => p.parent_question.to_s, "image_id" => p.image_id }.compact })
  end

  def view(base, completo: false)
    v = { id: id, title_id: title_id, slug: title.slug, titulo: titulo, etapa: etapa, etapa_desde: etapa_desde, publicada: title.published?, excluivel: excluivel?,
          obra_mae: obra_mae, valores: valores, caminhos: caminhos, devolucao: devolucao,
          escritor: escritor && pessoa(escritor), ilustrador: ilustrador && pessoa(ilustrador),
          capa: StoredImage.url_de(capa_image_id, base) || title.capa_url(base), paginas_total: paginas.size, updated_at: updated_at }
    return v unless completo
    v.merge(
      arquivos: arquivos.to_h.slice(*Title::ARQUIVOS).compact_blank,
      arquivos_no_ar: Title::ARQUIVOS.index_with { |t| title.arquivo_url(t) }.compact,
      sinopse: sinopse, briefing: briefing, ia: ia, quiz: quiz, vocabulario: vocabulario, historico: historico, capa_image_id: capa_image_id,
      paginas: paginas.map { |p| p.merge("image_url" => StoredImage.url_de(p["image_id"], base)) },
      limites: { texto: TEXTO_MAX, pergunta: PERGUNTA_MAX, paginas_min: PAGINAS_MIN, paginas_max: PAGINAS_MAX },
      problemas: { texto: problemas_texto, imagens: problemas_imagens, publicar: problemas_publicar }
    )
  end

  def reader_view(base)
    { slug: title.slug, titulo: titulo, capa: StoredImage.url_de(capa_image_id, base) || title.capa_url(base), amostra: true,
      paginas: (lay = StoredImage.layout_por_id(paginas.map { |p| p["image_id"] })
                paginas.map { |p| { imagem: StoredImage.url_de(p["image_id"], base), texto: p["texto"], pergunta: p["pergunta"].presence }.merge(lay[p["image_id"]] || {}) }.presence),
      vocabulario: vocabulario, quiz: quiz, quando_crescer: Title.obra_view(obra_mae, base) }
  end

  private

  def pessoa(a) = { id: a.id, nome: a.name.presence || a.email, email: a.email }
end
