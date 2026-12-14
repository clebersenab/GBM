# Catálogo público da plataforma: títulos publicados (do banco) + coleções, boxes, fileiras e vitrine
# (cadastrados no admin) + listas fixas do arquivo (valores e jornadas). Os livros de cada box e coleção
# saem do banco, então uma história nova entra no box assim que é publicada.
# (data/catalogo.json fica fora de backend/: ao mudá-lo, o Render só relê o arquivo em um novo deploy da API.
#  O render.yaml pede deploy também quando data/ muda; se o serviço não seguir o blueprint,
#  mexer em qualquer arquivo de backend/ no mesmo PR força o deploy.)
class Catalog
  FILE = Rails.root.join("..", "data", "catalogo.json")

  def self.file = @file ||= JSON.parse(File.read(FILE))
  def self.static = @static ||= file.except("titulos")
  def self.originais = @originais ||= file["titulos"].map { |t| t["id"] }.to_set

  def self.build(base)
    titles = Title.visible.order(:position, :id).to_a
    published = titles.index_by(&:slug) # visíveis no catálogo (publicados + em breve)
    s = static
    grupos, fileiras_landing, por_titulo = organizacao(titles, base, s)
    views = titles.map { |t| t.catalog_view(base).merge(por_titulo[t.slug] || {}) }
    # Lançamentos: os livros já publicados vêm primeiro, o publicado mais recentemente na frente
    # (o primeiro vira o banner do Início). Depois, os que estão "em breve", na ordem antiga do
    # catálogo, e por fim os criados na administração que ainda não foram publicados.
    lanc = titles.select(&:lancamento)
    no_ar = lanc.select { |t| t.status == "publicado" }.sort_by { |t| -(t.published_at || t.created_at).to_f }.map(&:slug)
    fixos = s["lancamentos_ordem"].select { |id| published[id]&.lancamento }
    novos = lanc.reject { |t| originais.include?(t.slug) }.sort_by { |t| -(t.published_at || t.created_at).to_f }.map(&:slug)
    s.merge("titulos" => views, "grupos" => grupos, "fileiras_landing" => fileiras_landing,
            "lancamentos_ordem" => (no_ar + fixos + novos).uniq)
  end

  # Coleções, boxes, fileiras e vitrine, cadastrados no admin. Devolve os grupos, as fileiras da landing e,
  # para cada livro, os campos derivados (colecoes, box, volume, fileiras, vitrine) no formato antigo.
  def self.organizacao(titles, base, s)
    visiveis = titles.map(&:slug).to_set
    grupos_db = Grupo.order(:position, :id).to_a
    return legado(titles, s) if grupos_db.empty? && !Fileira.exists? && !Ajuste.exists?(chave: "vitrine")

    por = Hash.new { |h, k| h[k] = { colecoes: [], box: nil, volume: nil, fileiras: [], vitrine: false } }
    grupos_por_slug = Hash.new { |h, k| h[k] = [] }
    grupos = grupos_db.map do |g|
      v = g.catalog_view(base, visiveis)
      g.titulos.each_with_index do |slug, i|
        grupos_por_slug[slug] << g.slug
        if g.tipo == "box" then por[slug][:box] ||= g.slug; por[slug][:volume] ||= i + 1
        else por[slug][:colecoes] << g.slug
        end
      end
      v
    end
    fileiras = Fileira.order(:position, :id).to_a
    fileiras.each { |f| f.membros(titles, grupos_por_slug).each { |slug| por[slug][:fileiras] << f.nome } }
    Ajuste.vitrine_membros(titles, base).each { |slug| por[slug][:vitrine] = true }
    titles.each { |t| por[t.slug] }
    [grupos, fileiras.select(&:landing).map(&:nome), por]
  end

  # Antes do cadastro no admin: grupos do arquivo e campos de cada título.
  def self.legado(titles, s)
    grupos = s["grupos"].map do |g|
      membros = if g["tipo"] == "box"
                  titles.select { |t| t.box == g["id"] }.sort_by { |t| [t.volume || 99, t.position] }.map(&:slug)
                else
                  titles.select { |t| t.colecoes.include?(g["id"]) }.map(&:slug)
                end
      g.merge("titulos" => membros)
    end
    [grupos, s["fileiras_landing"], {}]
  end
end
