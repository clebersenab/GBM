# Uma história do catálogo. O cadastro passa por:
#   rascunho (admin cria) -> em_edicao (editor completa quiz e páginas) -> em_revisao -> publicado (admin)
class Title < ApplicationRecord
  STATUSES = %w[rascunho em_edicao em_revisao publicado].freeze
  TIPOS_OBRA = %w[livro filme serie].freeze
  # O que cada pergunta do quiz mede (uma de cada, nesta ordem, nos livros novos).
  TIPOS_QUIZ = %w[lembrar ordem porque palavra sentimento].freeze

  has_many :downloads, dependent: :restrict_with_error
  has_many :reading_entries, dependent: :restrict_with_error
  has_many :quiz_attempts, dependent: :restrict_with_error
  has_many :palavras, dependent: :nullify
  has_many :caixa_etiquetas, dependent: :nullify
  has_many :caixa_audios, dependent: :nullify
  has_many :narracoes, class_name: "Narracao", dependent: :destroy
  has_many :pages, -> { order(:position) }, class_name: "BookPage", dependent: :destroy
  belongs_to :editor, class_name: "Account", optional: true
  belongs_to :cover_image, class_name: "StoredImage", optional: true

  scope :published, -> { where(status: "publicado") }
  # O que aparece no catálogo: publicados + "em breve" (visíveis, mas sem leitura).
  scope :visible, -> { where(status: "publicado").or(where(em_breve: true)) }

  validates :slug, :title, presence: true
  validates :sinopse, length: { maximum: 260, message: "pode ter no máximo 260 caracteres" }, allow_blank: true
  validates :slug, uniqueness: true, format: { with: /\A[a-z0-9][a-z0-9-]*\z/, message: "só pode ter letras minúsculas, números e hífen" }
  validates :status, inclusion: { in: STATUSES }
  validate :quiz_shape, :vocabulario_shape

  before_create { self.position ||= (Title.maximum(:position) || 0) + 1 }
  # Obra publicada pela primeira vez entra sozinha em Lançamentos (vira o primeiro da fileira).
  # Republicar uma versão nova de uma obra que já estava no ar não mexe na escolha feita no admin.
  before_save :lancar_na_primeira_publicacao

  def lancar_na_primeira_publicacao
    return if new_record? || will_save_change_to_lancamento? # escolha explícita no mesmo salvamento vale
    self.lancamento = true if status == "publicado" && status_in_database != "publicado" && published_at_in_database.nil?
  end

  ARQUIVOS = %w[digital miolo capa].freeze
  # Os PDFs ficam no site (Vercel), em /arquivos/<código>/; aqui guardamos o caminho.
  def self.site_url = (ENV["SITE_URL"].presence || "https://gbm-historias.pages.dev").chomp("/")
  def arquivo_url(tipo)
    c = arquivos.to_h[tipo].presence
    c && (c.start_with?("http") ? c : "#{Title.site_url}/#{c.delete_prefix('/')}")
  end

  def to_param = slug
  def published? = status == "publicado"
  def capa_url(base) = cover_image_id ? StoredImage.url_de(cover_image_id, base) : capa_path.presence

  # Obra semente para fora: com o endereço da imagem do clássico (capa do livro ou pôster do filme), quando houver.
  def self.obra_view(o, base)
    return nil unless o.is_a?(Hash) && o.present?
    id = o["imagem_id"].presence
    id ? o.except("imagem_id").merge("imagem" => StoredImage.url_de(id, base)) : o.except("imagem_id")
  end
  def obra_mae_view(base) = Title.obra_view(obra_mae, base)

  # Mesmo formato do antigo data/catalogo.json, para a plataforma.
  def catalog_view(base)
    { id: slug, titulo: title, sinopse: sinopse.to_s, obra_mae: obra_mae_view(base), valores: valores, caminhos: caminhos,
      traducoes: traducoes_catalogo,
      volume: volume, fileiras: fileiras, vitrine: vitrine, capa: capa_url(base), lancamento: lancamento,
      box: box.presence, colecoes: colecoes, em_breve: !published?,
      # data para ordenar do mais recente ao mais antigo (a landing mostra os 12 mais recentes de cada fileira)
      recente: (published_at || created_at)&.iso8601 }.merge(folhear_view(base))
  end

  # Título e sinopse nos outros idiomas, para o catálogo trocar junto com o idioma da criança.
  def traducoes_catalogo
    Idiomas::TRADUZIDOS.filter_map { |i| (tr = traducao(i)) && [i, { titulo: tr["titulo"], sinopse: tr["sinopse"] }.compact] }.to_h.presence
  end

  # Três páginas espalhadas pelo livro (ilustração + texto) para o livro animado do banner.
  # Só para publicados com ilustrações enviadas; não carrega os bytes das imagens.
  def folhear_view(base)
    return {} unless published?
    ps = pages.where.not(image_id: nil).reorder(:position).pluck(:image_id, :text)
    return {} if ps.size < 3
    idx = [0, ps.size / 3, (2 * ps.size) / 3].uniq
    { folhear: idx.map { |i| { imagem: "#{base}/images/#{ps[i][0]}", texto: Title.sem_marcas(ps[i][1]).truncate(170, separator: " ", omission: "…"), pagina: i + 1 } } }
  end

  # Conteúdo do leitor. paginas = nil enquanto a história não tem páginas.
  # Em outro idioma, texto, perguntas, quiz e palavras novas vêm da tradução; o gabarito do quiz é sempre o do português.
  # Quando o idioma da leitura não é o nativo, cada página leva também o glossário do balão e o texto na língua nativa.
  def reader_view(base, amostra: false, idioma: Idiomas::ORIGEM, nativa: Idiomas::ORIGEM, equipe: false)
    lay = StoredImage.layout_por_id(pages.map(&:image_id))
    tr = idioma == Idiomas::ORIGEM ? nil : traducao(idioma)
    idioma = Idiomas::ORIGEM unless tr
    list = pages.each_with_index.map do |p, i|
      v = pagina_leitor(p, base, lay)
      next v unless tr
      tp = Array(tr["paginas"])[i] || {}
      v.merge(texto: tp["texto"].presence || p.text, pergunta: tp["pergunta"].presence || v[:pergunta],
              expressoes: Array(tp["expressoes"]), texto_nativo: (p.text if nativa == Idiomas::ORIGEM))
    end
    obra = obra_mae_view(base)
    obra = obra.merge("sobre" => tr["obra_sobre"]) if tr && obra && tr["obra_sobre"].present?
    { slug: slug, titulo: titulo_em(idioma), capa: capa_url(base), amostra: amostra, paginas: list.presence,
      vocabulario: tr ? vocabulario_em(tr) : vocabulario, quiz: tr ? quiz_em(tr) : quiz, quando_crescer: obra,
      idioma: idioma, nativa: nativa, dicionario: (tr && idioma != nativa) ? tr["dicionario"].to_h : nil,
      narracao: (narracao_leitor(list.size, equipe: equipe, idioma: idioma) unless amostra) }.compact
  end

  # Narração aprovada para o leitor: um áudio por página, na mesma ordem das páginas (nil se não houver ou se não bater).
  # A equipe (admin) já ouve a narração gerada antes da aprovação, para conferir no leitor de verdade.
  def narracao_leitor(total, equipe: false, idioma: Idiomas::ORIGEM)
    n = equipe ? narracoes.find_by(idioma: idioma, status: %w[pronta aprovada]) : Narracao.do_leitor(id, idioma)
    return nil unless n && n.paginas.size == total && n.sincronizada? # só com narração e sincronia completas
    { voz: n.voz, paginas: n.paginas.sort_by { |p| p["pagina"].to_i }.map { |p| { url: p["url"], duracao: p["duracao"] || p["duracao_s"], palavras: p["palavras"] }.compact } }
  end

  # ---- Traduções (inglês e espanhol), guardadas em traducoes[idioma] ----
  # { titulo, sinopse, obra_sobre, quiz: [{pergunta, opcoes, explica}], vocabulario: [{palavra, significado, traducao}],
  #   paginas: [{origem: {texto, pergunta}, texto, pergunta, expressoes: [[termo, tradução]]}], dicionario: {palavra => tradução},
  #   origem: {titulo, sinopse, quiz, vocabulario} }
  # "origem" é o português que foi traduzido: se o português mudar, a tradução fica desatualizada.
  def traducao(idioma) = traducoes.to_h[idioma.to_s].presence
  def titulo_em(idioma) = (idioma.to_s != Idiomas::ORIGEM && traducao(idioma)&.dig("titulo").presence) || title

  def quiz_em(tr)
    Array(quiz).each_with_index.map do |q, i|
      t = Array(tr["quiz"])[i] || {}
      opcoes = Array(t["opcoes"]).size == Array(q["opcoes"]).size ? t["opcoes"] : q["opcoes"]
      q.merge("pergunta" => t["pergunta"].presence || q["pergunta"], "opcoes" => opcoes, "explica" => t["explica"].presence || q["explica"]).compact
    end
  end

  def vocabulario_em(tr) = Array(tr["vocabulario"]).presence || vocabulario

  # Origem que uma tradução precisa ter para estar em dia.
  def origem_meta = { "titulo" => title, "sinopse" => sinopse.to_s, "quiz" => Array(quiz).map { |q| q.slice("pergunta", "opcoes", "explica") }, "vocabulario" => vocabulario }

  # Situação da tradução: faltando, desatualizada (com as páginas) ou em_dia.
  def traducao_estado(idioma)
    tr = traducao(idioma)
    return { estado: "faltando", paginas: [], ficha: false } unless tr
    tps = Array(tr["paginas"])
    velhas = pages.each_with_index.filter_map do |p, i|
      o = tps[i]&.dig("origem") || {}
      i + 1 unless o["texto"].to_s == p.text.to_s && o["pergunta"].to_s == p.parent_question.to_s && tps[i]["texto"].present?
    end
    velhas += ((pages.size + 1)..tps.size).to_a if tps.size > pages.size
    ficha = tr["origem"].to_h != origem_meta
    { estado: velhas.empty? && !ficha ? "em_dia" : "desatualizada", paginas: velhas, ficha: ficha }
  end

  def traducoes_view = Idiomas::TRADUZIDOS.index_with { |i| traducao_estado(i) }

  # Teste grátis: as primeiras páginas do livro, sem palavras novas, quiz e indicação do fim.
  def preview_view(base, n)
    return reader_view(base) unless pages.any?
    ps = pages.first(n)
    lay = StoredImage.layout_por_id(ps.map(&:image_id))
    list = ps.map { |p| pagina_leitor(p, base, lay) }
    { slug: slug, titulo: title, capa: capa_url(base), amostra: false, degustacao: true, paginas_total: pages.size,
      paginas: list, vocabulario: [], quiz: [], quando_crescer: nil }
  end

  # Destaques escolhidos à mão no texto (*refrão* e !!som!!): só o leitor os mostra; fora dele saem as marcas.
  def self.sem_marcas(t) = t.to_s.gsub(/\*([^*\n]+)\*/, '\\1').gsub(/!!([^!\n]+)!!/, '\\1')

  # Uma página no leitor, com os dados de diagramação da ilustração (área protegida, cores e movimento).
  def pagina_leitor(p, base, lay)
    { imagem: p.image_url(base), texto: p.text, pergunta: p.parent_question.presence }.merge(lay[p.image_id] || {})
  end

  # Página pública do título (sem login): ficha, as 2 primeiras páginas como amostra e títulos parecidos. Nunca o quiz.
  AMOSTRA = 2
  def public_view(base)
    amostra = pages.first(AMOSTRA).map { |p| { imagem: p.image_url(base), texto: Title.sem_marcas(p.text) } }
    catalog_view(base).except(:folhear, :fileiras, :vitrine, :lancamento).merge(
      paginas_total: pages.size, amostra: amostra, publicado_em: published_at, atualizado_em: updated_at,
      parecidos: parecidos.map { |t| t.catalog_view(base).slice(:id, :titulo, :capa, :valores, :caminhos) }
    )
  end

  def parecidos(n = 6)
    temas = Array(valores) + Array(caminhos)
    Title.published.where.not(id: id).to_a
         .sort_by { |t| [-((Array(t.valores) + Array(t.caminhos)) & temas).size, t.box == box && box.present? ? 0 : 1, t.position.to_i] }
         .first(n)
  end

  def admin_view(base)
    catalog_view(base).merge(
      db_id: id, status: status, mostrar_em_breve: em_breve, editor: editor && { id: editor.id, email: editor.email, name: editor.name },
      review_note: review_note, idiomas: traducoes_view, quiz: quiz, vocabulario: vocabulario, published_at: published_at, updated_at: updated_at,
      cover_image_id: cover_image_id, arquivos: ARQUIVOS.index_with { |t| arquivo_url(t) }.compact,
      pages: pages.map { |p| { image_id: p.image_id, image_path: p.image_path, image_url: p.image_url(base), text: p.text, parent_question: p.parent_question } }
    )
  end

  # O que falta para cada passo do fluxo (lista vazia = pode seguir).
  def missing_for_review
    m = []
    m << "pelo menos uma página" if pages.empty?
    pages.each_with_index do |p, i|
      m << "imagem da página #{i + 1}" unless p.image_id || p.image_path.present?
      m << "texto da página #{i + 1}" if p.text.blank?
    end
    m
  end

  def missing_for_publish
    m = []
    m << "sinopse" if sinopse.blank?
    m << "capa" unless cover_image_id || capa_path.present?
    if Idiomas.obrigatorio?
      Idiomas::TRADUZIDOS.each do |i|
        e = traducao_estado(i)
        m << "tradução em #{Idiomas::ROTULOS[i]}#{e[:estado] == 'faltando' ? '' : ' em dia'}" unless e[:estado] == "em_dia"
      end
    end
    m
  end

  private

  def quiz_shape
    return errors.add(:quiz, "precisa ser uma lista") unless quiz.is_a?(Array)
    quiz.each_with_index do |q, i|
      ok = q.is_a?(Hash) && q["pergunta"].present? && q["opcoes"].is_a?(Array) && q["opcoes"].size.between?(2, 4) &&
           q["opcoes"].all?(&:present?) && q["certa"].is_a?(Integer) && q["certa"].between?(0, q["opcoes"].size - 1)
      errors.add(:quiz, "pergunta #{i + 1} precisa de enunciado, de 2 a 4 opções preenchidas e a resposta certa") unless ok
      next unless q.is_a?(Hash)
      errors.add(:quiz, "pergunta #{i + 1}: tipo deve ser um de #{TIPOS_QUIZ.join(', ')}") if q["tipo"].present? && !TIPOS_QUIZ.include?(q["tipo"])
      errors.add(:quiz, "pergunta #{i + 1}: página deve ser um número de página do livro") if q.key?("pagina") && !q["pagina"].nil? && !(q["pagina"].is_a?(Integer) && q["pagina"].positive?)
    end
  end

  def vocabulario_shape
    return errors.add(:vocabulario, "precisa ser uma lista") unless vocabulario.is_a?(Array)
    errors.add(:vocabulario, "pode ter no máximo 4 palavras") if vocabulario.size > 4
    vocabulario.each_with_index do |v, i|
      errors.add(:vocabulario, "palavra #{i + 1} precisa de palavra e significado") unless v.is_a?(Hash) && v["palavra"].present? && v["significado"].present?
    end
  end
end
